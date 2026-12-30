import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { RouterLink } from '@angular/router';
import type { Recinto } from '../core/bd-local';
import { buscarParcela, limpiarReferencia } from '../core/catastro';
import { enVivo } from '../core/en-vivo';
import { textoSuperficie } from '../core/geometria';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';

@Component({
  selector: 'app-contorno',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatListModule,
    Ocupado,
  ],
  template: `
    <div class="titulo">
      <a mat-icon-button routerLink="/plano" aria-label="Volver">
        <mat-icon svgIcon="volver" />
      </a>
      <h1>Contorno</h1>
    </div>

    <h2>Perímetro real</h2>
    <p>
      @if (perimetro(); as p) {
        {{ textoSuperficie(p.superficie_m2) }}
      } @else {
        Todavía no está dibujado.
      }
    </p>
    @if (parcela.puedeEditar()) {
      <a mat-stroked-button routerLink="/plano" [queryParams]="{ editar: 'perimetro' }">
        {{ perimetro() ? 'Ajustar perímetro' : 'Dibujar perímetro' }}
      </a>
    }

    <h2>Parcelas del Catastro</h2>
    @if (catastrales().length) {
      <mat-list>
        @for (r of catastrales(); track r.id) {
          <mat-list-item>
            <span matListItemTitle>{{ r.referencia }}</span>
            <span matListItemLine>{{ textoSuperficie(r.superficie_m2) }}</span>
            @if (parcela.puedeEditar()) {
              <button
                mat-icon-button
                matListItemMeta
                type="button"
                (click)="quitar(r)"
                [attr.aria-label]="'Quitar ' + r.referencia"
              >
                <mat-icon svgIcon="borrar" />
              </button>
            }
          </mat-list-item>
        }
      </mat-list>
    } @else {
      <p>Ninguna todavía.</p>
    }
    @if (parcela.puedeEditar()) {
      <form [formGroup]="formulario" (ngSubmit)="buscar()">
        <mat-form-field appearance="outline">
          <mat-label>Referencia catastral</mat-label>
          <input matInput formControlName="referencia" autocapitalize="characters" />
          <mat-hint>14 o 20 caracteres</mat-hint>
        </mat-form-field>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button mat-flat-button type="submit" [appOcupado]="buscando()">Añadir parcela</button>
      </form>
    }
  `,
  styles: `
    form {
      margin-top: 12px;
    }
  `,
})
export class Contorno {
  private readonly sesion = inject(Sesion);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly textoSuperficie = textoSuperficie;
  private readonly recintos = enVivo(
    (bd) => bd.recintos.filter((r) => !r.borrado_en).toArray(),
    [],
  );
  protected readonly perimetro = computed(() => this.recintos().find((r) => !r.referencia));
  protected readonly catastrales = computed(() => this.recintos().filter((r) => r.referencia));
  protected readonly buscando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formulario = new FormGroup({
    referencia: new FormControl('', { nonNullable: true }),
  });

  protected async buscar(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    if (!bd || !parcela_id || this.buscando()) return;
    this.error.set(null);
    const referencia = limpiarReferencia(this.formulario.getRawValue().referencia);
    if (!referencia) return this.error.set('La referencia debe tener 14 o 20 letras y números.');
    if (this.catastrales().some((r) => r.referencia === referencia))
      return this.error.set('Esa parcela ya está añadida.');
    this.buscando.set(true);
    try {
      const encontrada = await buscarParcela(referencia);
      if (!encontrada) return this.error.set('El Catastro no encuentra esa referencia.');
      await bd.guardar([
        {
          tabla: 'recintos',
          fila: {
            id: crypto.randomUUID(),
            parcela_id,
            creado_en: new Date().toISOString(),
            borrado_en: null,
            ...encontrada,
          },
        },
      ]);
      this.formulario.reset();
      this.ui.exito('Parcela añadida');
    } catch {
      this.error.set('No se ha podido consultar el Catastro. Hace falta conexión.');
    } finally {
      this.buscando.set(false);
    }
  }

  protected async quitar(r: Recinto): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd) return;
    const si = await this.ui.confirmar({
      titulo: '¿Quitar esta parcela?',
      texto: 'Se quita del plano. Podrás volver a añadirla con su referencia.',
      aceptar: 'Quitar',
      peligro: true,
    });
    if (!si) return;
    await bd.guardar([{ tabla: 'recintos', fila: { ...r, borrado_en: new Date().toISOString() } }]);
    this.ui.exito('Parcela quitada', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'recintos', fila: r }]),
    });
  }
}
