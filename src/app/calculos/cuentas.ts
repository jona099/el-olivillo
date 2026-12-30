import type { Cosecha, Labor, Movimiento } from '../core/bd-local';
import { tituloLabor } from '../labores/tipos';

export const CATEGORIAS: Record<string, string> = {
  gasoil: 'Gasoil',
  abono: 'Abono',
  fitosanitarios: 'Fitosanitarios',
  agua: 'Agua',
  luz: 'Luz',
  maquinaria: 'Maquinaria',
  jornales: 'Jornales',
  plantas: 'Plantas y semillas',
  impuestos: 'Impuestos y seguros',
  venta: 'Venta',
  subvencion: 'Subvención',
  otra: 'Otros',
};

export interface Apunte {
  id: string;
  fecha: string;
  tipo: 'gasto' | 'ingreso';
  importe: number;
  categoria: string;
  zona_id: string | null;
  concepto: string;
  enlace: string[];
}

/** Todo el dinero en una lista: lo apuntado en Cuentas, el coste de las labores y la venta de cosecha. */
export function apuntes(
  movimientos: Movimiento[],
  labores: Labor[],
  cosechas: Cosecha[],
): Apunte[] {
  const vivo = (x: { borrado_en: string | null }) => !x.borrado_en;
  return [
    ...movimientos.filter(vivo).map((m) => ({
      ...m,
      categoria: CATEGORIAS[m.categoria] ?? 'Otros',
      enlace: ['/ficha', 'movimiento', m.id],
    })),
    ...labores
      .filter((l) => vivo(l) && l.coste)
      .map((l) => ({
        id: l.id,
        fecha: l.fecha,
        tipo: 'gasto' as const,
        importe: l.coste!,
        // El coste de regar es la luz de la bomba.
        categoria: l.tipo === 'riego' ? 'Luz' : `Labor: ${tituloLabor({ ...l, apero: null })}`,
        zona_id: l.zona_id ?? null,
        concepto: l.nota || tituloLabor(l),
        enlace: ['/labores', l.id],
      })),
    ...cosechas
      .filter((c) => vivo(c) && c.importe)
      .map((c) => ({
        id: c.id,
        fecha: c.fecha,
        tipo: 'ingreso' as const,
        importe: c.importe!,
        categoria: 'Venta',
        zona_id: c.zona_id,
        concepto: c.producto,
        enlace: ['/ficha', 'cosecha', c.id],
      })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function sumarImporte(lista: Apunte[], tipo: Apunte['tipo']): number {
  return Math.round(lista.reduce((s, a) => s + (a.tipo === tipo ? a.importe : 0), 0) * 100) / 100;
}
