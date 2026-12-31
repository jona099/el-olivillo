import { APEROS, type Apero, type Labor, TIPOS_LABOR, type TipoLabor } from '../core/bd-local';
import type { Opcion } from '../ui/opciones';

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

/** Cada tipo se llama igual que su dibujo. */
export const OPCIONES_LABOR: Opcion[] = TIPOS_LABOR.map((t) => ({
  valor: t,
  nombre: NOMBRE_LABOR[t],
  icono: t,
}));
export const OPCIONES_APERO: Opcion[] = [
  { valor: null, nombre: 'Sin indicar' },
  ...APEROS.map((a) => ({ valor: a, nombre: NOMBRE_APERO[a] })),
];

export function tituloLabor({ tipo, apero }: Labor): string {
  return apero && apero !== 'otro'
    ? `${NOMBRE_LABOR[tipo]} (${NOMBRE_APERO[apero].toLowerCase()})`
    : NOMBRE_LABOR[tipo];
}

/** Duración, agua, coste y nota, cada uno precedido de un punto. */
export function detalleLabor({ duracion_min, coste, nota, agua_m3 }: Labor): string {
  return [
    duracion_min &&
      `${(duracion_min / 60).toLocaleString('es-ES', { maximumFractionDigits: 2 })} h`,
    agua_m3 && `${agua_m3.toLocaleString('es-ES', { maximumFractionDigits: 1 })} m³`,
    coste != null && coste.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }),
    nota,
  ]
    .filter(Boolean)
    .map((x) => ' · ' + x)
    .join('');
}
