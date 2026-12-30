import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import type { Tarea } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy, sumar, textoRepeticion } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { completar } from './completar';

const HECHAS_VISIBLES = 20;

@Component({
  selector: 'app-tareas',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule],
  host: { '(document:visibilitychange)': 'dia.set(hoy())' },
  template: `
    <h1>Tareas</h1>
    @if (grupos(); as lista) {
      @for (g of lista; track g.nombre) {
        <section>
          <h2>{{ g.nombre }}</h2>
          <ul>
            @for (t of g.tareas; track t.id) {
              <li>
                @if (t.hecha_en) {
                  <mat-icon class="hecha" svgIcon="hecha" aria-hidden="true" />
                } @else if (parcela.puedeEditar()) {
                  <button
                    mat-icon-button
                    type="button"
                    [disabled]="ocupada() === t.id"
                    [attr.aria-label]="'Completar ' + t.titulo"
                    (click)="completar(t)"
                  >
                    <mat-icon svgIcon="por-hacer" />
                  </button>
                }
                <a [routerLink]="['/tareas', t.id]">
                  <span class="nombre">{{ t.titulo }}</span>
                  <span class="detalle">
                    {{ t.hecha_en ?? t.fecha | date: 'd MMM y' }}{{ t.detalle }}
                  </span>
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p>Todavía no hay tareas.</p>
      }
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/tareas/nueva">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Nueva tarea
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 80px;
    }
    h2 {
      margin: 24px 0 8px;
      font: var(--mat-sys-title-medium);
    }
    ul {
      margin: 0;
      padding: 8px;
      border-radius: 12px;
      background: var(--color-superficie);
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      min-height: 64px;
    }
    a:not(.anadir) {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      padding: 8px;
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .detalle {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .hecha {
      flex: none;
      margin: 12px;
    }
    .anadir {
      position: fixed;
      right: max(16px, env(safe-area-inset-right));
      bottom: calc(84px + env(safe-area-inset-bottom));
    }
  `,
})
export class Tareas {
  private readonly sesion = inject(Sesion);
  private readonly avisos = inject(MatSnackBar);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly hoy = hoy;
  /** Se refresca al volver a la app, que puede llevar abierta desde ayer. */
  protected readonly dia = signal(hoy());
  protected readonly ocupada = signal<string | null>(null);

  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly todas = enVivo(
    (bd) =>
      bd.tareas
        .orderBy('fecha')
        .filter((t) => !t.borrado_en)
        .toArray(),
    undefined,
  );

  protected readonly grupos = computed(() => {
    const todas = this.todas();
    if (!todas) return undefined;
    const dia = this.dia();
    const semana = sumar(dia, 7, 'dias');
    const zonas = new Map(this.zonas().map((z) => [z.id, z.nombre]));
    const tareas = todas.map((t) => ({
      ...t,
      detalle: [zonas.get(t.zona_id ?? ''), textoRepeticion(t)]
        .filter(Boolean)
        .map((x) => ' · ' + x)
        .join(''),
    }));
    const pendientes = tareas.filter((t) => !t.hecha_en);
    const hechas = tareas
      .filter((t) => t.hecha_en)
      .sort((a, b) => b.hecha_en!.localeCompare(a.hecha_en!))
      .slice(0, HECHAS_VISIBLES);
    return [
      { nombre: 'Atrasadas', tareas: pendientes.filter((t) => t.fecha < dia) },
      { nombre: 'Hoy', tareas: pendientes.filter((t) => t.fecha === dia) },
      {
        nombre: 'Próximos 7 días',
        tareas: pendientes.filter((t) => t.fecha > dia && t.fecha <= semana),
      },
      { nombre: 'Más adelante', tareas: pendientes.filter((t) => t.fecha > semana) },
      { nombre: 'Hechas', tareas: hechas },
    ].filter((g) => g.tareas.length);
  });

  protected async completar({ id }: Tarea): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd || this.ocupada()) return;
    this.ocupada.set(id);
    try {
      const tarea = await bd.tareas.get(id);
      if (!tarea) return;
      const { proxima, deshacer } = await completar(bd, tarea, hoy());
      this.avisos
        .open(proxima ? `Hecha. La próxima, el ${fechaCorta(proxima)}` : 'Hecha', 'Deshacer', {
          duration: 8000,
        })
        .onAction()
        .subscribe(() => void deshacer());
    } catch {
      this.avisos.open('No se ha guardado. Revisa si queda espacio en el móvil.', 'Cerrar');
    } finally {
      this.ocupada.set(null);
    }
  }
}
