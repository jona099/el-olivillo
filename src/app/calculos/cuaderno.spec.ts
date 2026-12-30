import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { BdLocal, type Cosecha, type Tratamiento, type Zona } from '../core/bd-local';
import { hojas } from '../informes/hojas';
import { balance } from './comparar';
import { confirmar, enPlazo, estados } from './cuaderno';
import { existencias } from './inventario';
import { lluviaPorDia, sumarLluvia } from './lluvia';

const t = (cambios: Partial<Tratamiento> = {}): Tratamiento => ({
  id: 't1',
  parcela_id: 'p',
  creado_en: '2026-12-01T10:00:00Z',
  borrado_en: null,
  fecha: '2026-12-01',
  hora: null,
  zona_id: 'z',
  superficie_ha: 1,
  cultivo: 'Nogal',
  codigo_eppo: '',
  bbch: '',
  plaga: 'Bacteriosis',
  articulo_id: 'a',
  producto: 'Cobre',
  n_registro: 'ES-1',
  dosis: 2,
  dosis_unidad: 'kg/ha',
  cantidad: 2,
  caldo_l: null,
  aplicador: 'Ana',
  carne: '',
  equipo: '',
  plazo_dias: 15,
  eficacia: null,
  nota: '',
  confirmado_en: null,
  rectifica_id: null,
  motivo: '',
  anula: false,
  ...cambios,
});

let bd: BdLocal;
beforeEach(() => (bd = new BdLocal('prueba-cuaderno')));
afterEach(() => bd.delete());

const quedan = async () => existencias(await bd.stock_movimientos.toArray()).get('a') ?? 0;

it('confirmar descuenta una vez; rectificar corrige y anular devuelve', async () => {
  await confirmar(bd, t());
  await confirmar(bd, t());
  expect(await quedan()).toBe(-2);

  await confirmar(bd, t({ id: 't2', cantidad: 3, rectifica_id: 't1', motivo: 'Otra dosis' }));
  expect(await quedan()).toBe(-3);
  let todos = await bd.tratamientos.toArray();
  expect([...estados(todos).values()]).toEqual(['Rectificado', 'Vigente']);
  expect(enPlazo(todos, '2026-12-10').map((x) => x.id)).toEqual(['t2']);
  expect(enPlazo(todos, '2026-12-16')).toEqual([]);

  await confirmar(bd, t({ id: 't3', rectifica_id: 't2', motivo: 'No se hizo', anula: true }));
  expect(await quedan()).toBe(0);
  todos = await bd.tratamientos.toArray();
  expect([...estados(todos).values()]).toEqual(['Rectificado', 'Anulado', 'Anulación']);
  expect(enPlazo(todos, '2026-12-10')).toEqual([]);

  // El cuaderno los enseña todos, sin los que están a medias.
  await bd.tratamientos.put(t({ id: 't4' }));
  const [hoja] = await hojas(bd, 'cuaderno', {
    desde: '2026-10-01',
    hasta: '2027-09-30',
    zona: null,
  });
  expect(hoja.filas.map((f) => f[19])).toEqual(['Rectificado', 'Anulado', 'Anulación']);
  expect(hoja.filas.every((f) => f.length === hoja.columnas.length)).toBe(true);
  const fuera = await hojas(bd, 'cuaderno', {
    desde: '2027-10-01',
    hasta: '2028-09-30',
    zona: null,
  });
  expect(fuera[0].filas).toEqual([]);
});

it('un tratamiento sin confirmar no corrige a nadie', () => {
  const lista = [t({ confirmado_en: 'x' }), t({ id: 't2', rectifica_id: 't1' })];
  expect([...estados(lista).values()]).toEqual(['Vigente', 'Sin confirmar']);
});

it('la lluvia apuntada sustituye a la estimada, también cuando es cero', () => {
  const base = { parcela_id: 'p', creado_en: '', borrado_en: null, nota: '' };
  const dias = lluviaPorDia(
    [
      { ...base, id: 'l', fecha: '2026-12-01', mm: 0 },
      { ...base, id: 'm', fecha: '2026-12-02', mm: 9, borrado_en: 'x' },
    ],
    [
      { fecha: '2026-12-01', mm: 4 },
      { fecha: '2026-12-02', mm: 1.5 },
    ],
  );
  expect(sumarLluvia(dias)).toBe(1.5);
});

it('compara campañas y distingue cero de no saber', () => {
  const cosecha = (cambios: Partial<Cosecha>) =>
    ({ borrado_en: null, fecha: '2026-11-01', zona_id: 'z', kilos: 100, ...cambios }) as Cosecha;
  const zonas = [
    { id: 'z', superficie_m2: 5000, arboles: 50 },
    { id: 'y', superficie_m2: 5000, arboles: null },
  ] as Zona[];
  const datos = {
    zonas,
    cosechas: [cosecha({}), cosecha({ zona_id: 'y' }), cosecha({ zona_id: null })],
    consumos: [],
    lluvia: [],
    apuntes: [],
  };
  const b = balance(datos, 2026, 10);
  expect([b.kilos, b.kgArbol, b.kgHa]).toEqual([300, 2, 200]);
  expect([b.agua, b.lluvia, b.resultado]).toEqual([null, null, null]);
  expect(balance(datos, 2025, 10).kilos).toBeNull();
});
