import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { horasMaquina, vencimiento } from '../calculos/inventario';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { TIPOS_MAQUINA } from '../fichas/fichas';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Interfaz } from '../ui/interfaz';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-maquinas',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, ListaFilas, Vacio],
  template: `
    <app-cabecera titulo="Máquinas" />
    @if (!filas()) {
      <app-esqueleto [filas]="3" />
    } @else if (filas()!.length) {
      <app-filas [filas]="filas()!" />
    } @else {
      <app-vacio
        class="entra"
        icono="tractor"
        titulo="Todavía no hay máquinas."
        texto="Apunta el tractor, los aperos o la bomba, y cada cuánto hay que revisarlos."
      />
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/maquina">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Máquina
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
export class Maquinas {
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly filas = enVivo(async (bd): Promise<Fila[]> => {
    const [maquinas, labores, mantenimientos] = await Promise.all([
      bd.maquinas.filter((m) => !m.borrado_en).toArray(),
      bd.labores.toArray(),
      bd.mantenimientos.filter((m) => !m.borrado_en).toArray(),
    ]);
    return maquinas
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((m) => {
        const horas = horasMaquina(m, labores);
        const vencidos = mantenimientos.filter(
          (x) => x.maquina_id === m.id && vencimiento(x, horas, hoy()).vencido,
        ).length;
        return {
          id: m.id,
          enlace: ['/maquinas', m.id],
          icono: m.tipo === 'fumigadora' ? 'tratamiento' : m.tipo === 'bomba' ? 'riego' : 'tractor',
          titulo: m.nombre,
          linea: TIPOS_MAQUINA[m.tipo],
          dato: `${numero(horas, 1)} h`,
          aviso: vencidos ? 'Toca mantenimiento' : null,
        };
      });
  }, undefined);
}

@Component({
  selector: 'app-maquina',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, Vacio],
  template: `
    <app-cabecera [titulo]="maquina()?.nombre ?? 'Máquina'" volver="/maquinas">
      @if (maquina()) {
        <a mat-icon-button [routerLink]="['/ficha/maquina', id()]" aria-label="Cambiar los datos">
          <mat-icon svgIcon="editar" />
        </a>
      }
    </app-cabecera>
    @if (!datos()) {
      <app-esqueleto [filas]="4" />
    } @else if (maquina()) {
      @let m = maquina()!;
      <section class="resumen entra">
        <p>{{ tipos[m.tipo] }}{{ m.matricula ? ' · ' + m.matricula : '' }}</p>
        <p class="grande">{{ numero(horas(), 1) }} h</p>
        <p>Se suman las horas de las labores en que la eliges.</p>
      </section>
      <h2>Mantenimiento</h2>
      @for (x of mantenimientos(); track x.id) {
        <section class="tarjeta entra" [style.--i]="$index">
          <div class="mantenimiento">
            <a [routerLink]="['/ficha/mantenimiento', x.id]">
              <strong>{{ x.nombre }}</strong>
              <span [class.vencido]="x.vencido">{{ x.texto }}</span>
            </a>
            @if (parcela.puedeEditar()) {
              <button
                mat-stroked-button
                type="button"
                [attr.aria-label]="x.nombre + ': hecho hoy'"
                (click)="hecho(x.id)"
              >
                Hecho hoy
              </button>
            }
          </div>
        </section>
      } @empty {
        <p class="apagado">No hay ningún mantenimiento apuntado.</p>
      }
      @if (parcela.puedeEditar()) {
        <a
          mat-stroked-button
          routerLink="/ficha/mantenimiento"
          [queryParams]="{ maquina_id: id(), ultimas_horas: horas() }"
          >Añadir mantenimiento</a
        >
      }
    } @else {
      <app-vacio class="entra" icono="tractor" titulo="Esta máquina ya no existe." />
    }
  `,
  styles: `
    .grande {
      margin: 2px 0 4px;
      font: 500 34px/1.2 var(--letra-titulos);
      font-variant-numeric: lining-nums;
    }
    .mantenimiento {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .mantenimiento a {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      color: inherit;
      text-decoration: none;
      font-size: 14px;
    }
    .mantenimiento strong {
      font-size: 16px;
    }
    .vencido {
      color: var(--color-aviso);
      font-weight: 600;
    }
  `,
})
export class PantallaMaquina {
  readonly id = input.required<string>();
  protected readonly parcela = inject(ParcelaActiva);
  private readonly sesion = inject(Sesion);
  private readonly ui = inject(Interfaz);
  protected readonly tipos = TIPOS_MAQUINA;
  protected readonly numero = numero;
  protected readonly datos = enVivo(
    async (bd) => ({
      maquinas: await bd.maquinas.toArray(),
      labores: await bd.labores.toArray(),
      mantenimientos: await bd.mantenimientos.toArray(),
    }),
    undefined,
  );
  protected readonly maquina = computed(() =>
    this.datos()?.maquinas.find((m) => m.id === this.id() && !m.borrado_en),
  );
  protected readonly horas = computed(() => {
    const m = this.maquina();
    return m ? horasMaquina(m, this.datos()!.labores) : 0;
  });
  protected readonly mantenimientos = computed(() =>
    (this.datos()?.mantenimientos ?? [])
      .filter((x) => x.maquina_id === this.id() && !x.borrado_en)
      .map((x) => {
        const v = vencimiento(x, this.horas(), hoy());
        const partes = [
          v.fecha && `el ${fechaCorta(v.fecha)}`,
          v.horas !== null &&
            (v.horas > 0 ? `en ${numero(v.horas, 1)} h` : `hace ${numero(-v.horas, 1)} h`),
        ].filter(Boolean);
        return {
          ...x,
          vencido: v.vencido,
          texto: `${v.vencido ? 'Tocaba' : 'Toca'} ${partes.join(' o ')}`,
        };
      })
      .sort((a, b) => Number(b.vencido) - Number(a.vencido)),
  );

  protected async hecho(id: string): Promise<void> {
    const bd = this.sesion.bd();
    const antes = await bd?.mantenimientos.get(id);
    if (!bd || !antes) return;
    await bd.guardar([
      {
        tabla: 'mantenimientos',
        fila: { ...antes, ultima_fecha: hoy(), ultimas_horas: this.horas() },
      },
    ]);
    this.ui.exito('Mantenimiento hecho', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'mantenimientos', fila: antes }]),
    });
  }
}
