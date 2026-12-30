import { Injectable, computed, inject, signal } from '@angular/core';
import { BdLocal } from './bd-local';
import { SUPABASE } from './supabase';

interface Usuario {
  id: string;
  email: string;
}

const CLAVE_USUARIO = 'olivillo-usuario';

function usuarioGuardado(): Usuario | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_USUARIO) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Recuerda quién entró aparte de Supabase: sin cobertura su sesión caduca y no se puede
 * renovar, pero la app tiene que seguir abriéndose con los datos del móvil.
 */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly supabase = inject(SUPABASE);
  private readonly actual = signal(usuarioGuardado());
  readonly usuario = this.actual.asReadonly();
  private readonly usuarioId = computed(() => this.actual()?.id);

  /** Una base por usuario, para que nadie vea lo de otro en un móvil compartido. */
  readonly bd = computed(() => {
    const id = this.usuarioId();
    return id ? new BdLocal(`olivillo-${id}`) : null;
  });

  constructor() {
    this.supabase.auth.onAuthStateChange((evento, sesion) => {
      if (sesion) this.recordar({ id: sesion.user.id, email: sesion.user.email ?? '' });
      else if (evento === 'SIGNED_OUT') this.recordar(null);
    });
  }

  /** Devuelve un mensaje de error, o null si ha ido bien. */
  async entrar(email: string, password: string): Promise<string | null> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === 'invalid_credentials') return 'El email o la contraseña no son correctos.';
      if (error.status === 429) return 'Demasiados intentos. Espera unos minutos.';
      if (error.name === 'AuthRetryableFetchError')
        return 'No hay conexión con el servidor. La primera vez hace falta cobertura para entrar.';
      return 'No se ha podido entrar. Inténtalo de nuevo.';
    }
    this.recordar({ id: data.user.id, email: data.user.email ?? email });
    // Pide al navegador que no borre los datos cuando ande justo de espacio.
    void navigator.storage?.persist?.();
    return null;
  }

  async cambiarClave(vieja: string, nueva: string): Promise<string | null> {
    const email = this.actual()?.email ?? '';
    const fallo = await this.entrar(email, vieja);
    if (fallo) return fallo;
    const { error } = await this.supabase.auth.updateUser({ password: nueva });
    if (error?.code === 'same_password') return 'La contraseña nueva es igual que la actual.';
    if (error?.code === 'weak_password') return 'Esa contraseña es demasiado fácil.';
    return error ? 'No se ha podido cambiar la contraseña.' : null;
  }

  /** Cierra la sesión y borra los datos de este móvil, también lo que no se haya subido. */
  async salir(): Promise<void> {
    const bd = this.bd();
    const { error } = await this.supabase.auth.signOut({ scope: 'local' });
    if (error) {
      // Sin red Supabase conserva la sesión; aquí hay que cerrarla igualmente.
      for (const clave of Object.keys(localStorage))
        if (clave.startsWith('sb-')) localStorage.removeItem(clave);
    }
    this.recordar(null);
    await bd?.delete({ disableAutoOpen: true });
  }

  private recordar(usuario: Usuario | null): void {
    if (usuario) localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
    else localStorage.removeItem(CLAVE_USUARIO);
    this.actual.set(usuario);
  }
}
