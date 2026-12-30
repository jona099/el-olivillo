import type { Articulo, Labor, Mantenimiento, Maquina, MovimientoStock } from '../core/bd-local';
import { sumar } from '../core/fechas';

export function existencias(movimientos: MovimientoStock[]): Map<string, number> {
  const r = new Map<string, number>();
  for (const m of movimientos)
    if (!m.borrado_en)
      r.set(m.articulo_id, Math.round(((r.get(m.articulo_id) ?? 0) + m.cantidad) * 1000) / 1000);
  return r;
}

const AVISO_CADUCIDAD_DIAS = 30;

/** Qué hay que mirar de un artículo, o null si está bien. */
export function avisoArticulo(a: Articulo, quedan: number, hoy: string): string | null {
  if (quedan > 0 && a.caducidad && a.caducidad < hoy) return 'Caducado';
  if (a.minimo != null && quedan < a.minimo) return quedan <= 0 ? 'Agotado' : 'Queda poco';
  if (quedan > 0 && a.caducidad && a.caducidad <= sumar(hoy, AVISO_CADUCIDAD_DIAS, 'dias'))
    return 'Caduca pronto';
  return null;
}

/** Las que tenía al darla de alta más las de sus labores. */
export function horasMaquina(m: Maquina, labores: Labor[]): number {
  const minutos = labores
    .filter((l) => l.maquina_id === m.id && !l.borrado_en)
    .reduce((s, l) => s + (l.duracion_min ?? 0), 0);
  return Math.round((m.horas_iniciales + minutos / 60) * 10) / 10;
}

export interface Vencimiento {
  /** Fecha en que toca, si va por meses. */
  fecha: string | null;
  /** Horas que quedan, si va por horas. */
  horas: number | null;
  vencido: boolean;
}

export function vencimiento(m: Mantenimiento, horas: number, hoy: string): Vencimiento {
  const fecha = m.cada_meses ? sumar(m.ultima_fecha, m.cada_meses, 'meses') : null;
  const quedan = m.cada_horas
    ? Math.round((m.ultimas_horas + m.cada_horas - horas) * 10) / 10
    : null;
  return {
    fecha,
    horas: quedan,
    vencido: (!!fecha && fecha <= hoy) || (quedan !== null && quedan <= 0),
  };
}
