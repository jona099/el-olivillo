import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datos, movil, visible } from './entorno.mjs';

test('contorno del Catastro, zona dibujada, labor en la zona y plano sin red', async () => {
  const { p, red, errores } = await movil('ana@prueba.test');
  const captura = async (n) => {
    if (!process.env.CAPTURAS) return;
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${process.env.CAPTURAS}/${n}.png` });
  };
  await p.getByRole('link', { name: 'Plano' }).click();
  await visible(p.getByText('Empieza por el contorno de la finca.'));
  await p.getByRole('link', { name: 'Contorno' }).click();
  await p.getByLabel('Referencia catastral').fill('mal');
  await p.getByRole('button', { name: 'Añadir parcela' }).click();
  await visible(p.getByText('La referencia debe tener 14 o 20 letras y números.'));
  await p.getByLabel('Referencia catastral').fill('99999a00100001');
  await p.getByRole('button', { name: 'Añadir parcela' }).click();
  await visible(p.getByText('99999A00100001'));
  await p.getByRole('link', { name: 'Volver' }).click();
  await visible(p.getByText('Finca: 9.600 m².'));

  // Dibujar un rectángulo tocando sus esquinas.
  await p.getByRole('link', { name: 'Añadir zona' }).click();
  await visible(p.getByText('Toca cada esquina en el mapa'));
  await p.waitForTimeout(800);
  const m = await p.locator('.lienzo').boundingBox();
  const [x, y] = [m.x + m.width / 2, m.y + m.height / 2];
  const esquinas = [
    [-60, -60],
    [60, -60],
    [60, 60],
    [-60, 60],
    [-60, -60],
  ];
  for (const [dx, dy] of esquinas) {
    await p.mouse.click(x + dx, y + dy);
    await p.waitForTimeout(350);
  }
  await visible(p.getByText(/Superficie: .*Arrastra las esquinas/));
  assert.ok(await p.locator('.marker-icon').count());
  await captura('dibujar');
  await p.getByRole('button', { name: 'Guardar forma' }).click();
  await p.getByLabel('Nombre').fill('Huerta');
  await p.getByRole('combobox', { name: 'Tipo' }).click();
  await p.getByRole('option', { name: 'Huerta' }).click();
  await p.getByLabel('Número de árboles').fill('12');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByRole('link', { name: /Huerta/ }));
  await visible(p.getByText('Al día'));
  const [zona] = [...datos.zonas.values()];
  assert.equal(zona.arboles, 12);
  assert.equal(zona.geometria.type, 'Polygon');
  assert.ok(zona.superficie_m2 > 100, String(zona.superficie_m2));

  // Cambiar la forma añadiendo una segunda parte.
  await p.getByRole('link', { name: /Huerta/ }).click();
  await p.getByRole('link', { name: 'Cambiar la forma' }).click();
  await p.getByRole('button', { name: 'Añadir otra parte' }).click();
  await visible(p.getByText('Toca cada esquina en el mapa'));
  assert.ok(await p.getByRole('button', { name: 'Guardar forma' }).isDisabled());
  await p.waitForTimeout(500);
  const m2 = await p.locator('.lienzo').boundingBox();
  for (const [dx, dy] of [
    [-150, 100],
    [-90, 100],
    [-90, 150],
    [-150, 100],
  ]) {
    await p.mouse.click(m2.x + m2.width / 2 + dx, m2.y + m2.height / 2 + dy);
    await p.waitForTimeout(350);
  }
  await p.getByRole('button', { name: 'Guardar forma' }).click();
  await visible(p.getByRole('heading', { name: 'Historial' }));
  await visible(p.getByText('Al día'));
  const partida = datos.zonas.get(zona.id);
  assert.equal(partida.geometria.type, 'MultiPolygon');
  assert.equal(partida.geometria.coordinates.length, 2);
  assert.ok(partida.superficie_m2 > zona.superficie_m2);

  // La ortofoto queda guardada; a partir de aquí, sin red.
  await p.waitForTimeout(2500);
  await red(false);
  await p.getByRole('link', { name: 'Apuntar labor aquí' }).click();
  await p.getByRole('combobox', { name: 'Tipo' }).click();
  await p.getByRole('option', { name: 'Riego' }).click();
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByRole('link', { name: /Riego/ }));
  await captura('ficha');

  await p.getByRole('link', { name: 'Volver' }).click();
  await visible(p.getByRole('heading', { name: 'Plano' }));
  await p.reload();
  await visible(p.locator('.nombre-zona', { hasText: 'Huerta' }));
  await p.waitForFunction(() => {
    const t = [...document.querySelectorAll('.leaflet-tile')];
    return t.length > 0 && t.every((i) => i.complete && i.naturalWidth > 0);
  });
  await captura('plano');

  await red(true);
  await visible(p.getByText('Al día'));
  assert.equal([...datos.labores.values()][0].zona_id, zona.id);
  assert.deepEqual(errores, []);
});
