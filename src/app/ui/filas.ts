import { Component, computed, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { type Params, RouterLink } from '@angular/router';
import { Sello } from './sello';

export interface Fila {
  id: string;
  enlace: string[];
  parametros?: Params;
  icono?: string;
  /** En vez de dibujo, una muestra de color como la del plano. */
  color?: string;
  titulo: string;
  linea?: string;
  /** A la derecha: una cantidad o un importe. */
  dato?: string;
  /** Lo que hay que mirar; sale en tierra. */
  aviso?: string | null;
  /** Algo secundario, en gris. */
  nota?: string;
}

const PAGINA = 30;

/** Lista de registros que se abren al tocarlos. */
@Component({
  selector: 'app-filas',
  imports: [RouterLink, MatButtonModule, MatIconModule, Sello],
  template: `
    <ul class="lista" [attr.aria-label]="nombre()">
      @for (f of visibles(); track f.id) {
        <li class="entra" [style.--i]="$index % 30">
          <a class="fila" [routerLink]="f.enlace" [queryParams]="f.parametros">
            @if (f.icono) {
              <app-sello [icono]="f.icono" />
            } @else if (f.color) {
              <span class="muestra" [style.background]="f.color"></span>
            }
            <span class="textos">
              <strong>{{ f.titulo }}</strong>
              @if (f.linea) {
                <span class="linea">{{ f.linea }}</span>
              }
            </span>
            @if (f.dato || f.aviso || f.nota) {
              <span class="lado">
                @if (f.dato) {
                  <strong>{{ f.dato }}</strong>
                }
                @if (f.aviso) {
                  <span class="aviso">{{ f.aviso }}</span>
                }
                @if (f.nota) {
                  <span class="nota">{{ f.nota }}</span>
                }
              </span>
            }
            <mat-icon class="seguir" svgIcon="seguir" aria-hidden="true" />
          </a>
        </li>
      }
    </ul>
    @if (filas().length > visibles().length) {
      <button mat-stroked-button type="button" (click)="paginas.set(paginas() + 1)">Ver más</button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .muestra {
      flex: none;
      box-sizing: border-box;
      width: 44px;
      height: 44px;
      border: 7px solid var(--color-relleno);
      border-radius: 50%;
      box-shadow: inset 0 0 0 1px rgb(58 42 29 / 25%);
    }
    .nota {
      color: var(--color-suave);
      font-size: 13px;
    }
    button {
      display: block;
      margin: 16px auto 0;
    }
  `,
})
export class ListaFilas {
  readonly filas = input.required<Fila[]>();
  readonly nombre = input<string>();
  protected readonly paginas = signal(1);
  protected readonly visibles = computed(() => this.filas().slice(0, this.paginas() * PAGINA));
}
