import { Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { map, startWith, switchMap } from 'rxjs';
import { MESES } from '../calculos/poda';
import type { Tramo } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { Campo as CampoVisual } from '../ui/campo';
import { atajosPasado } from '../ui/formularios';
import { type Opcion, Opciones } from '../ui/opciones';
import { opcionesZona } from '../zonas/tipos';

export type Valor = string | number | boolean | null | number[] | Tramo[];
export type Valores = Record<string, Valor>;

export interface Campo {
  clave: string;
  etiqueta: string;
  tipo:
    | 'texto'
    | 'nota'
    | 'numero'
    | 'entero'
    | 'fecha'
    | 'hora'
    | 'opciones'
    | 'zona'
    | 'mes'
    | 'si'
    | 'dias'
    | 'tramos';
  obligatorio?: boolean;
  min?: number;
  max?: number;
  sufijo?: string;
  ayuda?: string;
  /** Se ve dentro del campo mientras está vacío. */
  ejemplo?: string;
  icono?: string;
  /** Comparte línea con el siguiente. */
  medio?: boolean;
  /** Empieza un bloque nuevo, con este título si no va vacío. */
  bloque?: string;
  /** Botones de hoy y ayer. */
  atajos?: boolean;
  opciones?: Opcion[];
  inicial?: Valor;
  /** No se puede cambiar una vez guardado. */
  fijo?: boolean;
  /** Solo se enseña y se guarda si se cumple. */
  si?: (v: Valores) => boolean;
}

const vacio = (c: Campo): Valor =>
  ['texto', 'nota'].includes(c.tipo)
    ? ''
    : c.tipo === 'si'
      ? false
      : ['dias', 'tramos'].includes(c.tipo)
        ? []
        : null;

const conAlgo = (c: AbstractControl): ValidationErrors | null =>
  (c.value as unknown[]).length ? null : { required: true };
const tramosBien = (c: AbstractControl): ValidationErrors | null =>
  (c.value as Tramo[]).every((t) => t.desde && t.hasta && t.desde !== t.hasta)
    ? null
    : { tramos: true };
const sinBlancos = (c: AbstractControl): ValidationErrors | null =>
  typeof c.value === 'string' && !c.value.trim() ? { required: true } : null;

const LARGO: Partial<Record<Campo['tipo'], number>> = { texto: 200, nota: 5000 };

export function crearGrupo(campos: Campo[]): FormGroup<Record<string, FormControl<Valor>>> {
  return new FormGroup(
    Object.fromEntries(
      campos.map((c) => {
        const v = [];
        if (c.obligatorio) v.push(Validators.required, sinBlancos);
        if (c.tipo === 'numero' || c.tipo === 'entero')
          v.push(Validators.min(c.min ?? 0), Validators.max(c.max ?? 9_999_999));
        if (c.tipo === 'entero') v.push(Validators.pattern(/^-?\d+$/));
        if (c.tipo === 'dias' || c.tipo === 'tramos') v.push(conAlgo);
        if (c.tipo === 'tramos') v.push(tramosBien);
        const largo = c.max ?? LARGO[c.tipo];
        if (largo && LARGO[c.tipo]) v.push(Validators.maxLength(largo));
        return [
          c.clave,
          new FormControl<Valor>(c.inicial ?? vacio(c), { nonNullable: true, validators: v }),
        ];
      }),
    ),
  );
}

/** Lo escrito, limpio y sin lo que no viene al caso. */
export function leerGrupo(campos: Campo[], grupo: FormGroup): Valores {
  const v = grupo.getRawValue() as Valores;
  return Object.fromEntries(
    campos.map((c) => {
      const valor = v[c.clave];
      if (c.si && !c.si(v)) return [c.clave, vacio(c)];
      if (typeof valor === 'string')
        return [c.clave, valor.trim() || (['texto', 'nota'].includes(c.tipo) ? '' : null)];
      return [c.clave, valor];
    }),
  );
}

export const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const NOMBRES_DIA = [
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
  'domingo',
];

const ICONOS: Partial<Record<Campo['tipo'], string>> = {
  fecha: 'calendario',
  hora: 'reloj',
  nota: 'nota',
};

/** Pinta los campos de una ficha, por bloques. */
@Component({
  selector: 'app-campos',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    CampoVisual,
    Opciones,
  ],
  templateUrl: './campos.html',
  styleUrl: './campos.scss',
})
export class Campos {
  readonly campos = input.required<Campo[]>();
  readonly grupo = input.required<FormGroup<Record<string, FormControl<Valor>>>>();

  protected readonly meses: Opcion[] = MESES.map((nombre, i) => ({ valor: i + 1, nombre }));
  protected readonly iconos = ICONOS;
  protected readonly atajos = atajosPasado();
  protected readonly dias = DIAS;
  protected readonly nombresDia = NOMBRES_DIA;

  private readonly valores = toSignal(
    toObservable(this.grupo).pipe(
      switchMap((g) =>
        g.valueChanges.pipe(
          startWith(null),
          map(() => g.getRawValue() as Valores),
        ),
      ),
    ),
    { initialValue: {} as Valores },
  );
  protected readonly bloques = computed(() => {
    const bloques: { clave: string; titulo?: string; campos: Campo[] }[] = [];
    for (const c of this.campos()) {
      if (c.bloque !== undefined || !bloques.length)
        bloques.push({ clave: c.clave, titulo: c.bloque, campos: [] });
      if (!c.si || c.si(this.valores())) bloques.at(-1)!.campos.push(c);
    }
    return bloques.filter((b) => b.campos.length);
  });
  private readonly todas = enVivo((bd) => bd.zonas.toArray(), []);
  /** Una borrada solo aparece si ya estaba elegida. */
  protected readonly zonas = computed(() =>
    opcionesZona(
      this.todas()
        .filter((z) => !z.borrado_en || z.id === this.valores()['zona_id'])
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    ),
  );

  /** Los campos que no son un control de verdad enseñan su fallo aquí. */
  protected falla(clave: string): boolean {
    this.valores();
    const c = this.grupo().controls[clave];
    return c.touched && c.invalid;
  }

  protected diasDe(clave: string): number[] {
    return (this.valores()[clave] ?? []) as number[];
  }

  protected tramosDe(clave: string): Tramo[] {
    return (this.valores()[clave] ?? []) as Tramo[];
  }

  private poner(clave: string, valor: Valor): void {
    const c = this.grupo().controls[clave];
    c.setValue(valor);
    c.markAsDirty();
  }

  protected cambiarDia(clave: string, dia: number): void {
    const dias = this.diasDe(clave);
    this.poner(
      clave,
      dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort((a, b) => a - b),
    );
  }

  protected cambiarTramo(clave: string, i: number, cambio: Partial<Tramo>): void {
    this.poner(
      clave,
      this.tramosDe(clave).map((t, k) => (k === i ? { ...t, ...cambio } : t)),
    );
  }

  protected anadirTramo(clave: string): void {
    this.poner(clave, [...this.tramosDe(clave), { desde: '', hasta: '' }]);
  }

  protected quitarTramo(clave: string, i: number): void {
    this.poner(
      clave,
      this.tramosDe(clave).filter((_, k) => k !== i),
    );
  }
}
