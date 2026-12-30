import { Component, computed, input } from '@angular/core';

/** Silueta de una lista mientras llegan sus datos. */
@Component({
  selector: 'app-esqueleto',
  host: { role: 'status' },
  template: `
    <span class="solo-lector">Cargando…</span>
    @for (i of huecos(); track i) {
      <div class="fila" [style.--i]="i">
        <span class="hueso circulo"></span>
        <span class="textos">
          <span class="hueso" [style.width.%]="62 - (i % 3) * 9"></span>
          <span class="hueso fino" [style.width.%]="38 + (i % 2) * 14"></span>
        </span>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      border: 1px solid var(--color-borde);
      border-radius: var(--radio);
      background: var(--color-superficie);
      /* Si los datos llegan enseguida no se llega a ver. */
      animation: aparece 200ms 120ms ease-out backwards;
    }
    .fila {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 16px;
    }
    .fila + .fila {
      border-top: 1px solid var(--color-borde);
    }
    .textos {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 9px;
    }
    .hueso {
      height: 14px;
    }
    .fino {
      height: 11px;
    }
    .circulo {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 50%;
    }
    @keyframes aparece {
      from {
        opacity: 0;
      }
    }
  `,
})
export class Esqueleto {
  readonly filas = input(4);
  protected readonly huecos = computed(() => [...Array(this.filas()).keys()]);
}
