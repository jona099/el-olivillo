import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Pistas } from '../ayuda/pistas';
import { temaDe } from '../ayuda/temas';

/** El consejo de la pantalla abierta, hasta que se pulsa «Entendido». */
@Component({
  selector: 'app-pista',
  imports: [MatIconModule],
  template: `
    @if (pista(); as p) {
      <aside aria-label="Consejo" animate.leave="se-va">
        <mat-icon svgIcon="pista" aria-hidden="true" />
        <p>{{ p.pista }}</p>
        <button type="button" (click)="pistas.marcar(p.id)">Entendido</button>
      </aside>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    aside {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0 12px;
      margin-bottom: 16px;
      padding: 14px 16px 6px;
      border-radius: 18px;
      background: #f4e4bd;
      color: #4d380c;
      font-size: 14.5px;
      line-height: 1.45;
      animation: asoma 420ms 200ms var(--curva) backwards;
    }
    p {
      margin: 0;
      text-wrap: pretty;
    }
    button {
      grid-column: 2;
      justify-self: end;
      min-height: 44px;
      margin-right: -8px;
      padding: 0 12px;
      border: 0;
      border-radius: 999px;
      background: none;
      color: inherit;
      font: 600 14.5px var(--letra);
      cursor: pointer;
    }
    .se-va {
      opacity: 0;
      transition: opacity 160ms ease-in;
    }
    @keyframes asoma {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
    }
  `,
})
export class Pista {
  protected readonly pistas = inject(Pistas);
  private readonly router = inject(Router);
  // La pantalla se crea a mitad de la navegación, antes de que cambie la dirección.
  private readonly tema = temaDe(
    this.router.currentNavigation()?.finalUrl?.toString() ?? this.router.url,
  );
  protected readonly pista = computed(() =>
    this.tema?.pista && !this.pistas.vistas().includes(this.tema.id) ? this.tema : null,
  );
}
