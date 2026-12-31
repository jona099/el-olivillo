import {
  Component,
  type ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Sello } from '../ui/sello';
import { temaDe } from './temas';

/** Hoja que sube desde abajo con la ayuda de la pantalla que se está viendo. */
@Component({
  selector: 'app-ayuda-rapida',
  imports: [RouterLink, MatButtonModule, MatIconModule, Sello],
  template: `
    <dialog #hoja aria-labelledby="ayuda-titulo" (close)="cerrar.emit()" closedby="any">
      <div class="dentro">
        <header>
          <app-sello [icono]="tema()?.icono ?? 'ayuda'" />
          <h2 id="ayuda-titulo">{{ tema()?.titulo ?? 'Ayuda' }}</h2>
          <button mat-icon-button type="button" aria-label="Cerrar la ayuda" (click)="hoja.close()">
            <mat-icon svgIcon="quitar" />
          </button>
        </header>
        @if (tema(); as t) {
          @if (t.pista) {
            <p>{{ t.pista }}</p>
          }
          <ul>
            @for (p of t.pasos; track p) {
              <li>{{ p }}</li>
            }
          </ul>
        } @else {
          <p>Busca lo que quieras hacer en el panel de ayuda. Está explicado paso a paso.</p>
        }
        <a mat-stroked-button routerLink="/ayuda" (click)="hoja.close()">Ver toda la ayuda</a>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      box-sizing: border-box;
      width: 100%;
      max-width: 560px;
      max-height: 85dvh;
      margin: auto auto 0;
      padding: 0;
      border: 0;
      border-radius: 28px 28px 0 0;
      background: var(--color-superficie);
      color: var(--color-primario-oscuro);
      overscroll-behavior: contain;
      transform: translateY(100%);
      transition:
        transform 380ms var(--curva),
        overlay 380ms allow-discrete,
        display 380ms allow-discrete;
    }
    dialog::backdrop {
      background: rgb(58 42 29 / 55%);
      opacity: 0;
      transition:
        opacity 260ms ease-out,
        overlay 260ms allow-discrete,
        display 260ms allow-discrete;
    }
    dialog[open] {
      transform: none;
    }
    dialog[open]::backdrop {
      opacity: 1;
    }
    @starting-style {
      dialog[open] {
        transform: translateY(100%);
      }
      dialog[open]::backdrop {
        opacity: 0;
      }
    }
    .dentro {
      padding: 20px 20px calc(24px + env(safe-area-inset-bottom));
    }
    header {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 14px;
    }
    h2 {
      flex: 1;
      margin: 0;
      font-size: 22px;
      text-wrap: balance;
    }
    p {
      margin: 0 0 12px;
      text-wrap: pretty;
    }
    ul {
      display: grid;
      gap: 12px;
      margin: 0 0 22px;
      padding: 0;
      list-style: none;
    }
    li {
      position: relative;
      padding-left: 26px;
      text-wrap: pretty;
    }
    /* Una hoja de olivo en cada punto. */
    li::before {
      content: '';
      position: absolute;
      top: 6px;
      left: 2px;
      width: 13px;
      height: 13px;
      border-radius: 0 100% 0 100%;
      background: var(--color-primario);
    }
    a {
      width: 100%;
      height: 50px;
    }
  `,
})
export class AyudaRapida {
  readonly url = input.required<string>();
  readonly cerrar = output<void>();
  protected readonly tema = computed(() => temaDe(this.url()));
  private readonly hoja = viewChild.required<ElementRef<HTMLDialogElement>>('hoja');

  constructor() {
    effect(() => this.hoja().nativeElement.showModal());
  }
}
