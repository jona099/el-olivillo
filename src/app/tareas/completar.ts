import type { BdLocal, Fila, Labor, Tabla, Tarea, TareaHecha } from '../core/bd-local';
import { siguiente } from '../core/fechas';

/**
 * Mismo identificador para la misma vez de la misma tarea: si dos personas la completan
 * sin cobertura, al sincronizar queda una sola.
 */
async function idFijo(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto);
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', datos)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

export interface Completada {
  proxima: string | null;
  deshacer: () => Promise<void>;
}

/** Marca la tarea como hecha, apunta su labor si tiene tipo y calcula la próxima vez. */
export async function completar(bd: BdLocal, tarea: Tarea, fecha: string): Promise<Completada> {
  const comun = {
    parcela_id: tarea.parcela_id,
    creado_en: new Date().toISOString(),
    borrado_en: null,
  };
  const clave = `${tarea.id}/${tarea.fecha}`;
  const idLabor = await idFijo(`labor/${clave}`);
  // Si se reabrió la tarea, su labor puede seguir ahí con fotos, nota o coste ya apuntados.
  const previa = await bd.labores.get(idLabor);
  const labor: Labor | null = tarea.tipo && {
    ...comun,
    id: idLabor,
    ...(previa && !previa.borrado_en ? previa : {}),
    tipo: tarea.tipo,
    fecha,
    zona_id: tarea.zona_id,
    nota: previa && !previa.borrado_en ? previa.nota : tarea.titulo,
  };
  const hecha: TareaHecha = {
    ...comun,
    id: await idFijo(`hecha/${clave}`),
    tarea_id: tarea.id,
    prevista: tarea.fecha,
    fecha,
    labor_id: labor?.id ?? null,
  };
  const proxima = siguiente(tarea, fecha);
  const nuevas: { tabla: Tabla; fila: Fila }[] = [
    ...(labor ? [{ tabla: 'labores' as const, fila: labor }] : []),
    { tabla: 'tareas_hechas', fila: hecha },
  ];
  await bd.guardar([
    {
      tabla: 'tareas',
      fila: proxima ? { ...tarea, fecha: proxima } : { ...tarea, hecha_en: fecha },
    },
    ...nuevas,
  ]);
  return {
    proxima,
    deshacer: () => {
      const borrado_en = new Date().toISOString();
      return bd.guardar([
        { tabla: 'tareas', fila: tarea },
        ...nuevas.map(({ tabla, fila }) => ({ tabla, fila: { ...fila, borrado_en } })),
      ]);
    },
  };
}
