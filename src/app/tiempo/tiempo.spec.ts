import {
  type Prevision,
  UMBRALES_INICIALES,
  alertas,
  centro,
} from '../../../supabase/functions/_shared/tiempo';
import { type Destino, cuerpo, mensajes } from '../../../supabase/functions/avisos/mensajes';
import { nombreDia } from '../core/fechas';

const HOY = '2027-01-10';
const MANANA = '2027-01-11';
const prevision = (min: number[], lluvia: number[], viento: number[]) =>
  ({
    daily: {
      time: [HOY, MANANA, '2027-01-12'],
      temperature_2m_min: min,
      precipitation_sum: lluvia,
      wind_gusts_10m_max: viento,
    },
  }) as unknown as Prevision;
const mala = prevision([-1, -2.3, -4], [12, 0, 0], [10, 55, 10]);
const destino = (cambios: Partial<Destino> = {}): Destino => ({
  usuario_id: 'u',
  parcela_id: 'p',
  nombre: 'El Olivillo',
  config: null,
  recintos: [],
  tareas: [],
  suscripciones: [],
  enviados: [],
  ...cambios,
});

describe('alertas', () => {
  it('avisa en el umbral justo y escribe los números en español', () => {
    const a = alertas(prevision([0, -2.3, 5], [9.9, 10, 0], [39.9, 0, 40]), UMBRALES_INICIALES);
    expect(a.map((x) => `${x.fecha} ${x.texto}`)).toEqual([
      '2027-01-10 Helada, mínima de 0 °C',
      '2027-01-11 Helada, mínima de −2,3 °C',
      '2027-01-11 Lluvia, 10 mm',
      '2027-01-12 Viento, rachas de 40 km/h',
    ]);
  });

  it('un umbral vacío no avisa', () => {
    const u = { helada_c: null, lluvia_mm: null, viento_kmh: null, tareas: true };
    expect(alertas(mala, u)).toEqual([]);
  });

  it('calcula el centro redondeado de varias formas', () => {
    const cuadro = (x: number) => ({
      coordinates: [
        [
          [x, 39.201],
          [x + 0.1, 39.299],
        ],
      ],
    });
    expect(centro([cuadro(-3.4), cuadro(-3.1)])).toEqual({ lat: 39.25, lon: -3.2 });
    expect(centro([])).toBeNull();
  });
});

describe('mensajes', () => {
  it('por la mañana cuenta hoy y mañana, sin la helada que ya ha pasado', () => {
    const [m] = mensajes(destino(), mala, HOY, 8);
    expect(m.texto).toBe(
      'Hoy: Lluvia, 12 mm\nMañana: Helada, mínima de −2,3 °C\nMañana: Viento, rachas de 55 km/h',
    );
  });

  it('por la tarde solo mañana y sin repetir lo enviado', () => {
    const d = destino({ enviados: [`viento/${MANANA}`], tareas: [{ titulo: 'a', fecha: HOY }] });
    const lista = mensajes(d, mala, HOY, 20);
    expect(lista.map((m) => m.claves)).toEqual([[`helada/${MANANA}`]]);
  });

  it('resume las tareas una vez al día', () => {
    const tareas = ['a', 'b', 'c', 'd', 'e', 'f'].map((titulo, i) => ({
      titulo,
      fecha: i ? HOY : '2027-01-05',
    }));
    const [m] = mensajes(destino({ tareas }), null, HOY, 9);
    expect(m.titulo).toBe('6 tareas pendientes');
    expect(m.texto).toBe('a (atrasada)\nb\nc\nd\ne\ny 1 más');
    expect(mensajes(destino({ tareas, enviados: m.claves }), null, HOY, 10)).toEqual([]);
    expect(JSON.parse(cuerpo(m)).notification.data.onActionClick.default.url).toBe('tareas');
  });
});

it('nombra los días', () => {
  expect([HOY, MANANA, '2027-01-12'].map((d) => nombreDia(d, HOY))).toEqual([
    'Hoy',
    'Mañana',
    'Martes 12',
  ]);
});
