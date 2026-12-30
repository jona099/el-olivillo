import { describe, expect, it } from 'vitest';
import type {
  Articulo,
  Cosecha,
  Labor,
  LecturaContador,
  Mantenimiento,
  Maquina,
  Movimiento,
  MovimientoStock,
  PreciosDia,
  RiegoProgramado,
} from '../core/bd-local';
import { aguaEntre, consumos, tocaRegar } from './agua';
import { campanaDe, nombreCampana, rangoCampana } from './campana';
import { apuntes, sumarImporte } from './cuentas';
import { avisoArticulo, existencias, horasMaquina, vencimiento } from './inventario';
import { costeRiego, duracion, leerPrecios, mejorHueco, niveles } from './luz';
import { enEpoca, proximaEpoca } from './poda';

const dia = (fecha: string, precio: (h: number) => number): PreciosDia => ({
  fecha,
  horas: [...Array(24).keys()].map((hora) => ({ hora, precio: precio(hora) })),
});

describe('luz', () => {
  it('lee el archivo de Red Eléctrica en €/kWh y reconoce un día sin publicar', () => {
    const r = leerPrecios('2026-12-30', {
      PVPC: [
        { Hora: '21-22', PCB: '317,15' },
        { Hora: '22-23', PCB: '-1.002,50' },
      ],
    });
    expect(r?.horas).toEqual([
      { hora: 21, precio: 0.31715 },
      { hora: 22, precio: -1.0025 },
    ]);
    expect(leerPrecios('2027-03-01', {})).toBeNull();
  });

  it('separa las 8 horas baratas y las 8 caras', () => {
    const n = niveles(dia('x', (h) => h).horas);
    expect([n[0], n[7], n[8], n[15], n[16], n[23]]).toEqual([
      'barata',
      'barata',
      'normal',
      'normal',
      'cara',
      'cara',
    ]);
  });

  it('busca el hueco más barato, también a caballo de medianoche y sin mirar atrás', () => {
    const dias = [
      dia('2026-12-30', (h) => (h === 3 ? 0 : h === 23 ? 0.1 : 0.3)),
      dia('2026-12-31', (h) => (h === 0 ? 0.1 : 0.3)),
    ];
    expect(mejorHueco(dias, 2, { fecha: '2026-12-30', hora: 10 })).toEqual({
      fecha: '2026-12-30',
      hora: 23,
      medio: 0.1,
    });
    const conHueco = [dias[0], dia('2027-01-01', () => 0)];
    expect(mejorHueco(conHueco, 25, { fecha: '2026-12-30', hora: 0 })).toBeNull();
    expect(mejorHueco([], 2, { fecha: '2026-12-30', hora: 0 })).toBeNull();
  });

  it('cobra cada minuto a su hora y pasa de día', () => {
    const p = new Map([
      ['2026-12-30', dia('2026-12-30', () => 0.2)],
      ['2026-12-31', dia('2026-12-31', () => 0.1)],
    ]);
    expect(costeRiego(p, '2026-12-30', '23:30', 90, 2)).toBeCloseTo(0.2 + 0.2, 10);
    expect(costeRiego(p, '2026-12-31', '23:30', 90, 2)).toBeNull();
    expect(duracion({ desde: '22:00', hasta: '01:30' })).toBe(210);
  });
});

describe('agua', () => {
  const l = (id: string, fecha: string, lectura_m3: number) =>
    ({ id, fecha, lectura_m3 }) as LecturaContador;
  it('resta lecturas en orden y no inventa consumo si cambia el contador', () => {
    const c = consumos([
      l('c', '2026-03-01', 5),
      l('a', '2026-01-01', 100),
      l('b', '2026-02-01', 131),
    ]);
    expect(c.map((x) => x.m3)).toEqual([31, null]);
    expect(aguaEntre(c, { desde: '2026-01-01', hasta: '2026-01-11' })).toBeCloseTo(10);
    expect(aguaEntre(c, { desde: '2025-01-01', hasta: '2027-01-01' })).toBeCloseTo(31);
  });

  it('un riego toca sus días y dentro de sus fechas', () => {
    const r = { activo: true, dias: [3], desde: '2026-12-01', hasta: null } as RiegoProgramado;
    expect(tocaRegar(r, '2026-12-30')).toBe(true);
    expect(tocaRegar(r, '2026-12-31')).toBe(false);
    expect(tocaRegar(r, '2026-11-25')).toBe(false);
    expect(tocaRegar({ ...r, activo: false }, '2026-12-30')).toBe(false);
  });
});

it('la campaña cruza el fin de año', () => {
  expect([campanaDe('2026-09-30', 10), campanaDe('2026-10-01', 10)]).toEqual([2025, 2026]);
  expect(rangoCampana(2026, 10)).toEqual({ desde: '2026-10-01', hasta: '2027-09-30' });
  expect([nombreCampana(2026, 10), nombreCampana(2026, 1), nombreCampana(1999, 10)]).toEqual([
    '2026/27',
    '2026',
    '1999/00',
  ]);
});

it('las cuentas suman labores y ventas una sola vez y sin lo borrado', () => {
  const vivo = { borrado_en: null, zona_id: null };
  const lista = apuntes(
    [
      { ...vivo, id: 'm', tipo: 'gasto', fecha: '2026-12-01', importe: 10.1, categoria: 'gasoil' },
      { ...vivo, id: 'x', tipo: 'gasto', fecha: '2026-12-01', importe: 99, borrado_en: 'z' },
    ] as Movimiento[],
    [
      { ...vivo, id: 'l', tipo: 'riego', fecha: '2026-12-02', coste: 0.2, nota: '' },
      { ...vivo, id: 'n', tipo: 'riego', fecha: '2026-12-02', coste: null, nota: '' },
    ] as Labor[],
    [{ ...vivo, id: 'c', fecha: '2026-12-03', producto: 'Nuez', importe: 50 }] as Cosecha[],
  );
  expect(lista.map((a) => a.id)).toEqual(['c', 'l', 'm']);
  expect([sumarImporte(lista, 'gasto'), sumarImporte(lista, 'ingreso')]).toEqual([10.3, 50]);
});

describe('inventario', () => {
  it('suma entradas y salidas y avisa de lo que falta o caduca', () => {
    const m = [
      { articulo_id: 'a', cantidad: 0.3, borrado_en: null },
      { articulo_id: 'a', cantidad: -0.1, borrado_en: null },
      { articulo_id: 'a', cantidad: 5, borrado_en: 'x' },
    ] as MovimientoStock[];
    expect(existencias(m).get('a')).toBe(0.2);
    const a = { minimo: 1, caducidad: null } as Articulo;
    expect(avisoArticulo(a, 0.2, '2026-12-30')).toBe('Queda poco');
    expect(avisoArticulo(a, 0, '2026-12-30')).toBe('Agotado');
    expect(avisoArticulo({ ...a, caducidad: '2026-12-29' }, 3, '2026-12-30')).toBe('Caducado');
    expect(avisoArticulo({ ...a, caducidad: '2027-01-10' }, 3, '2026-12-30')).toBe('Caduca pronto');
    expect(avisoArticulo({ ...a, minimo: null }, 0, '2026-12-30')).toBeNull();
  });

  it('el mantenimiento vence por meses o por horas, lo que llegue antes', () => {
    const maquina = { id: 'm', horas_iniciales: 100 } as Maquina;
    const labores = [
      { maquina_id: 'm', duracion_min: 90, borrado_en: null },
      { maquina_id: 'otra', duracion_min: 600, borrado_en: null },
    ] as Labor[];
    expect(horasMaquina(maquina, labores)).toBe(101.5);
    const m = {
      cada_meses: 6,
      cada_horas: 50,
      ultima_fecha: '2026-08-31',
      ultimas_horas: 60,
    } as Mantenimiento;
    expect(vencimiento(m, 101.5, '2026-12-30')).toEqual({
      fecha: '2027-02-28',
      horas: 8.5,
      vencido: false,
    });
    expect(vencimiento(m, 110, '2026-12-30').vencido).toBe(true);
    expect(vencimiento(m, 60, '2027-02-28').vencido).toBe(true);
  });
});

it('la época de poda puede pasar por fin de año', () => {
  const p = { mes_inicio: 12, mes_fin: 2 };
  expect([11, 12, 1, 2, 3].map((m) => enEpoca(p, m))).toEqual([false, true, true, true, false]);
  expect(proximaEpoca(p, '2026-12-30')).toBe('2026-12-30');
  expect(proximaEpoca(p, '2026-05-10')).toBe('2026-12-01');
  expect(proximaEpoca({ mes_inicio: 2, mes_fin: 4 }, '2026-12-30')).toBe('2027-02-01');
});
