import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { RouterLink } from '@angular/router';
import { enVivo } from '../core/en-vivo';
import { ParcelaActiva } from '../core/parcela';
import { Sincronizacion } from '../core/sincronizacion';
import { Esqueleto } from '../ui/esqueleto';
import { Vacio } from '../ui/vacio';
import { detalleLabor, tituloLabor } from './tipos';

@Component({
  selector: 'app-labores',
  imports: [DatePipe, RouterLink, MatListModule, MatIconModule, MatButtonModule, Esqueleto, Vacio],
  template: `
    <h1>Labores</h1>
    @if (!labores() || sincronizacion.primeraDescarga()) {
      <app-esqueleto [filas]="5" />
    } @else if (labores()!.length) {
      <mat-nav-list>
        @for (l of labores(); track l.id) {
          <a mat-list-item class="entra" [style.--i]="$index" [routerLink]="['/labores', l.id]">
            <mat-icon matListItemIcon [svgIcon]="l.tipo" aria-hidden="true" />
            <span matListItemTitle>{{ titulo(l) }}{{ l.zona ? ' en ' + l.zona : '' }}</span>
            <span matListItemLine>{{ (l.fecha | date: 'd MMM y') + detalle(l) }}</span>
            @if (l.fotos) {
              <span matListItemMeta>{{ l.fotos === 1 ? '1 foto' : l.fotos + ' fotos' }}</span>
            }
          </a>
        }
      </mat-nav-list>
    } @else if (parcela.parcela()) {
      <app-vacio
        class="entra"
        icono="labores"
        titulo="Todavía no hay labores apuntadas."
        texto="Pulsa «Apuntar» al terminar la primera."
      />
    } @else if (sincronizacion.ultimaVez()) {
      <app-vacio
        class="entra"
        icono="plano"
        titulo="Tu usuario todavía no está en ninguna parcela."
      />
    } @else {
      <app-vacio
        class="entra"
        icono="sin-red"
        titulo="Faltan los datos de la parcela"
        texto="Se descargarán solos cuando haya cobertura."
      />
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/labores/nueva">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Apuntar
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
    mat-nav-list {
      --mat-list-list-item-trailing-supporting-text-color: var(--color-acento);
    }
  `,
})
export class Labores {
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly sincronizacion = inject(Sincronizacion);
  protected readonly titulo = tituloLabor;
  protected readonly detalle = detalleLabor;
  private readonly fotos = enVivo((bd) => bd.fotos.filter((f) => !f.borrado_en).toArray(), []);
  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly todas = enVivo(
    (bd) =>
      bd.labores
        .orderBy('fecha')
        .reverse()
        .filter((l) => !l.borrado_en)
        .toArray(),
    undefined,
  );
  protected readonly labores = computed(() => {
    const cuenta = new Map<string, number>();
    for (const f of this.fotos()) cuenta.set(f.labor_id, (cuenta.get(f.labor_id) ?? 0) + 1);
    const zonas = new Map(this.zonas().map((z) => [z.id, z.nombre]));
    return this.todas()?.map((l) => ({
      ...l,
      fotos: cuenta.get(l.id) ?? 0,
      zona: zonas.get(l.zona_id ?? ''),
    }));
  });
}
