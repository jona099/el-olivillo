import { Component, computed, input, linkedSignal } from '@angular/core';

export interface Barra {
  /** Debajo de la barra; vacía si no cabe. */
  eje: string;
  nombre: string;
  /** Null: no hay dato, que no es lo mismo que cero. */
  valor: number | null;
  texto: string;
  tono?: 'barata' | 'normal' | 'cara' | 'suave';
}

/** Barras que se consultan tocando o arrastrando el dedo. Los mismos datos salen en una tabla. */
@Component({
  selector: 'app-barras',
  template: `
    <p class="lectura" aria-live="polite">
      @if (elegida(); as e) {
        <span>{{ e.nombre }}</span>
        <strong>{{ e.texto }}</strong>
      }
    </p>
    <div
      class="lienzo"
      tabindex="0"
      role="group"
      [attr.aria-label]="titulo() + '. Usa las flechas para recorrerla.'"
      [style.height.px]="alto()"
      (pointerdown)="tocar($event)"
      (pointermove)="tocar($event)"
      (keydown.arrowleft)="mover(-1, $event)"
      (keydown.arrowright)="mover(1, $event)"
    >
      <span class="guia" [style.bottom.%]="cero()"></span>
      <span class="guia tenue" [style.bottom.%]="50"></span>
      <span class="guia tenue" [style.bottom.%]="100"></span>
      @for (b of dibujo(); track $index) {
        <span class="hueco" [class.elegida]="$index === indice()">
          @if (b.hay) {
            <span
              class="barra"
              [class]="b.tono ?? ''"
              [class.abajo]="b.negativa"
              [style.bottom.%]="b.base"
              [style.height.%]="b.alto"
              [style.--i]="$index"
            ></span>
          }
        </span>
      }
    </div>
    <div class="ejes" aria-hidden="true">
      @for (b of datos(); track $index) {
        <span
          ><span>{{ b.eje }}</span></span
        >
      }
    </div>
    <details>
      <summary>Ver en tabla</summary>
      <table>
        <tbody>
          @for (b of datos(); track $index) {
            <tr>
              <th scope="row">{{ b.nombre }}</th>
              <td>{{ b.texto }}</td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
  styleUrl: './barras.scss',
})
export class Barras {
  readonly titulo = input.required<string>();
  readonly datos = input.required<Barra[]>();
  readonly alto = input(170);
  /** La que se enseña de entrada; si no se dice, la última con dato. */
  readonly inicial = input<number | null>(null);

  protected readonly indice = linkedSignal(() => {
    const datos = this.datos();
    const i = this.inicial();
    if (i !== null && datos[i]) return i;
    const ultima = datos.findLastIndex((b) => b.valor !== null);
    return ultima < 0 ? datos.length - 1 : ultima;
  });
  protected readonly elegida = computed(() => this.datos()[this.indice()]);

  private readonly rango = computed(() => {
    const valores = this.datos().map((b) => b.valor ?? 0);
    const min = Math.min(0, ...valores);
    const max = Math.max(0, ...valores);
    return { min, largo: max - min || 1 };
  });
  protected readonly cero = computed(() => (-this.rango().min / this.rango().largo) * 100);
  protected readonly dibujo = computed(() =>
    this.datos().map((b) => {
      const alto = (Math.abs(b.valor ?? 0) / this.rango().largo) * 100;
      const negativa = (b.valor ?? 0) < 0;
      return {
        hay: b.valor !== null,
        tono: b.tono,
        negativa,
        alto,
        base: negativa ? this.cero() - alto : this.cero(),
      };
    }),
  );

  protected tocar(e: PointerEvent): void {
    const caja = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.datos().length;
    const i = Math.floor(((e.clientX - caja.left) / caja.width) * n);
    this.indice.set(Math.max(0, Math.min(n - 1, i)));
  }

  protected mover(paso: number, e: Event): void {
    e.preventDefault();
    this.indice.update((i) => Math.max(0, Math.min(this.datos().length - 1, i + paso)));
  }
}
