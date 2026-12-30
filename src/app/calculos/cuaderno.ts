import type { BdLocal, Tratamiento, MovimientoStock } from '../core/bd-local';
import { sumar } from '../core/fechas';
import { idFijo } from '../core/id-fijo';

export type Estado = 'Sin confirmar' | 'Vigente' | 'Rectificado' | 'Anulado' | 'Anulación';

/** Cómo está cada tratamiento según los que lo rectifican o lo anulan. */
export function estados(todos: Tratamiento[]): Map<string, Estado> {
  const vivos = todos.filter((t) => !t.borrado_en);
  const sustituido = new Map(
    vivos.filter((t) => t.confirmado_en && t.rectifica_id).map((t) => [t.rectifica_id!, t]),
  );
  return new Map(
    vivos.map((t) => {
      const otro = sustituido.get(t.id);
      if (!t.confirmado_en) return [t.id, 'Sin confirmar'];
      if (otro) return [t.id, otro.anula ? 'Anulado' : 'Rectificado'];
      return [t.id, t.anula ? 'Anulación' : 'Vigente'];
    }),
  );
}

/** Primer día en que ya se puede cosechar. */
export const finPlazo = (t: Tratamiento): string | null =>
  t.plazo_dias == null ? null : sumar(t.fecha, t.plazo_dias, 'dias');

/** Tratamientos cuyo plazo de seguridad sigue corriendo ese día. */
export function enPlazo(todos: Tratamiento[], dia: string): Tratamiento[] {
  const e = estados(todos);
  return todos.filter(
    (t) => e.get(t.id) === 'Vigente' && t.fecha <= dia && (finPlazo(t) ?? '') > dia,
  );
}

/** Cierra el tratamiento y descuenta el producto; si rectifica a otro, devuelve lo que aquel gastó. */
export async function confirmar(bd: BdLocal, t: Tratamiento): Promise<void> {
  const ahora = new Date().toISOString();
  const salida = (id: string) => idFijo(`stock/${id}`);
  const anterior = t.rectifica_id
    ? await bd.stock_movimientos.get(await salida(t.rectifica_id))
    : undefined;
  const gasto: MovimientoStock[] =
    !t.anula && t.articulo_id && t.cantidad
      ? [
          {
            id: await salida(t.id),
            parcela_id: t.parcela_id,
            creado_en: ahora,
            borrado_en: null,
            articulo_id: t.articulo_id,
            fecha: t.fecha,
            cantidad: -t.cantidad,
            motivo: `Tratamiento: ${t.plaga}`,
            tratamiento_id: t.id,
          },
        ]
      : [];
  await bd.guardar([
    { tabla: 'tratamientos', fila: { ...t, confirmado_en: ahora } },
    ...(anterior && !anterior.borrado_en
      ? [{ tabla: 'stock_movimientos' as const, fila: { ...anterior, borrado_en: ahora } }]
      : []),
    ...gasto.map((fila) => ({ tabla: 'stock_movimientos' as const, fila })),
  ]);
}
