import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { avisoArticulo, existencias, horasMaquina, vencimiento } from '../calculos/inventario';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { hoy } from '../core/fechas';
import { euros } from '../core/formato';
import { Precios } from '../core/precios';
import { Cabecera } from '../ui/cabecera';
import { Sello } from '../ui/sello';

@Component({
  selector: 'app-mas',
  imports: [RouterLink, Cabecera, Sello],
  template: `
    <app-cabecera titulo="Más" [volver]="null" />
    @for (g of grupos(); track g.nombre) {
      <h2>{{ g.nombre }}</h2>
      <ul class="entra" [style.--i]="$index">
        @for (c of g.casillas; track c.ruta) {
          <li>
            <a [routerLink]="c.ruta">
              <app-sello [icono]="c.icono" />
              <strong>{{ c.titulo }}</strong>
              @if (c.linea) {
                <span [class.ojo]="c.ojo">{{ c.linea }}</span>
              }
            </a>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    h2 {
      margin: 24px 4px 10px;
      font-size: 19px;
    }
    h2:first-of-type {
      margin-top: 0;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
      box-sizing: border-box;
      height: 100%;
      min-height: 112px;
      padding: 14px 6px 12px;
      border-radius: 20px;
      background: var(--color-superficie);
      box-shadow: var(--canto);
      color: inherit;
      text-align: center;
      text-decoration: none;
      transition: scale 160ms var(--curva);
    }
    a:active {
      scale: 0.96;
    }
    strong {
      font-size: 14px;
      font-weight: 600;
      line-height: 1.25;
      text-wrap: balance;
    }
    span {
      margin-top: -4px;
      color: var(--color-suave);
      font-size: 12.5px;
      line-height: 1.25;
    }
    .ojo {
      color: var(--color-aviso);
      font-weight: 600;
    }
  `,
})
export class Mas {
  private readonly precios = inject(Precios);
  private readonly ajustes = inject(AjustesFinca);
  private readonly avisos = enVivo(
    async (bd) => {
      const dia = hoy();
      const quedan = existencias(await bd.stock_movimientos.toArray());
      const labores = await bd.labores.toArray();
      const maquinas = await bd.maquinas.filter((m) => !m.borrado_en).toArray();
      const mantenimientos = await bd.mantenimientos.filter((m) => !m.borrado_en).toArray();
      const pozo = (await bd.pozo_lecturas.orderBy('fecha').toArray())
        .filter((p) => !p.borrado_en)
        .at(-1);
      return {
        articulos: (await bd.articulos.toArray()).filter(
          (a) => !a.borrado_en && avisoArticulo(a, quedan.get(a.id) ?? 0, dia),
        ).length,
        mantenimientos: mantenimientos.filter((x) => {
          const m = maquinas.find((y) => y.id === x.maquina_id);
          return m && vencimiento(x, horasMaquina(m, labores), dia).vencido;
        }).length,
        sinConfirmar: (await bd.tratamientos.toArray()).filter(
          (t) => !t.borrado_en && !t.confirmado_en,
        ).length,
        anillos: pozo?.anillos ?? null,
      };
    },
    { articulos: 0, mantenimientos: 0, sinConfirmar: 0, anillos: null },
  );

  protected readonly grupos = computed(() => {
    const a = this.avisos();
    const limite = this.ajustes.valor().anillos_aviso;
    this.precios.ahora();
    const precio = this.precios
      .porDia()
      .get(hoy())
      ?.horas.find((h) => h.hora === new Date().getHours())?.precio;
    const casilla = (ruta: string, icono: string, titulo: string, aviso?: string | false) => ({
      ruta,
      icono,
      titulo,
      linea: aviso || null,
      ojo: !!aviso,
    });
    return [
      {
        nombre: 'Agua y luz',
        casillas: [
          casilla(
            '/agua',
            'riego',
            'Agua',
            limite !== null && a.anillos !== null && a.anillos >= limite && 'Pozo bajo',
          ),
          {
            ...casilla('/luz', 'luz', 'Precio de la luz'),
            linea: precio === undefined ? null : `Ahora, ${euros(precio)}`,
          },
          casilla('/lluvia', 'lluvia', 'Lluvia'),
        ],
      },
      {
        nombre: 'Cultivo',
        casillas: [
          casilla('/cosecha', 'cosecha', 'Cosecha'),
          casilla(
            '/cuaderno',
            'cuaderno',
            'Cuaderno de campo',
            a.sinConfirmar > 0 && `${a.sinConfirmar} sin confirmar`,
          ),
          casilla('/poda', 'poda', 'Poda'),
        ],
      },
      {
        nombre: 'Dinero y material',
        casillas: [
          casilla('/cuentas', 'cuentas', 'Cuentas'),
          casilla(
            '/inventario',
            'inventario',
            'Inventario',
            a.articulos > 0 && `${a.articulos} por mirar`,
          ),
          casilla(
            '/maquinas',
            'tractor',
            'Máquinas',
            a.mantenimientos > 0 && `${a.mantenimientos} por hacer`,
          ),
        ],
      },
      {
        nombre: 'Datos de la finca',
        casillas: [
          casilla('/comparar', 'comparar', 'Comparar campañas'),
          casilla('/exportar', 'exportar', 'Exportar'),
          casilla('/ajustes', 'ajustes', 'Ajustes de la finca'),
        ],
      },
      {
        nombre: 'La aplicación',
        casillas: [
          casilla('/ayuda', 'ayuda', 'Ayuda'),
          casilla('/cuenta', 'persona', 'Mi cuenta'),
          casilla('/tiempo/avisos', 'aviso', 'Avisos'),
        ],
      },
    ];
  });
}
