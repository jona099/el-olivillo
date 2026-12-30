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
      } @empty {
        <p>Ninguna todavía.</p>
      }
    </mat-list>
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
        <button mat-flat-button type="submit" [disabled]="buscando()">
          {{ buscando() ? 'Buscando…' : 'Añadir parcela' }}
        </button>
      </form>
    }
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
    form {
      margin-top: 16px;
    }
    h2 {
      font: var(--mat-sys-title-large);
      margin: 32px 0 8px;
    }
  `,
})
export class Contorno {
  private readonly sesion = inject(Sesion);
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
    } catch {
      this.error.set('No se ha podido consultar el Catastro. Hace falta conexión.');
    } finally {
      this.buscando.set(false);
    }
  }

  protected async quitar(r: Recinto): Promise<void> {
    await this.sesion
      .bd()
      ?.guardar([{ tabla: 'recintos', fila: { ...r, borrado_en: new Date().toISOString() } }]);
  }
}
