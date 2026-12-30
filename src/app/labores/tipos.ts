import type { TipoLabor } from '../core/bd-local';

export const NOMBRE_LABOR: Record<TipoLabor, string> = {
  riego: 'Riego',
  abono: 'Abono',
  tratamiento: 'Tratamiento',
  cosecha: 'Cosecha',
  gasto: 'Gasto',
  tractor: 'Tractor',
  otra: 'Otra',
};
