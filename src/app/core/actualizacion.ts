import { DOCUMENT, Injectable, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { Interfaz } from '../ui/interfaz';

/** Ofrece recargar cuando hay una versión nueva; nunca recarga por su cuenta. */
@Injectable({ providedIn: 'root' })
export class Actualizacion {
  private readonly sw = inject(SwUpdate, { optional: true });
  private readonly ui = inject(Interfaz);
  private readonly documento = inject(DOCUMENT);

  vigilar(): void {
    if (!this.sw?.isEnabled) return;
    this.sw.versionUpdates.pipe(filter((e) => e.type === 'VERSION_READY')).subscribe(() => {
      this.ui.fijo('Hay una versión nueva', {
        texto: 'Actualizar',
        hacer: () => this.documento.location.reload(),
      });
    });
  }
}
