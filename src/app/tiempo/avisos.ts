import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import type { AvisosConfig } from '../core/bd-local';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { AvisosMovil } from './avisos-movil';
import { Previsiones } from './previsiones';

const umbral = (min: number, max: number) =>
  new FormControl<number | null>(null, [Validators.min(min), Validators.max(max)]);

@Component({
  selector: 'app-avisos',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  template: `
    <div class="titulo">
      <a mat-icon-button routerLink="/tiempo" aria-label="Volver">
        <mat-icon svgIcon="volver" />
      </a>
      <h1>Avisos</h1>
    </div>

    <section>
      <h2>En este móvil</h2>
      @if (!movil.disponible) {
        <p>Este navegador no admite avisos. Instala la app en el móvil para recibirlos.</p>
      } @else if (movil.activo()) {
        <p>Activados. Llegan sobre las 8 de la mañana y las 8 de la tarde.</p>
        <div class="acciones">
          <button mat-stroked-button type="button" [disabled]="ocupado()" (click)="probar()">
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
        <button mat-flat-button type="button" [disabled]="ocupado()" (click)="activar()">
          Activar avisos
        </button>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </section>

    <h2>Cuándo avisar</h2>
    <p>Vale para todos los de la parcela. Deja un campo vacío para que no avise de eso.</p>
    <form [formGroup]="formulario" (ngSubmit)="guardar()">
      <mat-form-field appearance="outline">
        <mat-label>Helada: mínima de… o menos (°C)</mat-label>
        <input matInput type="number" step="any" formControlName="helada_c" />
        <mat-error>Entre −30 y 15.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Lluvia: desde… (mm al día)</mat-label>
        <input matInput type="number" step="any" formControlName="lluvia_mm" />
        <mat-error>Entre 0,1 y 500.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Viento: rachas desde… (km/h)</mat-label>
        <input matInput type="number" step="any" formControlName="viento_kmh" />
        <mat-error>Entre 1 y 250.</mat-error>
      </mat-form-field>
      <mat-slide-toggle formControlName="tareas">Tareas de hoy y atrasadas</mat-slide-toggle>
      @if (parcela.puedeEditar()) {
        <button mat-flat-button type="submit" [disabled]="guardando()">Guardar</button>
      }
    </form>
  `,
  styles: `
    .titulo {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 16px -12px;
    }
    .titulo h1 {
      margin: 0;
    }
    section {
      margin-bottom: 24px;
      padding: 20px 16px;
      border-radius: 12px;
      background: var(--color-superficie);
    }
    h2 {
      margin: 0 0 8px;
      font: var(--mat-sys-title-large);
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    mat-slide-toggle {
      margin: 4px 0 12px;
    }
  `,
})
export class Avisos {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly avisos = inject(MatSnackBar);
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

  protected activar = () => this.hacer(() => this.movil.activar());
  protected desactivar = () => this.hacer(() => this.movil.desactivar().then(() => null));
  protected probar = () =>
    this.hacer(async () => {
      const error = await this.movil.probar();
      if (!error)
        this.avisos.open('Pedido. Debería llegar en unos segundos.', undefined, { duration: 5000 });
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
    if (this.formulario.invalid || !bd || !parcela_id || this.guardando()) return;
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
    } catch {
      this.guardando.set(false);
      this.avisos.open('No se ha guardado. Revisa si queda espacio en el móvil.', 'Cerrar');
    }
  }
}
