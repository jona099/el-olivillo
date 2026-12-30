import { consumos } from '../calculos/agua';
import { dentro } from '../calculos/campana';
import { estados, finPlazo } from '../calculos/cuaderno';
import { apuntes } from '../calculos/cuentas';
import { existencias, horasMaquina, vencimiento } from '../calculos/inventario';
import type { BdLocal } from '../core/bd-local';
import { hoy } from '../core/fechas';
import { TIPOS_ARTICULO, TIPOS_MAQUINA } from '../fichas/fichas';
import { tituloLabor } from '../labores/tipos';

export type Celda = string | number | null;

export interface Columna {
  titulo: string;
  tipo?: 'texto' | 'fecha' | 'numero' | 'euros';
  /** En letras, para la hoja de cálculo; en el PDF marca las proporciones. */
  ancho: number;
}

export interface Hoja {
  nombre: string;
  columnas: Columna[];
  filas: Celda[][];
}

export interface Filtro {
  desde: string;
  hasta: string;
  /** Null: todas. */
  zona: string | null;
}

const c = (titulo: string, ancho: number, tipo: Columna['tipo'] = 'texto'): Columna => ({
  titulo,
  ancho,
  tipo,
});

export const CONJUNTOS = {
  labores: 'Labores',
  cuentas: 'Cuentas',
  cosecha: 'Cosecha',
  agua: 'Agua y lluvia',
  inventario: 'Inventario y máquinas',
  cuaderno: 'Cuaderno de campo',
} as const;
export type Conjunto = keyof typeof CONJUNTOS;

/** Las hojas de un conjunto de datos, ya filtradas y ordenadas por fecha. */
export async function hojas(bd: BdLocal, que: Conjunto, f: Filtro): Promise<Hoja[]> {
  const zonas = new Map((await bd.zonas.toArray()).map((z) => [z.id, z.nombre]));
  const zona = (id: string | null | undefined) => (id ? (zonas.get(id) ?? '') : 'Toda la finca');
  const vale = (x: { fecha: string; borrado_en?: string | null; zona_id?: string | null }) =>
    !x.borrado_en && dentro(x.fecha, f) && (!f.zona || x.zona_id === f.zona);
  const porFecha = (a: { fecha: string }, b: { fecha: string }) => a.fecha.localeCompare(b.fecha);

  switch (que) {
    case 'labores': {
      const maquinas = new Map((await bd.maquinas.toArray()).map((m) => [m.id, m.nombre]));
      return [
        {
          nombre: 'Labores',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Labor', 24),
            c('Zona', 20),
            c('Horas', 9, 'numero'),
            c('Máquina', 18),
            c('Agua (m³)', 11, 'numero'),
            c('Coste', 12, 'euros'),
            c('Nota', 44),
          ],
          filas: (await bd.labores.toArray())
            .filter(vale)
            .sort(porFecha)
            .map((l) => [
              l.fecha,
              tituloLabor(l),
              zona(l.zona_id),
              l.duracion_min ? Math.round((l.duracion_min / 60) * 100) / 100 : null,
              maquinas.get(l.maquina_id ?? '') ?? '',
              l.agua_m3 ?? null,
              l.coste ?? null,
              l.nota,
            ]),
        },
      ];
    }
    case 'cuentas':
      return [
        {
          nombre: 'Cuentas',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Concepto', 38),
            c('Categoría', 24),
            c('Zona', 20),
            c('Gasto', 12, 'euros'),
            c('Ingreso', 12, 'euros'),
          ],
          filas: apuntes(
            await bd.movimientos.toArray(),
            await bd.labores.toArray(),
            await bd.cosechas.toArray(),
          )
            .filter(vale)
            .reverse()
            .map((a) => [
              a.fecha,
              a.concepto || a.categoria,
              a.categoria,
              zona(a.zona_id),
              a.tipo === 'gasto' ? a.importe : null,
              a.tipo === 'ingreso' ? a.importe : null,
            ]),
        },
      ];
    case 'cosecha':
      return [
        {
          nombre: 'Cosecha',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Producto', 20),
            c('Zona', 20),
            c('Kilos', 11, 'numero'),
            c('Rendimiento (%)', 16, 'numero'),
            c('Destino', 22),
            c('Cobrado', 12, 'euros'),
            c('Nota', 34),
          ],
          filas: (await bd.cosechas.toArray())
            .filter(vale)
            .sort(porFecha)
            .map((x) => [
              x.fecha,
              x.producto,
              zona(x.zona_id),
              x.kilos,
              x.rendimiento,
              x.destino,
              x.importe,
              x.nota,
            ]),
        },
      ];
    case 'agua': {
      const lecturas = (await bd.contador_lecturas.toArray()).filter((l) => !l.borrado_en);
      const gastado = new Map(consumos(lecturas).map((x) => [x.id, x.m3]));
      const enFecha = (x: { fecha: string; borrado_en: string | null }) =>
        !x.borrado_en && dentro(x.fecha, f);
      return [
        {
          nombre: 'Riegos',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Hora', 8),
            c('Zona', 22),
            c('Horas', 9, 'numero'),
            c('Agua (m³)', 11, 'numero'),
            c('Luz', 12, 'euros'),
            c('Nota', 34),
          ],
          filas: (await bd.labores.toArray())
            .filter((l) => l.tipo === 'riego' && vale(l))
            .sort(porFecha)
            .map((l) => [
              l.fecha,
              l.hora ?? '',
              zona(l.zona_id),
              l.duracion_min ? Math.round((l.duracion_min / 60) * 100) / 100 : null,
              l.agua_m3 ?? null,
              l.coste ?? null,
              l.nota,
            ]),
        },
        {
          nombre: 'Contador',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Lectura (m³)', 14, 'numero'),
            c('Gastado (m³)', 14, 'numero'),
            c('Nota', 34),
          ],
          filas: lecturas
            .filter(enFecha)
            .sort(porFecha)
            .map((l) => [l.fecha, l.lectura_m3, gastado.get(l.id) ?? null, l.nota]),
        },
        {
          nombre: 'Pozo',
          columnas: [c('Fecha', 12, 'fecha'), c('Anillos a la vista', 18, 'numero'), c('Nota', 34)],
          filas: (await bd.pozo_lecturas.toArray())
            .filter(enFecha)
            .sort(porFecha)
            .map((p) => [p.fecha, p.anillos, p.nota]),
        },
        {
          nombre: 'Lluvia apuntada',
          columnas: [c('Fecha', 12, 'fecha'), c('Lluvia (mm)', 14, 'numero'), c('Nota', 34)],
          filas: (await bd.lluvia.toArray())
            .filter(enFecha)
            .sort(porFecha)
            .map((l) => [l.fecha, l.mm, l.nota]),
        },
      ];
    }
    case 'inventario': {
      const quedan = existencias(await bd.stock_movimientos.toArray());
      const labores = await bd.labores.toArray();
      const maquinas = (await bd.maquinas.toArray()).filter((m) => !m.borrado_en);
      return [
        {
          nombre: 'Inventario',
          columnas: [
            c('Artículo', 28),
            c('Tipo', 18),
            c('Quedan', 11, 'numero'),
            c('Unidad', 9),
            c('Mínimo', 10, 'numero'),
            c('Caducidad', 12, 'fecha'),
            c('Nº de registro', 16),
            c('Dónde está', 24),
          ],
          filas: (await bd.articulos.toArray())
            .filter((a) => !a.borrado_en)
            .sort((a, b) => a.nombre.localeCompare(b.nombre))
            .map((a) => [
              a.nombre,
              TIPOS_ARTICULO[a.tipo],
              quedan.get(a.id) ?? 0,
              a.unidad,
              a.minimo,
              a.caducidad,
              a.n_registro,
              a.ubicacion,
            ]),
        },
        {
          nombre: 'Máquinas',
          columnas: [
            c('Máquina', 24),
            c('Tipo', 16),
            c('Horas', 10, 'numero'),
            c('Mantenimiento', 28),
            c('Última vez', 12, 'fecha'),
            c('Toca el', 12, 'fecha'),
            c('Quedan (h)', 12, 'numero'),
          ],
          filas: await Promise.all(
            maquinas.map(async (m) => {
              const horas = horasMaquina(m, labores);
              const suyos = (await bd.mantenimientos.where('maquina_id').equals(m.id).toArray())
                .filter((x) => !x.borrado_en)
                .map((x) => {
                  const v = vencimiento(x, horas, hoy());
                  return [x.nombre, x.ultima_fecha, v.fecha, v.horas] as Celda[];
                });
              return (suyos.length ? suyos : [['', null, null, null]]).map((x) => [
                m.nombre,
                TIPOS_MAQUINA[m.tipo],
                horas,
                ...x,
              ]);
            }),
          ).then((x) => x.flat()),
        },
      ];
    }
    case 'cuaderno': {
      const todos = await bd.tratamientos.toArray();
      const estado = estados(todos);
      return [
        {
          nombre: 'Tratamientos',
          columnas: [
            c('Fecha', 12, 'fecha'),
            c('Hora', 8),
            c('Zona', 16),
            c('Sup. (ha)', 9, 'numero'),
            c('Cultivo', 14),
            c('EPPO', 8),
            c('BBCH', 7),
            c('Plaga', 18),
            c('Producto', 18),
            c('Nº registro', 12),
            c('Dosis', 8, 'numero'),
            c('Unidad', 8),
            c('Gastado', 9, 'numero'),
            c('Caldo (l)', 9, 'numero'),
            c('Aplicador', 16),
            c('Carné', 12),
            c('Equipo', 14),
            c('Cosechar desde', 12, 'fecha'),
            c('Eficacia', 9),
            c('Estado', 12),
            c('Observaciones', 24),
          ],
          filas: todos
            .filter((t) => vale(t) && t.confirmado_en)
            .sort((a, b) => porFecha(a, b) || a.confirmado_en!.localeCompare(b.confirmado_en!))
            .map((t) => [
              t.fecha,
              t.hora ?? '',
              zona(t.zona_id),
              t.superficie_ha,
              t.cultivo,
              t.codigo_eppo,
              t.bbch,
              t.plaga,
              t.producto,
              t.n_registro,
              t.dosis,
              t.dosis_unidad,
              t.cantidad,
              t.caldo_l,
              t.aplicador,
              t.carne,
              t.equipo,
              t.anula ? null : finPlazo(t),
              t.eficacia ?? '',
              estado.get(t.id) ?? '',
              [t.motivo, t.nota].filter(Boolean).join('. '),
            ]),
        },
      ];
    }
  }
}
