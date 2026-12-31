import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router } from '@angular/router';
import type { AvisosConfig } from '../core/bd-local';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { todoBien } from '../ui/formularios';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import type { ConCambios } from '../ui/transiciones';
import { AvisosMovil } from './avisos-movil';
import { Previsiones } from './previsiones';

const umbral = (min: number, max: number) =>
  new FormControl<number | null>(null, [Validators.min(min), Validators.max(max)]);

@Component({
  selector: 'app-avisos',
  imports: [ReactiveFormsModule, MatButtonModule, MatSlideToggleModule, Cabecera, Campo, Ocupado],
  template: `
    <app-cabecera titulo="Avisos" volver="/tiempo" />

    <section class="tarjeta entra">
      <h2>En este móvil</h2>
      @if (!movil.disponible) {
        <p>Este navegador no admite avisos. Instala la app en el móvil para recibirlos.</p>
      } @else if (movil.activo()) {
        <p>Activados. Llegan sobre las 8 de la mañana y las 8 de la tarde.</p>
        <div class="acciones">
          <button mat-stroked-button type="button" [appOcupado]="ocupado()" (click)="probar()">
            Enviar aviso de prueba
          </button>
          <button mat-button type="button" [disabled]="ocupado()" (click)="desactivar()">
            Desactivar
          </button>
        </div>
      } @else if (movil.bloqueado()) {
        <p>El móvil tiene bloqueados los avisos de esta app. Actívalos en sus ajustes.</p>
      } @else {
        <p>Desactivados.</p>
        <button mat-flat-button type="button" [appOcupado]="ocupado()" (click)="activar()">
          Activar avisos
        </button>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </section>

    <form [formGroup]="formulario" (ngSubmit)="guardar()">
      <section class="bloque entra" style="--i: 1">
        <h2>Cuándo avisar</h2>
        <p class="ayuda">
          Vale para todos los de la parcela. Deja un campo vacío para que no avise de eso.
        </p>
        <app-campo
          etiqueta="Helada"
          icono="helada"
          sufijo="°C"
          ayuda="Avisa si la mínima es esa o menos."
          siFalla="Entre −30 y 15."
        >
          <input type="number" step="any" formControlName="helada_c" />
        </app-campo>
        <app-campo
          etiqueta="Lluvia"
          icono="lluvia"
          sufijo="mm al día"
          ayuda="Avisa si se espera esa cantidad o más."
          siFalla="Entre 0,1 y 500."
        >
          <input type="number" inputmode="decimal" step="any" formControlName="lluvia_mm" />
        </app-campo>
        <app-campo
          etiqueta="Viento"
          icono="viento"
          sufijo="km/h"
          ayuda="Avisa si habrá rachas así de fuertes."
          siFalla="Entre 1 y 250."
        >
          <input type="number" inputmode="numeric" step="any" formControlName="viento_kmh" />
        </app-campo>
        <mat-slide-toggle formControlName="tareas">Tareas de hoy y atrasadas</mat-slide-toggle>
      </section>
      @if (parcela.puedeEditar()) {
        <div class="guardar">
          <button mat-flat-button type="submit" [appOcupado]="guardando()">Guardar</button>
        </div>
      }
    </form>
  `,
})
export class Avisos implements ConCambios {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  private readonly previsiones = inject(Previsiones);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly movil = inject(AvisosMovil);
  protected readonly ocupado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly formulario = new FormGroup({
    helada_c: umbral(-30, 15),
    lluvia_mm: umbral(0.1, 500),
    viento_kmh: umbral(1, 250),
    tareas: new FormControl(true, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const u = this.previsiones.umbrales();
      // Lo que se está escribiendo no se pisa si llega una sincronización.
      untracked(() => !this.formulario.dirty && this.formulario.patchValue(u));
    });
    effect(() => {
      if (this.parcela.puedeEditar()) this.formulario.enable();
      else this.formulario.disable();
    });
  }

  cambiosSinGuardar(): boolean {
    return !this.guardando() && this.formulario.dirty;
  }

  protected activar = () =>
    this.hacer(async () => {
      const error = await this.movil.activar();
      if (!error) this.ui.exito('Avisos activados en este móvil');
      return error;
    });
  protected desactivar = async () => {
    const si = await this.ui.confirmar({
      titulo: '¿Desactivar los avisos?',
      texto: 'Este móvil dejará de recibir heladas, lluvia, viento y tareas.',
      aceptar: 'Desactivar',
    });
    if (si) await this.hacer(() => this.movil.desactivar().then(() => null));
  };
  protected probar = () =>
    this.hacer(async () => {
      const error = await this.movil.probar();
      if (!error) this.ui.info('Pedido. Debería llegar en unos segundos.');
      return error;
    });

  private async hacer(accion: () => Promise<string | null>): Promise<void> {
    this.ocupado.set(true);
    this.error.set(await accion().catch(() => 'No se ha podido completar. Inténtalo de nuevo.'));
    this.ocupado.set(false);
  }

  protected async guardar(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    if (!bd || !parcela_id || this.guardando() || !todoBien(this.formulario, this.ui)) return;
    this.guardando.set(true);
    const v = this.formulario.getRawValue();
    const decimal = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);
    const fila: AvisosConfig = {
      ...(this.previsiones.config() ?? {
        id: parcela_id,
        parcela_id,
        creado_en: new Date().toISOString(),
        borrado_en: null,
      }),
      helada_c: decimal(v.helada_c),
      lluvia_mm: decimal(v.lluvia_mm),
      viento_kmh: v.viento_kmh == null ? null : Math.round(v.viento_kmh),
      tareas: v.tareas,
    };
    try {
      await bd.guardar([{ tabla: 'avisos_config', fila }]);
      await this.router.navigateByUrl('/tiempo');
      this.ui.exito('Avisos guardados');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }
}
