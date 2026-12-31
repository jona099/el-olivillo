import { Component, computed, inject, input, model } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AjustesFinca } from '../core/ajustes';

/** Pasa de una campaña a otra. */
@Component({
  selector: 'app-campanas',
  imports: [MatIconModule],
  template: `
    <button type="button" aria-label="Campaña anterior" (click)="ano.set(ano() - 1)">
      <mat-icon svgIcon="volver" />
    </button>
    <span aria-live="polite">Campaña {{ ajustes.nombreCampana(ano()) }}</span>
    <button
      type="button"
      class="siguiente"
      aria-label="Campaña siguiente"
      [disabled]="ano() >= tope()"
      (click)="ano.set(ano() + 1)"
    >
      <mat-icon svgIcon="volver" />
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
      padding: 5px;
      border-radius: 999px;
      box-shadow: var(--canto);
      background: var(--color-superficie);
      font-weight: 600;
    }
    :host-context(.bloque) {
      background: var(--color-campo);
      box-shadow: none;
    }
    button {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--tinta-fondo);
      color: var(--color-primario);
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.35;
    }
    .siguiente {
      transform: scaleX(-1);
    }
  `,
})
export class Campanas {
  readonly ano = model.required<number>();
  readonly maxima = input<number>();
  protected readonly ajustes = inject(AjustesFinca);
  protected readonly tope = computed(() => this.maxima() ?? this.ajustes.campanaActual());
}
