import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { enVivo } from '../core/en-vivo';
import { fechaCorta } from '../core/fechas';
import { mesTexto } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Sincronizacion } from '../core/sincronizacion';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Pista } from '../ui/pista';
import { Vacio } from '../ui/vacio';
import { Hoy } from './hoy';
import { detalleLabor, tituloLabor } from './tipos';

const PAGINA = 40;

@Component({
  selector: 'app-labores',
  imports: [RouterLink, MatIconModule, MatButtonModule, Esqueleto, Hoy, ListaFilas, Pista, Vacio],
  template: `
    <app-hoy />
    <app-pista />
    <h2>Labores</h2>
    @if (!todas() || sincronizacion.primeraDescarga()) {
      <app-esqueleto [filas]="4" />
    } @else if (todas()!.length) {
      @for (m of meses(); track m.mes) {
        <h3>{{ m.nombre }}</h3>
        <app-filas [nombre]="'Labores de ' + m.nombre" [filas]="m.filas" />
      }
      @if (todas()!.length > visibles()) {
        <button mat-stroked-button type="button" class="ver-mas" (click)="verMas()">Ver más</button>
      }
    } @else if (parcela.parcela()) {
      <app-vacio
        class="entra"
        icono="labores"
        titulo="Todavía no hay labores apuntadas."
        texto="Pulsa «Apuntar» al terminar la primera. Con el tipo y la fecha ya vale."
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
    h2 {
      margin-top: 24px;
    }
    h3 {
      margin: 18px 4px 8px;
      color: var(--color-suave);
      font: 600 14.5px var(--letra);
    }
    h2 + h3 {
      margin-top: 0;
    }
    .ver-mas {
      display: block;
      margin: 16px auto 0;
    }
  `,
})
export class Labores {
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly sincronizacion = inject(Sincronizacion);
  protected readonly visibles = signal(PAGINA);
  private readonly fotos = enVivo((bd) => bd.fotos.filter((f) => !f.borrado_en).toArray(), []);
  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  protected readonly todas = enVivo(
    (bd) =>
      bd.labores
        .orderBy('fecha')
        .reverse()
        .filter((l) => !l.borrado_en)
        .toArray(),
    undefined,
  );
  protected readonly meses = computed(() => {
    const cuenta = new Map<string, number>();
    for (const f of this.fotos()) cuenta.set(f.labor_id, (cuenta.get(f.labor_id) ?? 0) + 1);
    const zonas = new Map(this.zonas().map((z) => [z.id, z.nombre]));
    const meses: { mes: string; nombre: string; filas: Fila[] }[] = [];
    for (const l of (this.todas() ?? []).slice(0, this.visibles())) {
      const mes = l.fecha.slice(0, 7);
      if (meses.at(-1)?.mes !== mes) {
        const nombre = mesTexto(mes);
        meses.push({ mes, nombre: nombre[0].toUpperCase() + nombre.slice(1), filas: [] });
      }
      const fotos = cuenta.get(l.id) ?? 0;
      const zona = zonas.get(l.zona_id ?? '');
      meses.at(-1)!.filas.push({
        id: l.id,
        enlace: ['/labores', l.id],
        icono: l.tipo,
        titulo: tituloLabor(l) + (zona ? ` en ${zona}` : ''),
        linea: fechaCorta(l.fecha) + detalleLabor(l),
        nota: fotos ? (fotos === 1 ? '1 foto' : `${fotos} fotos`) : undefined,
      });
    }
    return meses;
  });

  protected verMas(): void {
    this.visibles.update((n) => n + PAGINA);
  }
}
