import { Component, computed, inject, input, model, signal } from '@angular/core';
import { type ControlValueAccessor, NgControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { tintaDe } from '../core/iconos';
import { Campo } from './campo';
import { estadoDe } from './formularios';

export interface Opcion {
  valor: string | number | null;
  nombre: string;
  icono?: string;
  /** Punto de color, como el de las zonas en el plano. */
  color?: string;
}

/** A partir de aquí, botones a la vista ocupan más de lo que ayudan. */
const MUCHAS = 9;
const LARGO = 26;

let siguiente = 0;

/** Elegir una entre varias: botones si caben a la vista y, si no, un desplegable. */
@Component({
  selector: 'app-opciones',
  imports: [MatIconModule, Campo],
  host: { '[class.con-fallo]': '!!aviso()' },
  template: `
    @if (desplegable()) {
      <app-campo
        [etiqueta]="etiqueta()"
        [icono]="icono()"
        [ayuda]="ayuda()"
        [fallo]="aviso()"
        [requerido]="estado.requerido()"
      >
        <select #s [disabled]="apagado()" (change)="elegirPuesto(s.value)" (blur)="tocado()">
          @if (puesto() < 0) {
            <option value="" disabled selected>Elige…</option>
          }
          @for (o of opciones(); track o.valor) {
            <option [value]="$index" [selected]="$index === puesto()">{{ o.nombre }}</option>
          }
        </select>
      </app-campo>
    } @else {
      <fieldset
        role="radiogroup"
        [attr.aria-labelledby]="id"
        [attr.aria-required]="estado.requerido() || null"
        [attr.aria-describedby]="aviso() || ayuda() ? id + '-pie' : null"
      >
        <legend class="rotulo" [id]="id">
          {{ etiqueta() }}
          @if (estado.requerido()) {
            <span class="hace-falta" aria-hidden="true">*</span>
          }
        </legend>
        <div class="opciones" [class.mosaico]="mosaico()">
          @for (o of opciones(); track o.valor) {
            <label class="opcion" [class]="tinta(o.icono)">
              <input
                type="radio"
                [name]="id"
                [checked]="valor() === o.valor"
                [disabled]="apagado()"
                (change)="elegir(o.valor)"
              />
              @if (o.icono; as i) {
                <mat-icon [svgIcon]="i" aria-hidden="true" />
              } @else if (o.color) {
                <span class="punto" [style.background]="o.color"></span>
              }
              <span>{{ o.nombre }}</span>
            </label>
          }
        </div>
        @if (aviso(); as f) {
          <p class="fallo" [id]="id + '-pie'" role="alert">
            <mat-icon svgIcon="error" aria-hidden="true" />{{ f }}
          </p>
        } @else if (ayuda(); as a) {
          <p class="ayuda" [id]="id + '-pie'">{{ a }}</p>
        }
      </fieldset>
    }
  `,
})
export class Opciones implements ControlValueAccessor {
  readonly etiqueta = input.required<string>();
  readonly opciones = input.required<Opcion[]>();
  readonly ayuda = input<string>();
  /** Dibujo del desplegable. */
  readonly icono = input<string>();
  readonly siFalla = input<string>();
  /** Para usarlo sin formulario. */
  readonly valor = model<Opcion['valor']>(null);

  protected readonly id = `opciones-${++siguiente}`;
  protected readonly tinta = tintaDe;
  protected readonly mosaico = computed(() => this.opciones().every((o) => o.icono));
  protected readonly desplegable = computed(
    () =>
      !this.mosaico() &&
      (this.opciones().length > MUCHAS || this.opciones().some((o) => o.nombre.length > LARGO)),
  );
  protected readonly puesto = computed(() =>
    this.opciones().findIndex((o) => o.valor === this.valor()),
  );

  private readonly control = inject(NgControl, { self: true, optional: true });
  protected readonly estado = estadoDe(signal(this.control));
  protected readonly aviso = computed(
    () => this.estado.fallo() && (this.siFalla() ?? this.estado.fallo()),
  );
  protected readonly apagado = signal(false);
  private cambio: (v: unknown) => void = () => undefined;
  protected tocado: () => void = () => undefined;

  constructor() {
    if (this.control) this.control.valueAccessor = this;
  }

  protected elegir(valor: Opcion['valor']): void {
    this.valor.set(valor);
    this.cambio(valor);
  }

  protected elegirPuesto(i: string): void {
    this.elegir(this.opciones()[Number(i)].valor);
  }

  writeValue(v: Opcion['valor'] | undefined): void {
    this.valor.set(v ?? null);
  }
  registerOnChange(f: (v: unknown) => void): void {
    this.cambio = f;
  }
  registerOnTouched(f: () => void): void {
    this.tocado = f;
  }
  setDisabledState(si: boolean): void {
    this.apagado.set(si);
  }
}
