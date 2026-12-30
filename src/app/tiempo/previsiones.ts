import { DOCUMENT, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  type Prevision,
  UMBRALES_INICIALES,
  type Umbrales,
  alertas,
  centro,
  urlPrevision,
} from '../../../supabase/functions/_shared/tiempo';
import { Conexion } from '../core/conexion';
import { enVivo } from '../core/en-vivo';
import { hoy } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';

const CADUCA_MS = 60 * 60_000;

/** Descarga la previsión de la parcela y la guarda para verla sin cobertura. */
@Injectable({ providedIn: 'root' })
export class Previsiones {
  private readonly sesion = inject(Sesion);
  private readonly conexion = inject(Conexion);
  private readonly parcela = inject(ParcelaActiva);

  private readonly recintos = enVivo((bd) => bd.recintos.toArray(), undefined);
  private readonly configuraciones = enVivo((bd) => bd.avisos_config.toArray(), []);
  /** Null si todavía no se ha descargado ninguna. */
  readonly guardada = enVivo(async (bd) => (await bd.tiempo.get('prevision')) ?? null, undefined);

  readonly punto = computed(() => {
    const id = this.parcela.parcela()?.id;
    const formas = this.recintos()
      ?.filter((r) => r.parcela_id === id && !r.borrado_en)
      .map((r) => r.geometria);
    return formas && centro(formas);
  });
  readonly config = computed(() =>
    this.configuraciones().find(
      (c) => c.parcela_id === this.parcela.parcela()?.id && !c.borrado_en,
    ),
  );
  readonly umbrales = computed<Umbrales>(() => this.config() ?? UMBRALES_INICIALES);

  /** Se refresca al volver a la app, que puede llevar abierta desde ayer. */
  readonly dia = signal(hoy());
  readonly alertas = computed(() => {
    const p = this.guardada()?.datos;
    return p ? alertas(p, this.umbrales()).filter((a) => a.fecha >= this.dia()) : [];
  });
  readonly cargando = signal(false);
  readonly fallo = signal(false);

  constructor() {
    const documento = inject(DOCUMENT);
    effect(() => {
      if (this.punto() && this.guardada() !== undefined && this.conexion.enLinea())
        untracked(() => void this.actualizar());
    });
    documento.addEventListener('visibilitychange', () => {
      if (documento.visibilityState !== 'visible') return;
      this.dia.set(hoy());
      void this.actualizar();
    });
  }

  async actualizar(forzar = false): Promise<void> {
    const bd = this.sesion.bd();
    const punto = this.punto();
    const previa = this.guardada();
    const mismoSitio = previa?.lat === punto?.lat && previa?.lon === punto?.lon;
    const reciente = !!previa && mismoSitio && Date.now() - previa.recibido < CADUCA_MS;
    if (!bd || !punto || this.cargando() || !this.conexion.enLinea()) return;
    if (reciente && !forzar) return;
    this.cargando.set(true);
    try {
      const r = await fetch(urlPrevision(punto), { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(String(r.status));
      const datos = (await r.json()) as Prevision;
      if (this.sesion.bd() === bd)
        await bd.tiempo.put({ clave: 'prevision', recibido: Date.now(), ...punto, datos });
      this.fallo.set(false);
    } catch {
      this.fallo.set(true);
    } finally {
      this.cargando.set(false);
    }
  }
}
