import { Component, computed, inject, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { dentro, rangoCampana } from '../calculos/campana';
import { enPlazo, estados, finPlazo } from '../calculos/cuaderno';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-cuaderno',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campanas,
    Esqueleto,
    ListaFilas,
    Vacio,
  ],
  template: `
    <app-cabecera titulo="Cuaderno de campo" />
    <app-campanas [(ano)]="ano" />
    @for (p of plazos(); track p.id) {
      <p class="tarjeta plazo entra" role="status">{{ p.texto }}</p>
    }
    @if (!filas()) {
      <app-esqueleto [filas]="5" />
    } @else if (filas()!.length) {
      <app-filas [filas]="filas()!" />
      <a
        mat-stroked-button
        class="sacar"
        routerLink="/exportar"
        [queryParams]="{ que: 'cuaderno', ano: ano() }"
      >
        Sacarlo en Excel o PDF
      </a>
    } @else {
      <app-vacio
        class="entra"
        icono="cuaderno"
        titulo="No hay tratamientos en esta campaña."
        texto="Apunta cada aplicación de fitosanitarios con su dosis y su plazo de seguridad."
      />
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/cuaderno/nuevo">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Tratamiento
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
    .plazo {
      margin-top: 0;
      color: var(--color-acento);
      font-weight: 600;
    }
    .sacar {
      margin-top: 14px;
    }
  `,
})
export class Cuaderno {
  protected readonly parcela = inject(ParcelaActiva);
  private readonly ajustes = inject(AjustesFinca);
  protected readonly ano = linkedSignal(() => this.ajustes.campanaActual());
  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly todos = enVivo((bd) => bd.tratamientos.orderBy('fecha').toArray(), undefined);

  private zona(id: string | null): string {
    return this.zonas().find((z) => z.id === id)?.nombre ?? 'Toda la finca';
  }

  protected readonly plazos = computed(() =>
    enPlazo(this.todos() ?? [], hoy()).map((t) => ({
      id: t.id,
      texto: `${this.zona(t.zona_id)}: no recojas hasta el ${fechaCorta(finPlazo(t)!)}.`,
    })),
  );
  protected readonly filas = computed<Fila[] | undefined>(() => {
    const todos = this.todos();
    if (!todos) return undefined;
    const e = estados(todos);
    const rango = rangoCampana(this.ano(), this.ajustes.valor().campana_mes);
    return todos
      .filter((t) => !t.borrado_en && dentro(t.fecha, rango))
      .reverse()
      .map((t) => {
        const estado = e.get(t.id)!;
        return {
          id: t.id,
          enlace: ['/cuaderno', t.id],
          icono: 'tratamiento',
          titulo: `${t.producto} en ${this.zona(t.zona_id)}`,
          linea: `${fechaCorta(t.fecha)} · ${t.plaga}`,
          aviso: estado === 'Vigente' ? null : estado,
        };
      });
  });
}
