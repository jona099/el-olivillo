import { Injectable, inject } from '@angular/core';
import type { Registro, Tabla, TablaLectura } from './bd-local';
import { SUPABASE } from './supabase';

/** El servidor ha contestado que no: reintentar sin cambiar nada no sirve. */
export class Rechazo extends Error {}

/** Falta la sesión: hay que volver a entrar, pero los cambios siguen siendo válidos. */
export class SinSesion extends Error {}

export const TAMANO_PAGINA = 500;

interface Fallo {
  message: string;
  code?: string;
  status?: number | string;
  statusCode?: number | string;
}

function clasificar(fallo: Fallo, estado?: number): Error {
  const http = estado || Number(fallo.status) || Number(fallo.statusCode) || 0;
  if (http === 401) return new SinSesion(fallo.message);
  // 408 y 429 son pasajeros, igual que la falta de red (0) y los fallos del servidor (5xx).
  if (http >= 400 && http < 500 && http !== 408 && http !== 429) return new Rechazo(fallo.message);
  return new Error(fallo.message);
}

@Injectable({ providedIn: 'root' })
export class Remoto {
  private readonly supabase = inject(SUPABASE);

  async comprobarSesion(usuarioId: string): Promise<void> {
    const { data, error } = await this.supabase.auth.getSession();
    if (data.session?.user.id === usuarioId) return;
    if (error?.name === 'AuthRetryableFetchError') throw new Error(error.message);
    throw new SinSesion('Vuelve a entrar para sincronizar');
  }

  async subirFila(tabla: Tabla, fila: Registro): Promise<void> {
    const datos: Partial<Registro> = { ...fila };
    delete datos.creado_por;
    delete datos.creado_en;
    delete datos.modificado_en;
    const { error, status } = await this.supabase.from(tabla).upsert(datos);
    if (error) throw clasificar(error, status);
  }

  async subirArchivo(ruta: string, blob: Blob): Promise<void> {
    const { error } = await this.supabase.storage
      .from('fotos')
      .upload(ruta, blob, { contentType: 'image/jpeg' });
    if (!error) return;
    const fallo = error as Fallo;
    // Ya se subió en un intento anterior cuya respuesta se perdió.
    if (String(fallo.statusCode) === '409' || String(fallo.status) === '409') return;
    throw clasificar(fallo);
  }

  async bajarArchivo(ruta: string): Promise<Blob> {
    const { data, error } = await this.supabase.storage.from('fotos').download(ruta);
    if (error) throw clasificar(error as Fallo);
    return data;
  }

  /** Página de registros modificados después de `desde`, por orden de modificación. */
  async bajarCambios(tabla: Tabla, desde: string | null, inicio: number): Promise<Registro[]> {
    let consulta = this.supabase.from(tabla).select('*');
    if (desde) consulta = consulta.gt('modificado_en', desde);
    const { data, error, status } = await consulta
      .order('modificado_en')
      .order('id')
      .range(inicio, inicio + TAMANO_PAGINA - 1);
    if (error) throw clasificar(error, status);
    return data as Registro[];
  }

  async bajarTodo(tabla: TablaLectura): Promise<unknown[]> {
    const { data, error, status } = await this.supabase.from(tabla).select('*');
    if (error) throw clasificar(error, status);
    return data;
  }
}
