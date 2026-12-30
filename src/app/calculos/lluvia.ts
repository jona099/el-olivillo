import type { Lluvia } from '../core/bd-local';

export interface DiaLluvia {
  fecha: string;
  mm: number;
  /** Identificador de lo apuntado; falta si es una estimación. */
  id?: string;
}

/** Lo apuntado manda; los días sin apuntar se completan con la estimación. */
export function lluviaPorDia(
  medida: Lluvia[],
  estimada: { fecha: string; mm: number }[],
): DiaLluvia[] {
  const dias = new Map<string, DiaLluvia>(estimada.map((e) => [e.fecha, { ...e }]));
  for (const m of medida)
    if (!m.borrado_en) dias.set(m.fecha, { fecha: m.fecha, mm: m.mm, id: m.id });
  return [...dias.values()].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export const sumarLluvia = (dias: DiaLluvia[]) =>
  Math.round(dias.reduce((s, d) => s + d.mm, 0) * 10) / 10;
