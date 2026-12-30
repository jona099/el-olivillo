import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { avisoArticulo, existencias } from '../calculos/inventario';
import type { Articulo } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { TIPOS_ARTICULO } from '../fichas/fichas';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { ListaFilas } from '../ui/filas';
import { Vacio } from '../ui/vacio';

export const ICONO_ARTICULO: Record<Articulo['tipo'], string> = {
  herramienta: 'herramienta',
  fitosanitario: 'tratamiento',
  abono: 'abono',
  gasoil: 'gasoil',
  repuesto: 'mantenimiento',
  otro: 'inventario',
};

@Component({
  selector: 'app-inventario',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, ListaFilas, Vacio],
  template: `
    <app-cabecera titulo="Inventario" />
    @if (!grupos()) {
      <app-esqueleto [filas]="5" />
    } @else {
      @for (g of grupos(); track g.nombre) {
        <h2>{{ g.nombre }}</h2>
        <app-filas [filas]="g.filas" />
      } @empty {
        <app-vacio
          class="entra"
          icono="inventario"
          titulo="El inventario está vacío."
          texto="Apunta herramientas, abonos, gasoil y fitosanitarios para saber qué queda."
        />
      }
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/articulo">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Artículo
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
export class Inventario {
  protected readonly parcela = inject(ParcelaActiva);
  private readonly datos = enVivo(
    async (bd) => ({
      articulos: await bd.articulos.filter((a) => !a.borrado_en).toArray(),
      quedan: existencias(await bd.stock_movimientos.toArray()),
    }),
    undefined,
  );
  protected readonly grupos = computed(() => {
    const d = this.datos();
    if (!d) return null;
    const filas = d.articulos
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((a) => {
        const n = d.quedan.get(a.id) ?? 0;
        return {
          tipo: a.tipo,
          id: a.id,
          enlace: ['/inventario', a.id],
          icono: ICONO_ARTICULO[a.tipo],
          titulo: a.nombre,
          linea: a.ubicacion,
          dato: `${numero(n, 3)} ${a.unidad}`,
          aviso: avisoArticulo(a, n, hoy()),
        };
      });
    return [
      { nombre: 'Hay que mirar', filas: filas.filter((f) => f.aviso) },
      ...Object.entries(TIPOS_ARTICULO).map(([tipo, nombre]) => ({
        nombre,
        filas: filas.filter((f) => !f.aviso && f.tipo === tipo),
      })),
    ].filter((g) => g.filas.length);
  });
}
