import { Component, computed, inject } from '@angular/core';
import { avisoArticulo, existencias, horasMaquina, vencimiento } from '../calculos/inventario';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { hoy } from '../core/fechas';
import { kwh } from '../core/formato';
import { Precios } from '../core/precios';
import { type Fila, ListaFilas } from '../ui/filas';

@Component({
  selector: 'app-mas',
  imports: [ListaFilas],
  template: `
    <h1>Más</h1>
    @for (g of grupos(); track g.nombre) {
      <h2>{{ g.nombre }}</h2>
      <app-filas [filas]="g.filas" />
    }
  `,
  styles: `
    h2:first-of-type {
      margin-top: 0;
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
    const fila = (
      ruta: string,
      icono: string,
      titulo: string,
      linea: string,
      aviso: string | false | null = null,
    ): Fila => ({ id: ruta, enlace: [ruta], icono, titulo, linea, aviso: aviso || null });
    return [
      {
        nombre: 'Agua y luz',
        filas: [
          fila(
            '/agua',
            'pozo',
            'Agua',
            'Riegos, pozo y contador',
            limite !== null && a.anillos !== null && a.anillos >= limite && 'Pozo bajo',
          ),
          fila(
            '/luz',
            'luz',
            'Precio de la luz',
            precio === undefined ? 'Hoy, mañana y cuándo regar' : `Ahora, ${kwh(precio)}`,
          ),
          fila('/lluvia', 'lluvia', 'Lluvia', 'Día a día y mes a mes'),
        ],
      },
      {
        nombre: 'Cultivo',
        filas: [
          fila('/cosecha', 'cosecha', 'Cosecha', 'Kilos por zona y campaña'),
          fila(
            '/cuaderno',
            'cuaderno',
            'Cuaderno de campo',
            'Tratamientos fitosanitarios',
            a.sinConfirmar > 0 && `${a.sinConfirmar} sin confirmar`,
          ),
          fila('/poda', 'poda', 'Poda', 'Cuándo toca en cada zona'),
        ],
      },
      {
        nombre: 'Dinero y material',
        filas: [
          fila('/cuentas', 'cuentas', 'Cuentas', 'Gastos e ingresos'),
          fila(
            '/inventario',
            'inventario',
            'Inventario',
            'Herramientas y productos',
            a.articulos > 0 && `${a.articulos} por mirar`,
          ),
          fila(
            '/maquinas',
            'tractor',
            'Máquinas',
            'Horas y mantenimiento',
            a.mantenimientos > 0 && `${a.mantenimientos} por hacer`,
          ),
        ],
      },
      {
        nombre: 'Datos',
        filas: [
          fila('/comparar', 'comparar', 'Comparar campañas', 'Cosecha, agua, lluvia y dinero'),
          fila('/exportar', 'exportar', 'Exportar', 'Excel y PDF'),
          fila('/ajustes', 'ajustes', 'Ajustes de la finca', 'Bomba, pozo y campaña'),
        ],
      },
    ];
  });
}
