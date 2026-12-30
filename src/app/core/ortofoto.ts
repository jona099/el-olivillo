import type { BdLocal } from './bd-local';
import type { Caja } from './geometria';

export const ZOOM_MAXIMO = 20;
const ZOOM_MINIMO = 14;
const LIMITE = 400;
/** Unos 60 m alrededor de la finca. */
const MARGEN = 0.0006;

export const urlTesela = (clave: string) => {
  const [z, x, y] = clave.split('/');
  return (
    'https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0' +
    '&layer=OI.OrthoimageCoverage&style=default&format=image/jpeg' +
    `&tilematrixset=GoogleMapsCompatible&tilematrix=${z}&tilerow=${y}&tilecol=${x}`
  );
};

/** Teselas (zoom/x/y) que cubren la finca, de menos a más detalle, sin pasar del límite. */
export function teselasDe(caja: Caja): string[] {
  const claves: string[] = [];
  for (let z = ZOOM_MINIMO; z <= ZOOM_MAXIMO; z++) {
    const n = 2 ** z;
    const x = (lon: number) => Math.floor(((lon + 180) / 360) * n);
    const y = (lat: number) =>
      Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
    const [x0, x1] = [x(caja.oeste - MARGEN), x(caja.este + MARGEN)];
    const [y0, y1] = [y(caja.norte + MARGEN), y(caja.sur - MARGEN)];
    if (claves.length + (x1 - x0 + 1) * (y1 - y0 + 1) >= LIMITE) break;
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) claves.push(`${z}/${i}/${j}`);
  }
  return claves;
}

async function descargar(clave: string): Promise<Blob> {
  const r = await fetch(urlTesela(clave));
  if (!r.ok) throw new Error(`Ortofoto: ${r.status}`);
  return r.blob();
}

/** La tesela guardada en el móvil o, si no está, la de internet. */
export async function tesela(bd: BdLocal, clave: string): Promise<Blob> {
  return (await bd.teselas.get(clave))?.blob ?? descargar(clave);
}

/** Guarda la ortofoto de la finca para verla sin red. Se puede repetir: solo baja lo que falta. */
export async function guardarOrtofoto(bd: BdLocal, caja: Caja): Promise<void> {
  const claves = teselasDe(caja);
  const guardadas = new Set(await bd.teselas.toCollection().primaryKeys());
  const faltan = claves.filter((c) => !guardadas.has(c));
  const trabajar = async () => {
    for (let clave = faltan.shift(); clave; clave = faltan.shift())
      await bd.teselas.put({ clave, blob: await descargar(clave) });
  };
  await Promise.all([1, 2, 3, 4].map(trabajar));
}
