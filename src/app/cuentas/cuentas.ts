import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { dentro, rangoCampana } from '../calculos/campana';
import { type Apunte, apuntes, sumarImporte } from '../calculos/cuentas';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { fechaCorta } from '../core/fechas';
import { euros } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { type Parte, Reparto } from '../ui/reparto';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-cuentas',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campanas,
    Esqueleto,
    ListaFilas,
    Reparto,
    Vacio,
  ],
  template: `
    <app-cabecera titulo="Cuentas" />
    <app-campanas [(ano)]="ano" />
    @if (!lista()) {
      <app-esqueleto [filas]="5" />
    } @else {
      <section class="resumen entra">
        <div class="cifras">
          <p>
            <span>Ingresos</span><strong>{{ euros(ingresos()) }}</strong>
          </p>
          <p>
            <span>Gastos</span><strong>{{ euros(gastos()) }}</strong>
          </p>
          <p>
            <span>Resultado</span><strong>{{ euros(ingresos() - gastos()) }}</strong>
          </p>
        </div>
      </section>
      @if (lista()!.length) {
        <section class="tarjeta entra" style="--i: 1">
          <h2>En qué se gasta</h2>
          @if (gastos()) {
            <div class="segmentos">
              <button type="button" [attr.aria-pressed]="!porZona()" (click)="porZona.set(false)">
                Por categoría
              </button>
              <button type="button" [attr.aria-pressed]="porZona()" (click)="porZona.set(true)">
                Por zona
              </button>
            </div>
            <app-reparto [partes]="reparto()" />
          } @else {
            <p class="apagado">No hay gastos en esta campaña.</p>
          }
        </section>
        <app-filas [filas]="filas()" />
      } @else {
        <app-vacio
          class="entra"
          icono="cuentas"
          titulo="No hay nada apuntado en esta campaña."
          texto="El coste de las labores y lo cobrado en Cosecha aparecen aquí solos."
        />
      }
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/movimiento">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Gasto o ingreso
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
    .cifras {
      grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
    }
    .cifras strong {
      font-size: 20px;
    }
  `,
})
export class Cuentas {
  protected readonly parcela = inject(ParcelaActiva);
  private readonly ajustes = inject(AjustesFinca);
  protected readonly euros = euros;
  protected readonly ano = linkedSignal(() => this.ajustes.campanaActual());
  protected readonly porZona = signal(false);

  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly todos = enVivo(
    async (bd) =>
      apuntes(
        await bd.movimientos.toArray(),
        await bd.labores.toArray(),
        await bd.cosechas.toArray(),
      ),
    undefined,
  );
  protected readonly lista = computed(() => {
    const rango = rangoCampana(this.ano(), this.ajustes.valor().campana_mes);
    return this.todos()?.filter((a) => dentro(a.fecha, rango));
  });
  protected readonly gastos = computed(() => sumarImporte(this.lista() ?? [], 'gasto'));
  protected readonly ingresos = computed(() => sumarImporte(this.lista() ?? [], 'ingreso'));

  private nombreZona(a: Apunte): string {
    return this.zonas().find((z) => z.id === a.zona_id)?.nombre ?? 'Toda la finca';
  }

  protected readonly reparto = computed<Parte[]>(() => {
    const suma = new Map<string, number>();
    for (const a of this.lista() ?? []) {
      if (a.tipo !== 'gasto') continue;
      const clave = this.porZona() ? this.nombreZona(a) : a.categoria;
      suma.set(clave, (suma.get(clave) ?? 0) + a.importe);
    }
    return [...suma]
      .sort((a, b) => b[1] - a[1])
      .map(([nombre, valor]) => ({ nombre, valor, texto: euros(valor) }));
  });
  protected readonly filas = computed<Fila[]>(() =>
    (this.lista() ?? []).map((a) => ({
      id: a.id,
      enlace: a.enlace,
      icono: a.tipo === 'gasto' ? 'gasto' : 'ingreso',
      titulo: a.concepto || a.categoria,
      linea: [fechaCorta(a.fecha), a.concepto && a.categoria, a.zona_id && this.nombreZona(a)]
        .filter(Boolean)
        .join(' · '),
      dato: (a.tipo === 'gasto' ? '−' : '+') + euros(a.importe),
    })),
  );
}
