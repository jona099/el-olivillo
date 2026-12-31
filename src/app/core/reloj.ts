import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** La hora, al minuto y también al volver a la app: con el móvil bloqueado el contador se para. */
@Injectable({ providedIn: 'root' })
export class Reloj {
  readonly ahora = signal(new Date());

  constructor() {
    const documento = inject(DOCUMENT);
    const poner = () => this.ahora.set(new Date());
    setInterval(poner, 60_000);
    documento.addEventListener('visibilitychange', () => {
      if (documento.visibilityState === 'visible') poner();
    });
  }
}
