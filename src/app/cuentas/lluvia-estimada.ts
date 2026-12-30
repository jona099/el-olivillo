import { Injectable, computed, inject, signal } from '@angular/core';
import { lluviaPorDia } from '../calculos/lluvia';
import { Conexion } from '../core/conexion';
import { enVivo } from '../core/en-vivo';
import { hoy, sumar } from '../core/fechas';
import { Sesion } from '../core/sesion';
import { Previsiones } from '../tiempo/previsiones';

/** Los últimos días se corrigen después, así que se vuelven a pedir. */
const REPASO_DIAS = 7;

/** Lluvia de cada día: la apuntada y, donde falta, la que calcula Open-Meteo para la zona. */
@Injectable({ providedIn: 'root' })
export class LluviaDiaria {
  private readonly sesion = inject(Sesion);
  private readonly conexion = inject(Conexion);
  private readonly previsiones = inject(Previsiones);

  private readonly medida = enVivo((bd) => bd.lluvia.toArray(), undefined);
  private readonly estimada = enVivo((bd) => bd.lluvia_estimada.toArray(), undefined);
  readonly dias = computed(() => {
    const [m, e] = [this.medida(), this.estimada()];
    return m && e && lluviaPorDia(m, e);
  });
  readonly fallo = signal(false);
  private readonly pedidos = new Set<string>();

  /** Se puede llamar desde un efecto: solo descarga cada periodo una vez. */
  async pedir(desde: string, hasta: string): Promise<void> {
    const punto = this.previsiones.punto();
    const bd = this.sesion.bd();
    const enLinea = this.conexion.enLinea();
    const ayer = sumar(hoy(), -1, 'dias');
    const fin = hasta < ayer ? hasta : ayer;
    if (!punto || !bd || !enLinea || desde > fin) return;
    const clave = `${desde}/${fin}/${punto.lat}/${punto.lon}`;
    if (this.pedidos.has(clave)) return;
    this.pedidos.add(clave);
    const guardados = new Set((await bd.lluvia_estimada.toArray()).map((d) => d.fecha));
    let primero = desde;
    while (primero <= fin && guardados.has(primero)) primero = sumar(primero, 1, 'dias');
    const repaso = sumar(fin, -REPASO_DIAS, 'dias');
    if (primero > repaso) primero = repaso > desde ? repaso : desde;
    const parametros = new URLSearchParams({
      latitude: String(punto.lat),
      longitude: String(punto.lon),
      start_date: primero,
      end_date: fin,
      daily: 'precipitation_sum',
      timezone: 'Europe/Madrid',
    });
    try {
      const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${parametros}`, {
        signal: AbortSignal.timeout(20_000),
      });
      if (!r.ok) throw new Error(String(r.status));
      const { daily } = (await r.json()) as {
        daily: { time: string[]; precipitation_sum: (number | null)[] };
      };
      if (this.sesion.bd() === bd)
        await bd.lluvia_estimada.bulkPut(
          daily.time.flatMap((fecha, i) => {
            const mm = daily.precipitation_sum[i];
            return mm === null ? [] : [{ fecha, mm }];
          }),
        );
      this.fallo.set(false);
    } catch {
      this.pedidos.delete(clave);
      this.fallo.set(true);
    }
  }
}
