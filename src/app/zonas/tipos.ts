import { TIPOS_ZONA, type TipoZona, type Zona } from '../core/bd-local';
import type { Opcion } from '../ui/opciones';

export const TIPO_ZONA: Record<TipoZona, { nombre: string; color: string; icono: string }> = {
  olivar: { nombre: 'Olivar', color: '#a3c585', icono: 'olivo' },
  frutales: { nombre: 'Frutales', color: '#ffe500', icono: 'fruta' },
  nogales: { nombre: 'Nogales', color: '#ff8c1a', icono: 'nuez' },
  huerta: { nombre: 'Huerta', color: '#29a3ff', icono: 'huerta' },
  vina: { nombre: 'Viña', color: '#c77dff', icono: 'vina' },
  cereal: { nombre: 'Cereal', color: '#f2d398', icono: 'cereal' },
  seto: { nombre: 'Setos', color: '#d2855d', icono: 'seto' },
  caseta: { nombre: 'Caseta o pozo', color: '#3ddc5b', icono: 'caseta' },
  otra: { nombre: 'Otra', color: '#ffffff', icono: 'sitio' },
};

export const OPCIONES_TIPO_ZONA: Opcion[] = TIPOS_ZONA.map((t) => ({
  valor: t,
  nombre: TIPO_ZONA[t].nombre,
  icono: TIPO_ZONA[t].icono,
}));

/** Para elegir zona, cada una con el color que tiene en el plano. */
export const opcionesZona = (zonas: Zona[], todas = 'Toda la finca'): Opcion[] => [
  { valor: null, nombre: todas },
  ...zonas.map((z) => ({ valor: z.id, nombre: z.nombre, color: TIPO_ZONA[z.tipo].color })),
];
