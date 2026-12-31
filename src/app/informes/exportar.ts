import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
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
import { type Opcion, Opciones } from '../ui/opciones';
import { opcionesZona } from '../zonas/tipos';
import { descargar, excel, pdf } from './archivos';
import { CONJUNTOS, type Conjunto, hojas } from './hojas';

const ICONOS: Record<Conjunto, string> = {
  labores: 'labores',
  cuentas: 'cuentas',
  cosecha: 'cosecha',
  agua: 'riego',
  inventario: 'inventario',
  cuaderno: 'cuaderno',
};

@Component({
  selector: 'app-exportar',
  imports: [MatButtonModule, MatSlideToggleModule, Cabecera, Campanas, Ocupado, Opciones],
  template: `
    <app-cabecera titulo="Exportar" />
    <section class="bloque entra">
      <app-opciones etiqueta="Qué quieres sacar" [opciones]="conjuntos" [(valor)]="elegido" />
      @if (elegido() !== 'inventario') {
        @if (zonas().length) {
          <app-opciones
            etiqueta="Zona"
            icono="sitio"
            [opciones]="opcionesDeZona()"
            [(valor)]="zona"
          />
        }
        <div>
          <mat-slide-toggle [checked]="todo()" (change)="todo.set($event.checked)">
            Todas las campañas
          </mat-slide-toggle>
          @if (!todo()) {
            <app-campanas class="cual" [(ano)]="campana" />
          }
        </div>
      }
      @if (elegido() === 'cuaderno') {
        <p class="ayuda">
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
      <p class="ayuda">Excel para seguir trabajando con los datos; PDF para imprimir o enviar.</p>
    </section>
  `,
  styles: `
    .cual {
      margin: 14px 0 0;
    }
    .acciones button {
      flex: 1;
      height: 54px;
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

  protected readonly conjuntos: Opcion[] = Object.entries(CONJUNTOS).map(([valor, nombre]) => ({
    valor,
    nombre,
    icono: ICONOS[valor as Conjunto],
  }));
  protected readonly elegido = linkedSignal<Opcion['valor']>(() => {
    const q = this.que();
    return q && q in CONJUNTOS ? q : 'labores';
  });
  protected readonly campana = linkedSignal(
    () => Number(this.ano()) || this.ajustes.campanaActual(),
  );
  protected readonly todo = signal(false);
  protected readonly zona = signal<Opcion['valor']>(null);
  protected readonly haciendo = signal<'xlsx' | 'pdf' | null>(null);
  private readonly todasLasZonas = enVivo((bd) => bd.zonas.toArray(), []);
  protected readonly zonas = computed(() =>
    this.todasLasZonas()
      .filter((z) => !z.borrado_en)
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );

  protected readonly opcionesDeZona = computed(() => opcionesZona(this.zonas(), 'Todas'));

  protected async sacar(formato: 'xlsx' | 'pdf'): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd) return;
    this.haciendo.set(formato);
    try {
      const que = this.elegido() as Conjunto;
      const conFechas = que !== 'inventario';
      const rango =
        this.todo() || !conFechas
          ? { desde: '0000', hasta: '9999' }
          : rangoCampana(this.campana(), this.ajustes.valor().campana_mes);
      const zona = conFechas ? (this.zona() as string | null) : null;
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
