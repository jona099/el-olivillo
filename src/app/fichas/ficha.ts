import {
  Component,
  type OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import type { Fila } from '../core/bd-local';
import { hoy } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Esqueleto } from '../ui/esqueleto';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import type { ConCambios } from '../ui/transiciones';
import { Vacio } from '../ui/vacio';
import { type Campo, Campos, type Valores, crearGrupo, leerGrupo } from './campos';
import { FICHAS } from './fichas';

/** Crear, ver y cambiar cualquiera de los registros descritos en fichas.ts. */
@Component({
  selector: 'app-ficha',
  imports: [ReactiveFormsModule, MatButtonModule, MatIconModule, Campos, Esqueleto, Ocupado, Vacio],
  template: `
    <div class="titulo">
      <button mat-icon-button type="button" (click)="volver()" aria-label="Volver">
        <mat-icon svgIcon="volver" />
      </button>
      <h1>{{ id() ? ficha().titulo : ficha().nueva }}</h1>
      @if (fila() && ficha().borrar && parcela.puedeEditar()) {
        <button mat-icon-button type="button" (click)="borrar()" aria-label="Borrar">
          <mat-icon svgIcon="borrar" />
        </button>
      }
    </div>
    @if (noExiste()) {
      <app-vacio class="entra" icono="info" titulo="Esto ya no existe." />
    } @else if (cargando()) {
      <app-esqueleto [filas]="5" />
    } @else if (grupo(); as g) {
      <form [formGroup]="g" (ngSubmit)="guardar()">
        <app-campos [campos]="campos()" [grupo]="g" />
        @if (parcela.puedeEditar()) {
          <button mat-flat-button type="submit" [appOcupado]="guardando()">Guardar</button>
        }
        @if (fila(); as f) {
          <p class="apagado">Apuntado por {{ parcela.nombreDe(f.creado_por) }}</p>
        }
      </form>
    }
  `,
  styles: `
    .apagado {
      margin: 4px 0 0;
      text-align: center;
    }
  `,
})
export class PantallaFicha implements OnInit, ConCambios {
  readonly tipo = input.required<string>();
  readonly id = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);

  protected readonly ficha = computed(() => FICHAS[this.tipo()]);
  protected readonly fila = signal<Fila | null>(null);
  protected readonly noExiste = signal(false);
  protected readonly grupo = signal<ReturnType<typeof crearGrupo> | null>(null);
  protected readonly campos = signal<Campo[]>([]);
  protected readonly cargando = computed(() => !this.grupo() && !this.noExiste());
  protected readonly guardando = signal(false);
  private ocultos: Valores = {};

  constructor() {
    effect(() => {
      const g = this.grupo();
      const puede = this.parcela.puedeEditar();
      untracked(() => {
        if (!g) return;
        if (!puede) return g.disable();
        g.enable();
        if (this.fila())
          this.campos()
            .filter((c) => c.fijo)
            .forEach((c) => g.controls[c.clave].disable());
      });
    });
  }

  async ngOnInit(): Promise<void> {
    const ficha = this.ficha();
    const bd = this.sesion.bd();
    if (!ficha) return void this.router.navigateByUrl('/mas');
    if (!bd) return;
    // Los ajustes no llevan identificador en la dirección: hay unos por parcela.
    const parcela = ficha.borrar ? undefined : (await bd.parcelas.orderBy('id').first())?.id;
    const id = this.id() ?? parcela;
    const previa = id ? ((await bd.table(ficha.tabla).get(id)) as Fila | undefined) : undefined;
    const hay = previa && !previa.borrado_en;
    if (this.id() && !hay) return this.noExiste.set(true);
    const g = crearGrupo(ficha.campos);
    let valores: Valores;
    if (hay) {
      this.fila.set(previa);
      valores = previa as unknown as Valores;
      if (ficha.abrir) valores = ficha.abrir(valores);
    } else {
      valores = Object.fromEntries(
        ficha.campos
          .filter((c) => c.tipo === 'fecha' && c.obligatorio)
          .map((c) => [c.clave, hoy()]),
      );
      const params = this.ruta.snapshot.queryParamMap;
      for (const c of ficha.campos) {
        const p = params.get(c.clave);
        if (p !== null) valores[c.clave] = c.tipo === 'numero' ? Number(p) : p;
      }
      for (const o of ficha.ocultos ?? []) valores[o] = params.get(o);
    }
    for (const o of ficha.ocultos ?? []) this.ocultos[o] = valores[o] ?? null;
    g.patchValue(
      Object.fromEntries(
        ficha.campos
          .filter((c) => valores[c.clave] !== undefined)
          .map((c) => [c.clave, valores[c.clave]]),
      ),
    );
    // Lo que solo se pregunta al crear no está en la fila guardada.
    this.campos.set(
      hay
        ? ficha.campos.filter((c) => valores[c.clave] !== undefined || c.clave !== 'cantidad')
        : ficha.campos,
    );
    this.grupo.set(g);
  }

  cambiosSinGuardar(): boolean {
    return !this.guardando() && !!this.grupo()?.dirty;
  }

  protected volver(): void {
    void this.router.navigateByUrl(this.ficha().volver(this.ocultos));
  }

  protected async guardar(): Promise<void> {
    const ficha = this.ficha();
    const bd = this.sesion.bd();
    const g = this.grupo() as FormGroup | null;
    const previa = this.fila();
    const parcela_id = previa?.parcela_id ?? this.parcela.parcela()?.id;
    if (!g || !bd || !parcela_id || this.guardando()) return;
    g.markAllAsTouched();
    if (g.invalid) return this.ui.error('Falta algún dato. Está marcado en el formulario.');
    const v = { ...leerGrupo(this.campos(), g), ...this.ocultos };
    if (ficha.tabla === 'mantenimientos' && !v['cada_meses'] && !v['cada_horas'])
      return this.ui.error('Pon cada cuántos meses o cada cuántas horas toca.');
    this.guardando.set(true);
    try {
      const duda = await ficha.duda?.(bd, v, previa?.id);
      if (
        duda &&
        !(await this.ui.confirmar({
          titulo: '¿Está bien?',
          texto: duda,
          aceptar: 'Sí, guardar',
          cancelar: 'Corregir',
        }))
      )
        return this.guardando.set(false);
      const id = previa?.id ?? (await ficha.id?.(v, parcela_id)) ?? crypto.randomUUID();
      const fila = {
        ...(previa ?? { id, parcela_id, creado_en: new Date().toISOString(), borrado_en: null }),
        ...(ficha.guardar ? ficha.guardar(v) : v),
      } as unknown as Fila;
      await bd.guardar([
        { tabla: ficha.tabla, fila },
        ...(previa ? [] : (ficha.ademas?.(v, fila) ?? [])),
      ]);
      this.volver();
      this.ui.exito('Guardado');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const fila = this.fila();
    const { tabla, borrar } = this.ficha();
    if (!bd || !fila || !borrar) return;
    const si = await this.ui.confirmar({
      titulo: borrar,
      texto: 'Se borrará también en los demás móviles.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.guardando.set(true);
    await bd.guardar([{ tabla, fila: { ...fila, borrado_en: new Date().toISOString() } }]);
    // La ficha del artículo o la máquina también ha dejado de existir.
    this.volver();
    this.ui.exito('Borrado', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla, fila }]),
    });
  }
}
