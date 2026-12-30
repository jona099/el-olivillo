import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { Tarea } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy, sumar, textoRepeticion } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Sincronizacion } from '../core/sincronizacion';
import { Esqueleto } from '../ui/esqueleto';
import { Interfaz } from '../ui/interfaz';
import { Vacio } from '../ui/vacio';
import { completar } from './completar';

const HECHAS_VISIBLES = 20;

@Component({
  selector: 'app-tareas',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, Esqueleto, Vacio],
  host: { '(document:visibilitychange)': 'dia.set(hoy())' },
  template: `
    <h1>Tareas</h1>
    @if (!grupos() || sincronizacion.primeraDescarga()) {
      <app-esqueleto [filas]="5" />
    } @else {
      @for (g of grupos(); track g.nombre) {
        <section>
          <h2 [class.atrasadas]="g.nombre === 'Atrasadas'">
            {{ g.nombre }} <span class="contador">{{ g.tareas.length }}</span>
          </h2>
          <ul>
            @for (t of g.tareas; track t.id) {
              <li class="entra" [style.--i]="$index">
                @if (t.hecha_en) {
                  <mat-icon class="hecha" svgIcon="hecha" aria-hidden="true" />
                } @else if (parcela.puedeEditar()) {
                  <button
                    mat-icon-button
                    type="button"
                    [attr.aria-label]="'Completar ' + t.titulo"
                    (click)="completar(t)"
                  >
                    <mat-icon
                      [svgIcon]="ocupada() === t.id ? 'hecha' : 'por-hacer'"
                      [class.marcada]="ocupada() === t.id"
                    />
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
        <app-vacio
          class="entra"
          icono="tareas"
          titulo="Todavía no hay tareas."
          texto="Crea la primera y, si quieres, que se repita sola."
        />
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
      padding-bottom: 56px;
    }
    .atrasadas {
      color: var(--color-acento);
    }
    .contador {
      display: inline-grid;
      place-items: center;
      min-width: 26px;
      height: 24px;
      box-sizing: border-box;
      margin-left: 4px;
      padding: 0 8px;
      border-radius: 999px;
      background: var(--color-superficie);
      color: var(--color-suave);
      font: 600 12.5px var(--letra);
      vertical-align: middle;
    }
    ul {
      margin: 0;
      padding: 0;
      border: 1px solid var(--color-borde);
      border-radius: var(--radio);
      background: var(--color-superficie);
      list-style: none;
      overflow: hidden;
    }
    li {
      display: flex;
      align-items: center;
      min-height: 68px;
      padding: 0 8px;
    }
    li + li {
      border-top: 1px solid var(--color-borde);
    }
    a:not(.anadir) {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      padding: 10px 8px;
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .nombre {
      font-weight: 600;
    }
    .detalle {
      color: var(--color-suave);
      font-size: 14px;
    }
    .hecha {
      flex: none;
      margin: 12px;
      color: var(--color-primario);
    }
    .marcada {
      color: var(--color-primario);
      animation: marca 360ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    @keyframes marca {
      from {
        transform: scale(0.5);
      }
    }
  `,
})
export class Tareas {
  private readonly sesion = inject(Sesion);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly sincronizacion = inject(Sincronizacion);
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
      // Que se vea la marca antes de que la fila cambie de sitio.
      await new Promise((r) => setTimeout(r, 320));
      const { proxima, deshacer } = await completar(bd, tarea, hoy());
      this.ui.exito(proxima ? `Hecha. La próxima, el ${fechaCorta(proxima)}` : 'Hecha', {
        texto: 'Deshacer',
        hacer: deshacer,
      });
    } catch {
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    } finally {
      this.ocupada.set(null);
    }
  }
}
