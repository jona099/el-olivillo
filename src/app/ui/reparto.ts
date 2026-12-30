import { Component, computed, input } from '@angular/core';

export interface Parte {
  nombre: string;
  valor: number;
  texto: string;
  /** Más apagada, para comparar con la que importa. */
  suave?: boolean;
}

/** Barras tumbadas con su nombre y su cifra. */
@Component({
  selector: 'app-reparto',
  template: `
    <ul>
      @for (p of partes(); track p.nombre) {
        <li>
          <span>{{ p.nombre }}</span>
          <strong>{{ p.texto }}</strong>
          <span class="via" aria-hidden="true">
            <span
              [hidden]="!p.valor"
              [class.suave]="p.suave"
              [style.width.%]="(100 * Math.abs(p.valor)) / tope()"
              [style.--i]="$index"
            ></span>
          </span>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 4px 12px;
      font-size: 14.5px;
    }
    strong {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .via {
      grid-column: 1 / -1;
      height: 10px;
    }
    .via span {
      display: block;
      min-width: 2px;
      height: 100%;
      border-radius: 0 4px 4px 0;
      background: var(--color-primario);
      transform-origin: left;
      animation: estira 420ms var(--curva) backwards;
      animation-delay: calc(var(--i) * 30ms);
    }
    .via [hidden] {
      display: none;
    }
    .via .suave {
      background: var(--precio-normal);
    }
    @keyframes estira {
      from {
        transform: scaleX(0);
      }
    }
  `,
})
export class Reparto {
  readonly partes = input.required<Parte[]>();
  protected readonly Math = Math;
  protected readonly tope = computed(
    () => Math.max(...this.partes().map((p) => Math.abs(p.valor))) || 1,
  );
}
