import { Component, computed, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { type Params, RouterLink } from '@angular/router';

export interface Fila {
  id: string;
  enlace: string[];
  parametros?: Params;
  icono?: string;
  titulo: string;
  linea?: string;
  /** A la derecha: una cantidad o un importe. */
  dato?: string;
  /** Lo que hay que mirar; sale en tierra. */
  aviso?: string | null;
}

const PAGINA = 30;

/** Lista de registros que se abren al tocarlos. */
@Component({
  selector: 'app-filas',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatListModule],
  template: `
    <mat-nav-list>
      @for (f of visibles(); track f.id) {
        <a
          mat-list-item
          class="entra"
          [style.--i]="$index % 30"
          [routerLink]="f.enlace"
          [queryParams]="f.parametros"
        >
          @if (f.icono) {
            <mat-icon matListItemIcon [svgIcon]="f.icono" aria-hidden="true" />
          }
          <span matListItemTitle>{{ f.titulo }}</span>
          @if (f.linea) {
            <span matListItemLine>{{ f.linea }}</span>
          }
          @if (f.dato || f.aviso) {
            <span matListItemMeta class="lado">
              @if (f.dato) {
                <strong>{{ f.dato }}</strong>
              }
              @if (f.aviso) {
                <span class="aviso">{{ f.aviso }}</span>
              }
            </span>
          }
        </a>
      }
    </mat-nav-list>
    @if (filas().length > visibles().length) {
      <button mat-stroked-button type="button" (click)="paginas.set(paginas() + 1)">Ver más</button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    /* Un nombre largo pasa a otra línea en vez de cortarse. */
    mat-nav-list a.mat-mdc-list-item {
      height: auto;
      min-height: 64px;
      padding-block: 10px;
      align-items: center;
    }
    mat-nav-list a .mdc-list-item__primary-text,
    mat-nav-list a .mdc-list-item__secondary-text {
      margin: 0;
      line-height: 1.35;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    mat-nav-list a .mdc-list-item__primary-text::before,
    mat-nav-list a .mdc-list-item__primary-text::after,
    mat-nav-list a .mdc-list-item__secondary-text::before,
    mat-nav-list a .lado::before {
      display: none;
    }
    mat-nav-list a .mat-mdc-list-item-icon {
      align-self: center;
      margin-block: 0;
    }
    mat-nav-list .lado.mdc-list-item__end {
      flex: none;
      align-self: center;
      margin-block: 0;
      line-height: 1.35;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    strong {
      color: var(--color-primario-oscuro);
      font-weight: 600;
    }
    .aviso {
      color: var(--color-acento);
      font-size: 12.5px;
      font-weight: 600;
    }
    button {
      display: block;
      margin: 14px auto 0;
    }
  `,
})
export class ListaFilas {
  readonly filas = input.required<Fila[]>();
  protected readonly paginas = signal(1);
  protected readonly visibles = computed(() => this.filas().slice(0, this.paginas() * PAGINA));
}
