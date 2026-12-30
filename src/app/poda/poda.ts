import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { MESES, PROPUESTAS, enEpoca, proximaEpoca } from '../calculos/poda';
import type { Poda } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { hoy, nombreDia } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Previsiones } from '../tiempo/previsiones';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { Interfaz } from '../ui/interfaz';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-poda',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, Vacio],
  template: `
    <app-cabecera titulo="Poda" />
    @if (!podas()) {
      <app-esqueleto [filas]="4" />
    } @else {
      @for (p of podas(); track p.id) {
        <section class="tarjeta entra" [style.--i]="$index">
          <h2>{{ p.nombre }}</h2>
          <p class="apagado">{{ p.zona }}, de {{ p.desde }} a {{ p.hasta }}</p>
          <div class="ano" aria-hidden="true">
            @for (m of p.meses; track $index) {
              <span [class.toca]="m.toca" [class.ahora]="m.ahora">{{ m.letra }}</span>
            }
          </div>
          @if (p.estado) {
            <p [class.ojo]="p.espera">{{ p.estado }}</p>
          }
          @if (p.nota) {
            <p class="apagado">{{ p.nota }}</p>
          }
          @if (parcela.puedeEditar()) {
            <div class="acciones">
              <a
                mat-stroked-button
                routerLink="/tareas/nueva"
                [queryParams]="{ titulo: p.nombre, zona: p.zona_id, fecha: p.proxima }"
                >Crear tarea</a
              >
              <a mat-button [routerLink]="['/ficha/poda', p.id]">Cambiar</a>
            </div>
          }
        </section>
      } @empty {
        <app-vacio
          class="entra"
          icono="poda"
          titulo="El calendario de poda está vacío."
          texto="Empieza con una propuesta según lo que hay en cada zona y ajústala a tu finca."
        />
      }
      @if (propuestas().length && parcela.puedeEditar()) {
        <button mat-flat-button type="button" class="proponer" (click)="proponer()">
          {{
            propuestas().length === 1
              ? 'Añadir 1 propuesta'
              : 'Añadir ' + propuestas().length + ' propuestas'
          }}
        </button>
      }
      @if (podas()!.length) {
        <p class="apagado">
          Las propuestas son orientativas para el interior de Castilla-La Mancha: cambia los meses
          según tus variedades y tu experiencia.
        </p>
      }
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/poda">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Época de poda
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
    h2 {
      margin-bottom: 2px;
    }
    .ano {
      display: grid;
      grid-template-columns: repeat(12, 1fr);
      gap: 3px;
      margin-bottom: 12px;
      font-size: 12px;
      font-weight: 600;
    }
    .ano span {
      display: grid;
      place-items: center;
      height: 30px;
      border-radius: 8px;
      background: var(--color-relleno);
    }
    .ano .toca {
      background: var(--color-primario);
      color: var(--color-sobre-primario);
    }
    .ano .ahora {
      box-shadow:
        0 0 0 2px var(--color-superficie),
        0 0 0 4px var(--color-acento);
    }
    .ojo {
      color: var(--color-acento);
      font-weight: 600;
    }
    .acciones {
      margin-bottom: 0;
    }
    .proponer {
      margin: 0 0 14px;
    }
    app-vacio + .proponer {
      display: block;
      margin-inline: auto;
    }
  `,
})
export class PantallaPoda {
  protected readonly parcela = inject(ParcelaActiva);
  private readonly sesion = inject(Sesion);
  private readonly ui = inject(Interfaz);
  private readonly previsiones = inject(Previsiones);
  private readonly zonas = enVivo((bd) => bd.zonas.filter((z) => !z.borrado_en).toArray(), []);
  private readonly todas = enVivo((bd) => bd.podas.toArray(), undefined);

  private readonly helada = computed(() =>
    this.previsiones.alertas().find((a) => a.tipo === 'helada'),
  );

  protected readonly podas = computed(() => {
    const dia = hoy();
    const mes = Number(dia.slice(5, 7));
    const helada = this.helada();
    return this.todas()
      ?.filter((p) => !p.borrado_en)
      .map((p) => {
        const ahora = enEpoca(p, mes);
        const espera = ahora && p.evita_heladas && !!helada;
        return {
          ...p,
          zona: this.zonas().find((z) => z.id === p.zona_id)?.nombre ?? 'Toda la finca',
          desde: MESES[p.mes_inicio - 1],
          hasta: MESES[p.mes_fin - 1],
          proxima: proximaEpoca(p, dia),
          espera,
          estado: espera
            ? `Es la época, pero mejor espera: ${nombreDia(helada.fecha, dia).toLowerCase()} hay riesgo de helada.`
            : ahora
              ? 'Es la época.'
              : '',
          meses: MESES.map((m, i) => ({
            letra: m[0].toUpperCase(),
            toca: enEpoca(p, i + 1),
            ahora: i + 1 === mes,
          })),
        };
      })
      .sort((a, b) => a.proxima.localeCompare(b.proxima));
  });

  /** Las que corresponden a cada zona y no se han añadido (ni borrado) antes. */
  protected readonly propuestas = computed(() => {
    const puestas = this.todas();
    if (!puestas) return [];
    return this.zonas().flatMap((z) =>
      (PROPUESTAS[z.tipo] ?? [])
        .filter((p) => !puestas.some((x) => x.zona_id === z.id && x.nombre === p.nombre))
        .map((p) => ({ ...p, zona_id: z.id })),
    );
  });

  protected async proponer(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    if (!bd || !parcela_id) return;
    const creado_en = new Date().toISOString();
    const filas: Poda[] = this.propuestas().map((p) => ({
      ...p,
      id: crypto.randomUUID(),
      parcela_id,
      creado_en,
      borrado_en: null,
    }));
    await bd.guardar(filas.map((fila) => ({ tabla: 'podas', fila })));
    this.ui.exito('Propuestas añadidas', {
      texto: 'Deshacer',
      hacer: () =>
        bd.guardar(
          filas.map((fila) => ({
            tabla: 'podas',
            fila: { ...fila, borrado_en: new Date().toISOString() },
          })),
        ),
    });
  }
}
