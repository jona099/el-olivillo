import type { Polygon } from 'geojson';
import { limpiarReferencia, leerParcela } from './catastro';
import { puntosRotulo, superficie, textoSuperficie, unir } from './geometria';
import { teselasDe } from './ortofoto';

// Parcela rústica cualquiera, tal como la devuelve el Catastro (recortado).
const XML = `<?xml version="1.0"?><FeatureCollection xmlns:gml="g" xmlns:cp="c"><cp:areaValue uom="m2">13207</cp:areaValue>
<gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList srsDimension="2">39.748257 -3.931093 39.748342 -3.933687 39.748522 -3.933552 39.748446 -3.931148 39.748445 -3.931096 39.748355 -3.928463 39.748315 -3.927265 39.74827 -3.926149 39.748122 -3.926123 39.748121 -3.926123 39.748092 -3.926118 39.748115 -3.926821 39.748116 -3.926854 39.748169 -3.92846 39.748257 -3.931093</gml:posList></gml:LinearRing></gml:exterior></gml:PolygonPatch></FeatureCollection>`;

describe('geometría y Catastro', () => {
  const parcela = leerParcela(XML, 'X')!;

  it('lee el contorno en el orden de GeoJSON', () => {
    expect(parcela.geometria.type).toBe('Polygon');
    expect((parcela.geometria as Polygon).coordinates[0][0]).toEqual([-3.931093, 39.748257]);
    expect(leerParcela('<ExceptionReport/>', 'X')).toBeNull();
  });

  it('calcula una superficie que cuadra con la oficial', () => {
    expect(Math.abs(superficie(parcela.geometria) / parcela.superficie_m2 - 1)).toBeLessThan(0.01);
  });

  it('suma las partes de una zona partida y descuenta los huecos', () => {
    const p = parcela.geometria as Polygon;
    const una = superficie(p);
    expect(superficie(unir([p, p]))).toBeCloseTo(una * 2);
    expect(superficie({ ...p, coordinates: [p.coordinates[0], p.coordinates[0]] })).toBeCloseTo(0);
  });

  it('no rotula fuera de una zona en forma de L', () => {
    const l = [
      [0, 0],
      [10, 0],
      [10, 1],
      [1, 1],
      [1, 6],
      [0, 6],
      [0, 0],
    ];
    expect(puntosRotulo({ type: 'Polygon', coordinates: [l] })[0]).toEqual([5, 0]);
    const c = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ];
    expect(puntosRotulo({ type: 'Polygon', coordinates: [c] })[0]).toEqual([1, 1]);
  });

  it('escribe superficies y valida referencias', () => {
    expect(textoSuperficie(1060.4)).toBe('1.060 m²');
    expect(textoSuperficie(10219)).toBe('1,02 ha');
    expect(limpiarReferencia(' 45108a02900002 0000 ab')).toBe('45108A02900002');
    expect(limpiarReferencia('45108')).toBeNull();
  });

  it('elige las teselas de la finca sin pasarse del límite', () => {
    const pequena = teselasDe({ oeste: -3.934, sur: 39.748, este: -3.926, norte: 39.7486 });
    expect(pequena.some((t) => t.startsWith('20/'))).toBe(true);
    expect(pequena.length).toBeLessThan(400);
    const enorme = teselasDe({ oeste: -4, sur: 39, este: -3, norte: 40 });
    expect(enorme.length).toBeLessThan(400);
  });
});
