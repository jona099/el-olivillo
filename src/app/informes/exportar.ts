import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { rangoCampana } from '../calculos/campana';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { descargar, excel, pdf } from './archivos';
import { CONJUNTOS, type Conjunto, hojas } from './hojas';

@Component({
  selector: 'app-exportar',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    MatSlideToggleModule,
    Cabecera,
    Campanas,
    Ocupado,
  ],
  template: `
    <app-cabecera titulo="Exportar" />
    <section class="tarjeta entra">
      <mat-form-field appearance="outline">
        <mat-label>Qué</mat-label>
        <mat-select [value]="elegido()" (valueChange)="elegido.set($event)">
          @for (c of conjuntos; track c[0]) {
            <mat-option [value]="c[0]">{{ c[1] }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (elegido() !== 'inventario') {
        @if (zonas().length) {
          <mat-form-field appearance="outline">
            <mat-label>Zona</mat-label>
            <mat-select canSelectNullableOptions [value]="zona()" (valueChange)="zona.set($event)">
              <mat-option [value]="null">Todas</mat-option>
              @for (z of zonas(); track z.id) {
                <mat-option [value]="z.id">{{ z.nombre }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
        <mat-slide-toggle [checked]="todo()" (change)="todo.set($event.checked)">
          Todas las campañas
        </mat-slide-toggle>
        @if (!todo()) {
          <app-campanas [(ano)]="campana" />
        }
      }
      @if (elegido() === 'cuaderno') {
        <p class="apagado">
          Salen los tratamientos confirmados. En el PDF hay sitio para escribir el titular, su NIF y
          el número de explotación.
        </p>
      }
      <div class="acciones">
        <button
          mat-flat-button
          type="button"
          [disabled]="!!haciendo()"
          [appOcupado]="haciendo() === 'xlsx'"
          (click)="sacar('xlsx')"
        >
          Excel
        </button>
        <button
          mat-stroked-button
          type="button"
          [disabled]="!!haciendo()"
          [appOcupado]="haciendo() === 'pdf'"
          (click)="sacar('pdf')"
        >
          PDF
        </button>
      </div>
    </section>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }
    mat-slide-toggle {
      display: block;
      margin-bottom: 16px;
    }
    .acciones {
      margin: 16px 0 0;
    }
    .acciones button {
      flex: 1;
      height: 52px;
    }
  `,
})
export class Exportar {
  readonly que = input<Conjunto>();
  readonly ano = input<string>();
  private readonly sesion = inject(Sesion);
  private readonly ui = inject(Interfaz);
  private readonly parcela = inject(ParcelaActiva);
  private readonly ajustes = inject(AjustesFinca);

  protected readonly conjuntos = Object.entries(CONJUNTOS) as [Conjunto, string][];
  protected readonly elegido = linkedSignal<Conjunto>(() => {
    const q = this.que();
    return q && q in CONJUNTOS ? q : 'labores';
  });
  protected readonly campana = linkedSignal(
    () => Number(this.ano()) || this.ajustes.campanaActual(),
  );
  protected readonly todo = signal(false);
  protected readonly zona = signal<string | null>(null);
  protected readonly haciendo = signal<'xlsx' | 'pdf' | null>(null);
  private readonly todasLasZonas = enVivo((bd) => bd.zonas.toArray(), []);
  protected readonly zonas = computed(() =>
    this.todasLasZonas()
      .filter((z) => !z.borrado_en)
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );

  protected async sacar(formato: 'xlsx' | 'pdf'): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd) return;
    this.haciendo.set(formato);
    try {
      const que = this.elegido();
      const conFechas = que !== 'inventario';
      const rango =
        this.todo() || !conFechas
          ? { desde: '0000', hasta: '9999' }
          : rangoCampana(this.campana(), this.ajustes.valor().campana_mes);
      const zona = conFechas ? this.zona() : null;
      const lista = await hojas(bd, que, { ...rango, zona });
      if (!lista.some((h) => h.filas.length)) {
        this.ui.info('No hay nada que exportar con esos filtros.');
        return;
      }
      const periodo = !conFechas
        ? `A ${fechaCorta(hoy())}`
        : this.todo()
          ? 'Todas las campañas'
          : `Campaña ${this.ajustes.nombreCampana(this.campana())}, del ${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}`;
      const nombreZona = this.zonas().find((z) => z.id === zona)?.nombre;
      const archivo =
        formato === 'xlsx'
          ? await excel(lista)
          : await pdf(lista, {
              titulo: CONJUNTOS[que],
              lineas: [
                `${this.parcela.parcela()?.nombre ?? ''}. ${periodo}${nombreZona ? `. Zona: ${nombreZona}` : ''}`,
                ...(que === 'cuaderno'
                  ? [
                      '',
                      'Titular: ________________________________________    NIF: __________________    Nº de explotación: __________________',
                    ]
                  : []),
              ],
            });
      const cuando =
        conFechas && !this.todo()
          ? this.ajustes.nombreCampana(this.campana()).replace('/', '-')
          : hoy();
      descargar(archivo, `${CONJUNTOS[que]} ${cuando}.${formato}`);
      this.ui.exito('Archivo descargado');
    } catch {
      this.ui.error('No se ha podido crear el archivo.');
    } finally {
      this.haciendo.set(null);
    }
  }
}
