import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { Recinto } from '../core/bd-local';
import { buscarParcela, limpiarReferencia } from '../core/catastro';
import { enVivo } from '../core/en-vivo';
import { textoSuperficie } from '../core/geometria';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { Sello } from '../ui/sello';

@Component({
  selector: 'app-contorno',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campo,
    Ocupado,
    Sello,
  ],
  template: `
    <app-cabecera titulo="Contorno" volver="/plano" />

    <section class="tarjeta entra">
      <h2>Parcelas del Catastro</h2>
      @if (catastrales().length) {
        <ul>
          @for (r of catastrales(); track r.id) {
            <li>
              <app-sello icono="documento" />
              <span class="textos">
                <strong>{{ r.referencia }}</strong>
                <span class="apagado">{{ textoSuperficie(r.superficie_m2) }}</span>
              </span>
              @if (parcela.puedeEditar()) {
                <button
                  mat-icon-button
                  type="button"
                  (click)="quitar(r)"
                  [attr.aria-label]="'Quitar ' + r.referencia"
                >
                  <mat-icon svgIcon="borrar" />
                </button>
              }
            </li>
          }
        </ul>
      } @else {
        <p>Añade cada parcela con su referencia y su contorno saldrá solo en el plano.</p>
      }
      @if (parcela.puedeEditar()) {
        <form [formGroup]="formulario" (ngSubmit)="buscar()">
          <app-campo
            etiqueta="Referencia catastral"
            icono="documento"
            ayuda="14 o 20 letras y números. Está en el recibo del IBI."
            [fallo]="error()"
          >
            <input
              formControlName="referencia"
              autocapitalize="characters"
              autocomplete="off"
              spellcheck="false"
            />
          </app-campo>
          <button mat-flat-button type="submit" [appOcupado]="buscando()">Añadir parcela</button>
        </form>
      }
    </section>

    <section class="tarjeta entra" style="--i: 1">
      <h2>Perímetro real</h2>
      <p>
        @if (perimetro(); as p) {
          {{ textoSuperficie(p.superficie_m2) }}.
        } @else {
          Todavía no está dibujado.
        }
        Úsalo si la valla no coincide con el Catastro.
      </p>
      @if (parcela.puedeEditar()) {
        <a mat-stroked-button routerLink="/plano" [queryParams]="{ editar: 'perimetro' }">
          {{ perimetro() ? 'Ajustar perímetro' : 'Dibujar perímetro' }}
        </a>
      }
    </section>
  `,
  styles: `
    form {
      margin-top: 18px;
    }
    ul {
      margin: 0 0 18px;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 64px;
    }
    .textos {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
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
