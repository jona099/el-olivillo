import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { Interfaz } from '../ui/interfaz';

/** Con la app abierta se pregunta cada media hora y cada vez que se vuelve a ella. */
const CADA_MS = 30 * 60_000;
/** «Ahora no» la aparta un rato, no para siempre. */
const APLAZADA_MS = 4 * 60 * 60_000;

export interface Version {
  version?: string;
  novedades?: string[];
}

/** Enseña una ventana cuando hay una versión nueva; nunca recarga por su cuenta. */
@Injectable({ providedIn: 'root' })
export class Actualizacion {
  private readonly sw = inject(SwUpdate, { optional: true });
  private readonly ui = inject(Interfaz);
  private readonly documento = inject(DOCUMENT);

  /** La que está descargada y espera a que se recargue. */
  readonly nueva = signal<Version | null>(null);
  readonly ventana = signal(false);
  /** El móvil ha borrado parte de la app guardada: solo se arregla recargando. */
  readonly rota = signal(false);
  private aplazadaHasta = 0;
  /** Lo que se está escribiendo no se interrumpe. Lo pone la pantalla abierta. */
  hayCambios: () => boolean = () => false;

  vigilar(): void {
    if (!this.sw?.isEnabled) return;
    this.sw.versionUpdates.subscribe((e) => {
      if (e.type !== 'VERSION_READY') return;
      this.nueva.set((e.latestVersion.appData as Version | undefined) ?? {});
      this.aplazadaHasta = 0;
      this.ofrecer();
    });
    this.sw.unrecoverable.subscribe(() => {
      this.rota.set(true);
      this.nueva.set({});
      this.ofrecer();
    });
    setInterval(() => void this.buscar(), CADA_MS);
    this.documento.addEventListener('visibilitychange', () => {
      if (this.documento.visibilityState !== 'visible') return;
      void this.buscar();
      this.ofrecer();
    });
  }

  /** Abre la ventana si toca. También se llama al cambiar de pantalla. */
  ofrecer(): void {
    if (this.nueva() && Date.now() >= this.aplazadaHasta && !this.hayCambios())
      this.ventana.set(true);
  }

  /** Devuelve si hay una nueva, o null si no se ha podido preguntar. */
  async buscar(): Promise<boolean | null> {
    if (this.nueva()) return true;
    if (!this.sw?.isEnabled) return false;
    try {
      return await this.sw.checkForUpdate();
    } catch {
      return null;
    }
  }

  aplazar(): void {
    this.aplazadaHasta = Date.now() + APLAZADA_MS;
    this.ventana.set(false);
  }

  recargar(): void {
    this.ventana.set(false);
    // La página se va: la espera se queda puesta hasta entonces.
    void this.ui.esperar('Cargando la versión nueva…', new Promise(() => undefined));
    void Promise.resolve(this.sw?.isEnabled && !this.rota() && this.sw.activateUpdate())
      .catch(() => undefined)
      .then(() => this.documento.location.reload());
  }
}
