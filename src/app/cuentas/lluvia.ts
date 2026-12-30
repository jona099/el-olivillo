import { Component, computed, effect, inject, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { dentro, rangoCampana } from '../calculos/campana';
import { sumarLluvia } from '../calculos/lluvia';
import { AjustesFinca } from '../core/ajustes';
import { fechaCorta, hoy, sumar } from '../core/fechas';
import { mesTexto, numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { type Barra, Barras } from '../ui/barras';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Vacio } from '../ui/vacio';
import { LluviaDiaria } from './lluvia-estimada';

/** Menos que esto en una estimación no moja: solo haría la lista más larga. */
const MINIMO_ESTIMADO_MM = 0.5;

@Component({
  selector: 'app-lluvia',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Barras,
    Cabecera,
    Campanas,
    Esqueleto,
    ListaFilas,
    Vacio,
  ],
  template: `
    <app-cabecera titulo="Lluvia" />
    <app-campanas [(ano)]="ano" />
    @if (!lluvia.dias()) {
      <app-esqueleto [filas]="5" />
    } @else {
      <section class="resumen entra">
        <div class="cifras">
          <p>
            <span>En la campaña</span><strong>{{ numero(total(), 1) }} mm</strong>
          </p>
          <p>
            <span>Días de lluvia</span><strong>{{ filas().length }}</strong>
          </p>
        </div>
      </section>
      <section class="tarjeta entra" style="--i: 1">
        <h2>Mes a mes</h2>
        <app-barras titulo="Lluvia de cada mes" [datos]="meses()" />
      </section>
      <p class="apagado">
        Los días sin apuntar llevan la estimación de Open-Meteo para la zona. Toca uno para poner lo
        que marcó tu pluviómetro.
        @if (lluvia.fallo()) {
          Ahora no se ha podido descargar.
        }
      </p>
      @if (filas().length) {
        <app-filas [filas]="filas()" />
      } @else {
        <app-vacio class="entra" icono="lluvia" titulo="No consta que haya llovido." />
      }
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/lluvia">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Apuntar lluvia
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
  `,
})
export class PantallaLluvia {
  protected readonly lluvia = inject(LluviaDiaria);
  protected readonly parcela = inject(ParcelaActiva);
  private readonly ajustes = inject(AjustesFinca);
  protected readonly numero = numero;
  protected readonly ano = linkedSignal(() => this.ajustes.campanaActual());
  private readonly rango = computed(() =>
    rangoCampana(this.ano(), this.ajustes.valor().campana_mes),
  );
  private readonly dias = computed(() =>
    (this.lluvia.dias() ?? []).filter((d) => dentro(d.fecha, this.rango())),
  );
  protected readonly total = computed(() => sumarLluvia(this.dias()));

  constructor() {
    effect(() => {
      const { desde, hasta } = this.rango();
      void this.lluvia.pedir(desde, hasta);
    });
  }

  protected readonly meses = computed<Barra[]>(() =>
    [...Array(12).keys()].map((i) => {
      const mes = sumar(this.rango().desde, i, 'meses').slice(0, 7);
      const nombre = mesTexto(mes);
      const mm = sumarLluvia(this.dias().filter((d) => d.fecha.startsWith(mes)));
      const futuro = mes > hoy().slice(0, 7);
      return {
        eje: nombre[0].toUpperCase(),
        nombre,
        valor: futuro ? null : mm,
        texto: futuro ? 'Aún no ha llegado' : `${numero(mm, 1)} mm`,
      };
    }),
  );
  protected readonly filas = computed<Fila[]>(() =>
    this.dias()
      .filter((d) => (d.id ? d.mm > 0 : d.mm >= MINIMO_ESTIMADO_MM))
      .map((d) => ({
        id: d.fecha,
        enlace: d.id ? ['/ficha', 'lluvia', d.id] : ['/ficha', 'lluvia'],
        parametros: d.id ? undefined : { fecha: d.fecha, mm: d.mm },
        icono: 'lluvia',
        titulo: fechaCorta(d.fecha),
        linea: d.id ? 'Apuntada' : 'Estimada',
        dato: `${numero(d.mm, 1)} mm`,
      })),
  );
}
