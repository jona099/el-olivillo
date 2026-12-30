import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Lo que se ve cuando una lista no tiene nada, con sitio para un botón. */
@Component({
  selector: 'app-vacio',
  imports: [MatIconModule],
  template: `
    <div class="dibujo" aria-hidden="true">
      <svg viewBox="0 0 160 96">
        <path class="rama" d="M18 74C42 80 62 78 80 70c18 8 38 10 62 4" />
        <g class="hojas">
          <path d="M30 74C22 62 24 50 34 42c6 12 5 23-4 32z" />
          <path d="M50 77c-3-12 2-22 13-27 2 12-2 21-13 27z" />
          <path d="M130 74c8-12 6-24-4-32-6 12-5 23 4 32z" />
          <path d="M110 77c3-12-2-22-13-27-2 12 2 21 13 27z" />
        </g>
        <ellipse class="aceituna" cx="40" cy="86" rx="5" ry="7" />
        <ellipse class="aceituna" cx="120" cy="86" rx="5" ry="7" />
      </svg>
      <span class="sello"><mat-icon [svgIcon]="icono()" /></span>
    </div>
    <p class="titulo-vacio">{{ titulo() }}</p>
    @if (texto(); as t) {
      <p class="texto">{{ t }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 28px 16px;
      text-align: center;
    }
    .dibujo {
      position: relative;
      width: 176px;
      margin-bottom: 14px;
    }
    svg {
      display: block;
    }
    .rama {
      fill: none;
      stroke: var(--color-borde-fuerte);
      stroke-width: 3;
      stroke-linecap: round;
    }
    .hojas {
      fill: color-mix(in srgb, var(--color-primario) 34%, var(--color-fondo));
    }
    .aceituna {
      fill: var(--color-acento);
    }
    .sello {
      position: absolute;
      top: 2px;
      left: 50%;
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      margin-left: -32px;
      border-radius: 50%;
      background: var(--color-primario);
      color: var(--color-sobre-primario);
    }
    p {
      margin: 0;
    }
    .titulo-vacio {
      font: 500 20px/1.25 var(--letra-titulos);
      text-wrap: balance;
    }
    .texto {
      max-width: 320px;
      margin-top: 6px;
      color: var(--color-suave);
      text-wrap: pretty;
    }
  `,
})
export class Vacio {
  readonly icono = input.required<string>();
  readonly titulo = input.required<string>();
  readonly texto = input<string>();
}
