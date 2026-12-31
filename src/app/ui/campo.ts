import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  contentChild,
  inject,
  input,
} from '@angular/core';
import { NgControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { type Atajo, estadoDe } from './formularios';

let siguiente = 0;

/**
 * Rótulo, dibujo, unidad, ayuda y fallo alrededor de un `<input>`, `<select>` o `<textarea>`.
 * El aspecto está en estilos/_formularios.scss.
 */
@Component({
  selector: 'app-campo',
  imports: [MatIconModule],
  host: { '[class.con-fallo]': '!!aviso()' },
  template: `
    <div class="rotulo">
      <label [attr.for]="id">{{ etiqueta() }}</label>
      @if (hace()) {
        <span class="hace-falta" aria-hidden="true">*</span>
      }
    </div>
    <div class="caja">
      @if (icono(); as i) {
        <mat-icon [svgIcon]="i" aria-hidden="true" />
      }
      <ng-content />
      @if (sufijo(); as s) {
        <span class="sufijo">{{ s }}</span>
      }
    </div>
    @if (atajos().length && !estado.apagado()) {
      <div class="atajos">
        @for (a of atajos(); track a.texto) {
          <button
            type="button"
            [attr.aria-pressed]="estado.valor() === a.valor"
            (click)="poner(a.valor)"
          >
            {{ a.texto }}
          </button>
        }
      </div>
    }
    @if (aviso(); as f) {
      <p class="fallo" [id]="pie" role="alert">
        <mat-icon svgIcon="error" aria-hidden="true" />{{ f }}
      </p>
    } @else if (ayuda(); as a) {
      <p class="ayuda" [id]="pie">{{ a }}</p>
    }
  `,
})
export class Campo {
  readonly etiqueta = input.required<string>();
  readonly icono = input<string>();
  readonly sufijo = input<string>();
  readonly ayuda = input<string | null>();
  readonly atajos = input<Atajo[]>([]);
  /** Qué decir si falla, en vez del texto general. */
  readonly siFalla = input<string>();
  /** Fallo que no viene del formulario. */
  readonly fallo = input<string | null>(null);
  readonly requerido = input(false);

  protected readonly id = `campo-${++siguiente}`;
  protected readonly pie = `${this.id}-pie`;
  private readonly control = contentChild(NgControl);
  protected readonly estado = estadoDe(this.control);
  protected readonly hace = computed(() => this.requerido() || this.estado.requerido());
  protected readonly aviso = computed(
    () => this.fallo() ?? (this.estado.fallo() && (this.siFalla() ?? this.estado.fallo())),
  );

  constructor() {
    const caja = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      const e = caja.querySelector('input, select, textarea');
      if (!e) return;
      const poner = (nombre: string, valor: string | false | null | undefined) =>
        valor ? e.setAttribute(nombre, valor) : e.removeAttribute(nombre);
      e.id = this.id;
      poner('aria-describedby', (this.aviso() || this.ayuda()) && this.pie);
      poner('aria-invalid', !!this.aviso() && 'true');
      poner('aria-required', this.hace() && 'true');
    });
  }

  protected poner(valor: string): void {
    const c = this.control()?.control;
    c?.setValue(valor);
    c?.markAsDirty();
  }
}
