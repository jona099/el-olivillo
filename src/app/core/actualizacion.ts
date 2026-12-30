import { DOCUMENT, Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';

/** Ofrece recargar cuando hay una versión nueva; nunca recarga por su cuenta. */
@Injectable({ providedIn: 'root' })
export class Actualizacion {
  private readonly sw = inject(SwUpdate, { optional: true });
  private readonly avisos = inject(MatSnackBar);
  private readonly documento = inject(DOCUMENT);

  vigilar(): void {
    if (!this.sw?.isEnabled) return;
    this.sw.versionUpdates.pipe(filter((e) => e.type === 'VERSION_READY')).subscribe(() => {
      this.avisos
        .open('Hay una versión nueva', 'Actualizar')
        .onAction()
        .subscribe(() => this.documento.location.reload());
    });
  }
}
