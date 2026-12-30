import type { Polygon, Position } from 'geojson';
import type { Forma } from './bd-local';

const RADIO_TIERRA = 6378137;
const RAD = Math.PI / 180;

export const partes = (forma: Forma): Position[][][] =>
  forma.type === 'Polygon' ? [forma.coordinates] : forma.coordinates;

/** Une varios polígonos en una sola forma. */
export function unir(poligonos: Polygon[]): Forma {
  return poligonos.length === 1
    ? poligonos[0]
    : { type: 'MultiPolygon', coordinates: poligonos.map((p) => p.coordinates) };
}

/** Superficie en m². Trata el terreno como plano, de sobra exacto al tamaño de una finca. */
export function superficie(forma: Forma): number {
  let total = 0;
  for (const anillos of partes(forma))
    anillos.forEach((anillo, i) => (total += (i ? -1 : 1) * superficieAnillo(anillo)));
  return total;
}

function superficieAnillo(anillo: Position[]): number {
  const [lon0, lat0] = anillo[0];
  const ancho = RADIO_TIERRA * RAD * Math.cos(lat0 * RAD);
  const alto = RADIO_TIERRA * RAD;
  let doble = 0;
  for (let i = 0; i < anillo.length; i++) {
    const [x1, y1] = anillo[i];
    const [x2, y2] = anillo[(i + 1) % anillo.length];
    doble += (x1 - lon0) * (y2 - lat0) - (x2 - lon0) * (y1 - lat0);
  }
  return (Math.abs(doble) / 2) * ancho * alto;
}

function dentro([x, y]: Position, anillo: Position[]): boolean {
  let si = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [anillo[i], anillo[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) si = !si;
  }
  return si;
}

/** Sitios para el rótulo, del mejor al peor: el centro si cae dentro y la mitad de cada lado. */
export function puntosRotulo(forma: Forma): Position[] {
  return partes(forma)
    .map(([anillo]) => anillo)
    .sort((a, b) => superficieAnillo(b) - superficieAnillo(a))
    .flatMap((anillo) => {
      const vertices = anillo.slice(0, -1);
      const media = (k: number) => vertices.reduce((s, v) => s + v[k], 0) / vertices.length;
      const centro = [media(0), media(1)];
      const lados = vertices
        .map((v, i) => ({ a: v, b: anillo[i + 1] }))
        .sort((p, q) => largo(q) - largo(p))
        .map(({ a, b }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      return dentro(centro, anillo) ? [centro, ...lados] : lados;
    });
}

const largo = ({ a, b }: { a: Position; b: Position }) =>
  Math.hypot((a[0] - b[0]) * Math.cos(a[1] * RAD), a[1] - b[1]);

export interface Caja {
  oeste: number;
  sur: number;
  este: number;
  norte: number;
}

export function caja(formas: Forma[]): Caja | null {
  const puntos = formas.flatMap((f) => partes(f).flat(2));
  if (!puntos.length) return null;
  const lon = puntos.map((p) => p[0]);
  const lat = puntos.map((p) => p[1]);
  return {
    oeste: Math.min(...lon),
    sur: Math.min(...lat),
    este: Math.max(...lon),
    norte: Math.max(...lat),
  };
}

/** Por debajo de una hectárea, en m²; por encima, en hectáreas. */
export function textoSuperficie(m2: number): string {
  const n = (v: number, decimales: number) =>
    v.toLocaleString('es-ES', { maximumFractionDigits: decimales, useGrouping: true });
  return m2 < 10000 ? `${n(m2, 0)} m²` : `${n(m2 / 10000, 2)} ha`;
}
