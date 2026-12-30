import type { PreciosDia } from '../core/bd-local';
import { sumar } from '../core/fechas';

/** Respuesta del archivo PVPC de Red Eléctrica (e·sios). Los precios vienen en €/MWh con coma. */
interface ArchivoPvpc {
  PVPC?: { Hora: string; PCB: string }[];
}

export const urlPrecios = (fecha: string) =>
  `https://api.esios.ree.es/archives/70/download_json?locale=es&date=${fecha}`;

/** Null si ese día todavía no está publicado. PCB es la península con peaje 2.0TD. */
export function leerPrecios(fecha: string, archivo: ArchivoPvpc): PreciosDia | null {
  const horas = (archivo.PVPC ?? []).map((x) => ({
    hora: Number(x.Hora.slice(0, 2)),
    precio: Number(x.PCB.replace('.', '').replace(',', '.')) / 1000,
  }));
  if (!horas.length || horas.some((h) => Number.isNaN(h.precio) || Number.isNaN(h.hora)))
    return null;
  return { fecha, horas };
}

export type Nivel = 'barata' | 'normal' | 'cara';

/** Las 8 horas más baratas, las 8 más caras y el resto. */
export function niveles(horas: { precio: number }[]): Nivel[] {
  const orden = horas.map((h, i) => ({ ...h, i })).sort((a, b) => a.precio - b.precio);
  const r: Nivel[] = horas.map(() => 'normal');
  orden.slice(0, 8).forEach((h) => (r[h.i] = 'barata'));
  orden.slice(-8).forEach((h) => (r[h.i] = 'cara'));
  return r;
}

export interface Hueco {
  fecha: string;
  hora: number;
  /** €/kWh de media. */
  medio: number;
}

/** Las horas seguidas más baratas, sin contar las que ya han pasado. */
export function mejorHueco(
  dias: PreciosDia[],
  horas: number,
  desde: { fecha: string; hora: number },
): Hueco | null {
  const lista = [...dias]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .flatMap((d) => d.horas.map((h) => ({ ...h, fecha: d.fecha })))
    .filter((h) => h.fecha > desde.fecha || (h.fecha === desde.fecha && h.hora >= desde.hora));
  let mejor: Hueco | null = null;
  for (let i = 0; i + horas <= lista.length; i++) {
    const trozo = lista.slice(i, i + horas);
    // Si falta un día por medio, no son seguidas.
    const seguidas = trozo.every(
      (h, k) =>
        !k ||
        h.fecha === trozo[k - 1].fecha ||
        (h.fecha === sumar(trozo[k - 1].fecha, 1, 'dias') && trozo[k - 1].hora === 23),
    );
    const medio = trozo.reduce((s, h) => s + h.precio, 0) / horas;
    if (seguidas && (!mejor || medio < mejor.medio))
      mejor = { fecha: trozo[0].fecha, hora: trozo[0].hora, medio };
  }
  return mejor;
}

export const minutosDe = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** Lo que dura un tramo; si acaba antes de empezar, pasa al día siguiente. */
export function duracion(t: { desde: string; hasta: string }): number {
  return (minutosDe(t.hasta) - minutosDe(t.desde) + 1440) % 1440;
}

/** Euros de tener la bomba en marcha, hora a hora. Null si falta algún precio. */
export function costeRiego(
  precios: Map<string, PreciosDia>,
  fecha: string,
  hora: string,
  minutos: number,
  kw: number,
): number | null {
  let total = 0;
  let ahora = minutosDe(hora);
  for (let quedan = minutos; quedan > 0;) {
    const dia = sumar(fecha, Math.floor(ahora / 1440), 'dias');
    const h = Math.floor((ahora % 1440) / 60);
    const precio = precios.get(dia)?.horas.find((x) => x.hora === h)?.precio;
    if (precio === undefined) return null;
    const trozo = Math.min(quedan, 60 - (ahora % 60));
    total += (trozo / 60) * kw * precio;
    ahora += trozo;
    quedan -= trozo;
  }
  return total;
}
