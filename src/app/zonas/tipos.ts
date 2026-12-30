import type { TipoZona } from '../core/bd-local';

export const TIPO_ZONA: Record<TipoZona, { nombre: string; color: string }> = {
  olivar: { nombre: 'Olivar', color: '#a3c585' },
  frutales: { nombre: 'Frutales', color: '#ffe500' },
  nogales: { nombre: 'Nogales', color: '#ff8c1a' },
  huerta: { nombre: 'Huerta', color: '#29a3ff' },
  vina: { nombre: 'Viña', color: '#c77dff' },
  cereal: { nombre: 'Cereal', color: '#f2d398' },
  seto: { nombre: 'Setos', color: '#d2855d' },
  caseta: { nombre: 'Caseta o pozo', color: '#3ddc5b' },
  otra: { nombre: 'Otra', color: '#ffffff' },
};
