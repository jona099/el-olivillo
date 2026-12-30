import { TABLAS, TABLAS_LECTURA, type BdLocal, type Pendiente, type Registro } from './bd-local';
import { Rechazo, TAMANO_PAGINA, type Remoto } from './remoto';

/** Se vuelve a pedir lo último por si otro móvil guardó a la vez y su cambio se confirmó más tarde. */
const SOLAPE_MS = 2 * 60_000;

export const rutaFoto = (foto: { id: string; parcela_id: string }) =>
  `${foto.parcela_id}/${foto.id}.jpg`;

/** Una pasada completa: sube lo pendiente y baja lo nuevo. Lanza el error si no se puede seguir. */
export async function sincronizar(
  bd: BdLocal,
  remoto: Pick<Remoto, 'subirFila' | 'subirArchivo' | 'bajarCambios' | 'bajarTodo'>,
): Promise<void> {
  await subir(bd, remoto);
  await bajar(bd, remoto);
}

async function subir(
  bd: BdLocal,
  remoto: Pick<Remoto, 'subirFila' | 'subirArchivo'>,
): Promise<void> {
  const pendientes = (await bd.pendientes.orderBy('desde').toArray()).filter((p) => !p.error);
  for (const tabla of TABLAS) {
    for (const pendiente of pendientes.filter((p) => p.tabla === tabla)) {
      const fila = (await bd.table(tabla).get(pendiente.id)) as Registro;
      try {
        if (tabla === 'fotos' && !fila.borrado_en) {
          const archivo = await bd.archivos.get(fila.id);
          if (archivo) await remoto.subirArchivo(rutaFoto(fila), archivo.blob);
        }
        await remoto.subirFila(tabla, fila);
      } catch (e) {
        if (!(e instanceof Rechazo)) throw e;
        await cerrar(bd, pendiente, e.message);
        continue;
      }
      await cerrar(bd, pendiente);
    }
  }
}

/** Retira el pendiente, o anota el rechazo, salvo que se haya editado mientras se enviaba. */
async function cerrar(bd: BdLocal, enviado: Pendiente, error?: string): Promise<void> {
  await bd.transaction('rw', bd.pendientes, async () => {
    const actual = await bd.pendientes.get([enviado.tabla, enviado.id]);
    if (actual?.revision !== enviado.revision) return;
    if (error) await bd.pendientes.put({ ...actual, error });
    else await bd.pendientes.delete([enviado.tabla, enviado.id]);
  });
}

async function bajar(
  bd: BdLocal,
  remoto: Pick<Remoto, 'bajarCambios' | 'bajarTodo'>,
): Promise<void> {
  for (const tabla of TABLAS_LECTURA) {
    const filas = await remoto.bajarTodo(tabla);
    await bd.transaction('rw', bd.table(tabla), async () => {
      await bd.table(tabla).clear();
      await bd.table(tabla).bulkPut(filas);
    });
  }
  for (const tabla of TABLAS) {
    const cursor = (await bd.cursores.get(tabla))?.hasta;
    const desde = cursor ? new Date(Date.parse(cursor) - SOLAPE_MS).toISOString() : null;
    for (let inicio = 0; ; inicio += TAMANO_PAGINA) {
      const filas = await remoto.bajarCambios(tabla, desde, inicio);
      await bd.transaction('rw', [bd.table(tabla), bd.pendientes, bd.cursores], async () => {
        // Lo que aún no se ha subido desde este móvil no se pisa.
        const locales = new Set(
          (
            await bd.pendientes
              .where('[tabla+id]')
              .between([tabla, ''], [tabla, '\uffff'])
              .toArray()
          ).map((p) => p.id),
        );
        await bd.table(tabla).bulkPut(filas.filter((f) => !locales.has(f.id)));
        if (filas.length < TAMANO_PAGINA) {
          const hasta = filas.at(-1)?.modificado_en;
          if (hasta) await bd.cursores.put({ tabla, hasta });
        }
      });
      if (filas.length < TAMANO_PAGINA) break;
    }
  }
}

/** Renuncia a los cambios rechazados y recupera lo que diga el servidor. */
export async function descartarRechazados(bd: BdLocal): Promise<void> {
  await bd.transaction(
    'rw',
    [...TABLAS.map((t) => bd.table(t)), bd.archivos, bd.pendientes, bd.cursores],
    async () => {
      for (const p of await bd.pendientes.filter((x) => !!x.error).toArray()) {
        await bd.table(p.tabla).delete(p.id);
        if (p.tabla === 'fotos') await bd.archivos.delete(p.id);
        await bd.pendientes.delete([p.tabla, p.id]);
      }
      await bd.cursores.clear();
    },
  );
}
