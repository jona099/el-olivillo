import type { Apero, Labor, TipoLabor } from '../core/bd-local';

export const NOMBRE_LABOR: Record<TipoLabor, string> = {
  riego: 'Riego',
  abono: 'Abono',
  tratamiento: 'Tratamiento',
  cosecha: 'Cosecha',
  gasto: 'Gasto',
  tractor: 'Tractor',
  otra: 'Otra',
};

export const NOMBRE_APERO: Record<Apero, string> = {
  arado: 'Arado',
  rotavator: 'Rotavator',
  fumigadora: 'Fumigadora',
  desbrozadora: 'Desbrozadora',
  otro: 'Otro',
};

export function tituloLabor({ tipo, apero }: Labor): string {
  return apero && apero !== 'otro'
    ? `${NOMBRE_LABOR[tipo]} (${NOMBRE_APERO[apero].toLowerCase()})`
    : NOMBRE_LABOR[tipo];
}

/** Duración, coste y nota, cada uno precedido de un punto. */
export function detalleLabor({ duracion_min, coste, nota }: Labor): string {
  return [
    duracion_min &&
      `${(duracion_min / 60).toLocaleString('es-ES', { maximumFractionDigits: 2 })} h`,
    coste != null && coste.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }),
    nota,
  ]
    .filter(Boolean)
    .map((x) => ' · ' + x)
    .join('');
}
