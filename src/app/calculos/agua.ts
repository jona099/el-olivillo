import type { LecturaContador, RiegoProgramado } from '../core/bd-local';
import { sumar } from '../core/fechas';

const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface Consumo {
  id: string;
  desde: string;
  hasta: string;
  /** Null si el contador marca menos que antes: se cambió o hay un error. */
  m3: number | null;
}

/** Lo gastado entre cada lectura y la anterior, de más antigua a más nueva. */
export function consumos(lecturas: LecturaContador[]): Consumo[] {
  const orden = [...lecturas].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.lectura_m3 - b.lectura_m3,
  );
  return orden.slice(1).map((l, i) => {
    const m3 = Math.round((l.lectura_m3 - orden[i].lectura_m3) * 1000) / 1000;
    return { id: l.id, desde: orden[i].fecha, hasta: l.fecha, m3: m3 < 0 ? null : m3 };
  });
}

/** Metros cúbicos de un periodo; el consumo entre dos lecturas se reparte por igual entre sus días. */
export function aguaEntre(lista: Consumo[], r: { desde: string; hasta: string }): number {
  let total = 0;
  for (const c of lista) {
    if (!c.m3) continue;
    // El día de la lectura anterior ya está contado: van del siguiente hasta la nueva.
    const largo = dias(c.desde, c.hasta);
    if (!largo) {
      if (c.hasta >= r.desde && c.hasta <= r.hasta) total += c.m3;
      continue;
    }
    const inicio = sumar(c.desde, 1, 'dias') > r.desde ? sumar(c.desde, 1, 'dias') : r.desde;
    const fin = c.hasta < r.hasta ? c.hasta : r.hasta;
    if (inicio <= fin) total += (c.m3 * (dias(inicio, fin) + 1)) / largo;
  }
  return total;
}

/** 1 es lunes y 7, domingo. */
export const diaSemana = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7;

export function tocaRegar(r: RiegoProgramado, fecha: string): boolean {
  return (
    r.activo &&
    r.dias.includes(diaSemana(fecha)) &&
    (!r.desde || fecha >= r.desde) &&
    (!r.hasta || fecha <= r.hasta)
  );
}
