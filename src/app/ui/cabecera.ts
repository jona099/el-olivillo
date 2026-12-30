import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

/** Volver, título y, dentro, los botones que haga falta. */
@Component({
  selector: 'app-cabecera',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  host: { class: 'titulo' },
  template: `
    <a mat-icon-button [routerLink]="volver()" aria-label="Volver">
      <mat-icon svgIcon="volver" />
    </a>
    <h1>{{ titulo() }}</h1>
    <ng-content />
  `,
})
export class Cabecera {
  readonly titulo = input.required<string>();
  readonly volver = input<string | string[]>('/mas');
}
