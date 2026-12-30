import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Estado de red que informa el navegador. No garantiza que el servidor responda. */
@Injectable({ providedIn: 'root' })
export class Conexion {
  private readonly ventana = inject(DOCUMENT).defaultView;
  private readonly estado = signal(this.ventana?.navigator.onLine ?? true);
  readonly enLinea = this.estado.asReadonly();

  constructor() {
    this.ventana?.addEventListener('online', () => this.estado.set(true));
    this.ventana?.addEventListener('offline', () => this.estado.set(false));
  }
}
