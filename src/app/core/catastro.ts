import type { Polygon, Position } from 'geojson';
import type { Forma } from './bd-local';
import { unir } from './geometria';

export interface ParcelaCatastral {
  referencia: string;
  superficie_m2: number;
  geometria: Forma;
}

/** Deja la referencia en los 14 caracteres que identifican la parcela, o null si no es válida. */
export function limpiarReferencia(texto: string): string | null {
  const limpia = texto.replace(/\s/g, '').toUpperCase();
  return /^[0-9A-Z]{14}([0-9A-Z]{6})?$/.test(limpia) ? limpia.slice(0, 14) : null;
}

/** Pide al Catastro el contorno oficial. Devuelve null si la referencia no existe. */
export async function buscarParcela(referencia: string): Promise<ParcelaCatastral | null> {
  const url = new URL('https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx');
  url.search = new URLSearchParams({
    service: 'wfs',
    version: '2.0.0',
    request: 'GetFeature',
    STOREDQUERIE_ID: 'GetParcel',
    refcat: referencia,
    srsname: 'EPSG:4326',
  }).toString();
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error('El Catastro no responde');
  return leerParcela(await respuesta.text(), referencia);
}

export function leerParcela(xml: string, referencia: string): ParcelaCatastral | null {
  const documento = new DOMParser().parseFromString(xml, 'text/xml');
  const buscar = (en: Document | Element, nombre: string) => [
    ...en.getElementsByTagNameNS('*', nombre),
  ];
  const poligonos = buscar(documento, 'PolygonPatch').map((parche): Polygon => {
    const anillos = [...buscar(parche, 'exterior'), ...buscar(parche, 'interior')];
    return { type: 'Polygon', coordinates: anillos.map((a) => leerAnillo(a)) };
  });
  const superficie_m2 = Number(buscar(documento, 'areaValue')[0]?.textContent);
  if (!poligonos.length || !superficie_m2) return null;
  return { referencia, superficie_m2, geometria: unir(poligonos) };
}

/** El Catastro da latitud y longitud; GeoJSON las quiere al revés. */
function leerAnillo(anillo: Element): Position[] {
  const texto = anillo.getElementsByTagNameNS('*', 'posList')[0]?.textContent ?? '';
  const n = texto.trim().split(/\s+/).map(Number);
  return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i + 1], n[2 * i]]);
}
