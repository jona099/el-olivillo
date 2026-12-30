import { sumar } from '../core/fechas';

/** Una campaña se nombra por el año en que empieza. */
export function campanaDe(fecha: string, mesInicio: number): number {
  const [ano, mes] = fecha.split('-').map(Number);
  return mes >= mesInicio ? ano : ano - 1;
}

export function nombreCampana(ano: number, mesInicio: number): string {
  return mesInicio === 1 ? String(ano) : `${ano}/${String((ano + 1) % 100).padStart(2, '0')}`;
}

/** Primer y último día. */
export function rangoCampana(ano: number, mesInicio: number): { desde: string; hasta: string } {
  const desde = `${ano}-${String(mesInicio).padStart(2, '0')}-01`;
  return { desde, hasta: sumar(sumar(desde, 1, 'anos'), -1, 'dias') };
}

export const dentro = (fecha: string, r: { desde: string; hasta: string }) =>
  fecha >= r.desde && fecha <= r.hasta;
