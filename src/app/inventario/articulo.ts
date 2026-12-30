import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { avisoArticulo, existencias } from '../calculos/inventario';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { TIPOS_ARTICULO } from '../fichas/fichas';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-articulo',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, ListaFilas, Vacio],
  template: `
    <app-cabecera [titulo]="articulo()?.nombre ?? 'Artículo'" volver="/inventario">
      @if (articulo()) {
        <a mat-icon-button [routerLink]="['/ficha/articulo', id()]" aria-label="Cambiar los datos">
          <mat-icon svgIcon="editar" />
        </a>
      }
    </app-cabecera>
    @if (!datos()) {
      <app-esqueleto [filas]="4" />
    } @else if (articulo()) {
      @let a = articulo()!;
      <section class="resumen entra">
        <p>{{ tipos[a.tipo] }}</p>
        <p class="grande">{{ numero(quedan(), 3) }} {{ a.unidad }}</p>
        <p>
          @if (aviso()) {
            <strong>{{ aviso() }}.</strong>
          }
          {{ detalle() }}
        </p>
      </section>
      @if (parcela.puedeEditar()) {
        <div class="acciones">
          <a
            mat-flat-button
            routerLink="/ficha/stock"
            [queryParams]="{ articulo_id: id(), sentido: 'sale' }"
            >Sacar</a
          >
          <a
            mat-stroked-button
            routerLink="/ficha/stock"
            [queryParams]="{ articulo_id: id(), sentido: 'entra' }"
            >Meter</a
          >
        </div>
      }
      @if (filas().length) {
        <h2>Entradas y salidas</h2>
        <app-filas [filas]="filas()" />
      }
    } @else {
      <app-vacio class="entra" icono="inventario" titulo="Este artículo ya no existe." />
    }
  `,
  styles: `
    .grande {
      margin: 2px 0 4px;
      font: 500 34px/1.2 var(--letra-titulos);
      font-variant-numeric: lining-nums;
    }
  `,
})
export class PantallaArticulo {
  readonly id = input.required<string>();
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos = TIPOS_ARTICULO;
  protected readonly numero = numero;
  protected readonly datos = enVivo(
    async (bd) => ({
      articulos: await bd.articulos.toArray(),
      movimientos: await bd.stock_movimientos.filter((m) => !m.borrado_en).toArray(),
    }),
    undefined,
  );
  protected readonly articulo = computed(() =>
    this.datos()?.articulos.find((a) => a.id === this.id() && !a.borrado_en),
  );
  private readonly movimientos = computed(() =>
    (this.datos()?.movimientos ?? [])
      .filter((m) => m.articulo_id === this.id())
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado_en.localeCompare(a.creado_en)),
  );
  protected readonly quedan = computed(() => existencias(this.movimientos()).get(this.id()) ?? 0);
  protected readonly aviso = computed(() => {
    const a = this.articulo();
    return a && avisoArticulo(a, this.quedan(), hoy());
  });
  protected readonly detalle = computed(() => {
    const a = this.articulo();
    if (!a) return '';
    return [
      a.caducidad && `Caduca el ${fechaCorta(a.caducidad)}`,
      a.ubicacion && `Está en: ${a.ubicacion}`,
      a.n_registro && `Registro ${a.n_registro}`,
      a.plazo_dias != null && `Plazo de seguridad: ${a.plazo_dias} días`,
    ]
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly filas = computed<Fila[]>(() =>
    this.movimientos().map((m) => ({
      id: m.id,
      // Lo que descontó un tratamiento se corrige rectificando el tratamiento.
      enlace: m.tratamiento_id ? ['/cuaderno', m.tratamiento_id] : ['/ficha', 'stock', m.id],
      icono: m.cantidad > 0 ? 'ingreso' : 'gasto',
      titulo: m.motivo || (m.cantidad > 0 ? 'Entrada' : 'Salida'),
      linea: fechaCorta(m.fecha),
      dato: `${m.cantidad > 0 ? '+' : '−'}${numero(Math.abs(m.cantidad), 3)}`,
    })),
  );
}
