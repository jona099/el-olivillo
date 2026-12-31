import { Injectable, signal } from '@angular/core';

const CLAVE = 'olivillo-pistas';

function guardadas(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
  } catch {
    return [];
  }
}

/** Consejos de primera vez que ya se han leído en este móvil. */
@Injectable({ providedIn: 'root' })
export class Pistas {
  readonly vistas = signal(guardadas());

  marcar(id: string): void {
    this.poner([...new Set([...this.vistas(), id])]);
  }

  olvidar(): void {
    this.poner([]);
  }

  private poner(ids: string[]): void {
    this.vistas.set(ids);
    localStorage.setItem(CLAVE, JSON.stringify(ids));
  }
}
