import { DOCUMENT, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { leerPrecios, urlPrecios } from '../calculos/luz';
import { Conexion } from './conexion';
import { enVivo } from './en-vivo';
import { hoy, sumar } from './fechas';
import { Sesion } from './sesion';

/** Los de mañana salen hacia las 20:15. */
const PUBLICADOS_MIN = 20 * 60 + 15;

/** Precio regulado de la luz (PVPC): lo descarga de Red Eléctrica y lo guarda para verlo sin red. */
@Injectable({ providedIn: 'root' })
export class Precios {
  private readonly sesion = inject(Sesion);
  private readonly conexion = inject(Conexion);
  private readonly lista = enVivo((bd) => bd.precios.toArray(), undefined);
  private readonly pidiendo = new Set<string>();

  readonly listos = computed(() => !!this.lista());
  readonly porDia = computed(() => new Map((this.lista() ?? []).map((d) => [d.fecha, d])));
  readonly cargando = signal(false);
  readonly fallo = signal(false);
  readonly ahora = signal(new Date());

  constructor() {
    const documento = inject(DOCUMENT);
    effect(() => {
      if (this.lista() && this.conexion.enLinea()) untracked(() => this.alDia());
    });
    documento.addEventListener('visibilitychange', () => {
      if (documento.visibilityState === 'visible') this.alDia();
    });
    setInterval(() => this.alDia(), 60_000);
  }

  private alDia(): void {
    this.ahora.set(new Date());
    const d = this.ahora();
    const manana = d.getHours() * 60 + d.getMinutes() >= PUBLICADOS_MIN;
    void this.pedir(hoy());
    if (manana) void this.pedir(sumar(hoy(), 1, 'dias'));
  }

  /** Trae un día si falta. Un fallo se vuelve a intentar al minuto siguiente. */
  async pedir(fecha: string, forzar = false): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd || !this.lista() || !this.conexion.enLinea() || this.pidiendo.has(fecha)) return;
    if (this.porDia().has(fecha) && !forzar) return;
    this.pidiendo.add(fecha);
    this.cargando.set(true);
    try {
      const r = await fetch(urlPrecios(fecha), { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(String(r.status));
      const dia = leerPrecios(fecha, await r.json());
      if (dia && this.sesion.bd() === bd) await bd.precios.put(dia);
      this.fallo.set(false);
    } catch {
      this.fallo.set(true);
    } finally {
      this.pidiendo.delete(fecha);
      this.cargando.set(this.pidiendo.size > 0);
    }
  }
}
