import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Pista } from './pista';

/** Lo primero de cada pantalla: volver, título, los botones que haga falta y el consejo. */
@Component({
  selector: 'app-cabecera',
  imports: [RouterLink, MatButtonModule, MatIconModule, Pista],
  template: `
    <div class="titulo">
      @if (alVolver(); as volver) {
        <button mat-icon-button type="button" class="volver" aria-label="Volver" (click)="volver()">
          <mat-icon svgIcon="volver" />
        </button>
      } @else if (volver(); as ruta) {
        <a mat-icon-button class="volver" [routerLink]="ruta" aria-label="Volver">
          <mat-icon svgIcon="volver" />
        </a>
      }
      <h1>{{ titulo() }}</h1>
      <ng-content />
    </div>
    <app-pista />
  `,
})
export class Cabecera {
  readonly titulo = input.required<string>();
  /** Adónde vuelve; null en las secciones de la barra. */
  readonly volver = input<string | null>('/mas');
  /** En vez de `volver`, cuando depende de cómo se llegó. */
  readonly alVolver = input<() => void>();
}
