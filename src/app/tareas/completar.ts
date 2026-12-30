import type { BdLocal, Fila, Labor, Tabla, Tarea, TareaHecha } from '../core/bd-local';
import { siguiente } from '../core/fechas';
import { idFijo } from '../core/id-fijo';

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
