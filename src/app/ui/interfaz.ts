import { Injectable, signal } from '@angular/core';

export type Tono = 'exito' | 'error' | 'info';

interface Accion {
  texto: string;
  hacer: () => unknown;
}

export interface Mensaje {
  id: number;
  tono: Tono;
  texto: string;
  accion?: Accion;
}

export interface Pregunta {
  titulo: string;
  texto: string;
  aceptar: string;
  cancelar?: string;
  /** Lo que se acepta borra o pierde algo. */
  peligro?: boolean;
}

const NORMAL_MS = 4000;
/** Más tiempo si hay algo que pulsar. */
const CON_ACCION_MS = 8000;
/** Una espera más corta no se enseña: solo sería un parpadeo. */
const GRACIA_MS = 250;

/** Lo que la app le dice al usuario por encima de la pantalla. Lo pinta `Capas`. */
@Injectable({ providedIn: 'root' })
export class Interfaz {
  readonly mensaje = signal<Mensaje | null>(null);
  readonly pregunta = signal<Pregunta | null>(null);
  readonly espera = signal<string | null>(null);

  private siguiente = 0;
  private reloj?: ReturnType<typeof setTimeout>;
  private responder?: (si: boolean) => void;

  exito(texto: string, accion?: Accion): void {
    this.mostrar('exito', texto, accion);
  }

  info(texto: string): void {
    this.mostrar('info', texto);
  }

  error(texto: string): void {
    this.mostrar('error', texto);
  }

  private mostrar(tono: Tono, texto: string, accion?: Accion): void {
    clearTimeout(this.reloj);
    this.mensaje.set({ id: ++this.siguiente, tono, texto, accion });
    this.reloj = setTimeout(() => this.cerrarMensaje(), accion ? CON_ACCION_MS : NORMAL_MS);
  }

  cerrarMensaje(): void {
    clearTimeout(this.reloj);
    this.mensaje.set(null);
  }

  confirmar(pregunta: Pregunta): Promise<boolean> {
    this.contestar(false);
    this.pregunta.set(pregunta);
    return new Promise((r) => (this.responder = r));
  }

  contestar(si: boolean): void {
    this.pregunta.set(null);
    this.responder?.(si);
    this.responder = undefined;
  }

  /** Tapa la pantalla mientras dura algo que no se puede interrumpir. */
  async esperar<T>(texto: string, trabajo: Promise<T>): Promise<T> {
    const reloj = setTimeout(() => this.espera.set(texto), GRACIA_MS);
    try {
      return await trabajo;
    } finally {
      clearTimeout(reloj);
      this.espera.set(null);
    }
  }
}
