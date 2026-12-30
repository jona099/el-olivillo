import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  abrir,
  captura,
  crearZona,
  datos,
  dia,
  elegir,
  guardar,
  movil,
  responder,
  visible,
} from './entorno.mjs';

const ZONA = '40000000-0000-4000-8000-000000000001';
const vivos = (tabla) => [...datos[tabla].values()].filter((f) => !f.borrado_en);

test('agua, luz, cuentas, cosecha y lluvia, también sin cobertura', async () => {
  crearZona({ id: ZONA, nombre: 'Nogales de abajo' });
  const ana = await movil('ana@prueba.test');
  const { p } = ana;
  await p.waitForTimeout(3000); // el service worker termina de guardar la app

  await p.getByRole('link', { name: 'Más' }).click();
  await visible(p.getByText(/^Ahora, 0,/));
  await captura(p, 'mas');

  // Ajustes: el caudal sirve para calcular el agua de cada riego.
  await abrir(p, 'Ajustes de la finca');
  assert.equal(await p.getByLabel('Consumo de la bomba').inputValue(), '0.98');
  await captura(p, 'ajustes');
  await guardar(p, {
    'Consumo de la bomba': '1',
    'Agua que saca la bomba': '3',
    'Pozo bajo a partir de': '6',
  });
  await visible(p.getByText('Guardado'));

  // Luz: las barras son 24 y la hora actual se lee en la gráfica.
  await abrir(p, 'Precio de la luz');
  const precio = (h) => (0.1005 + h * 0.01).toFixed(4).replace('.', ',');
  const hora = new Date().getHours();
  await visible(p.locator('.precio', { hasText: precio(hora) }));
  assert.equal(await p.locator('app-barras .hueco').count(), 24);
  await visible(p.getByText('0,2155', { exact: true })); // la media
  await captura(p, 'luz');
  await p.getByText('Ver en tabla').click();
  await visible(p.getByRole('cell', { name: `${precio(5)} €/kWh` }));

  // Con la red caída los precios siguen ahí.
  await ana.red(false);
  await p.reload();
  await visible(p.locator('.precio'));

  // Riego: se programa sin red para todos los días y se da por hecho.
  await abrir(p, 'Agua');
  await p.getByRole('link', { name: 'Programar riego' }).click();
  await elegir(p, 'Zona', 'Nogales de abajo');
  await p.getByRole('button', { name: 'Guardar', exact: true }).click();
  await visible(p.getByText('Elige al menos un día.'));
  for (const d of ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'])
    await p.getByRole('button', { name: d }).click();
  await p.getByLabel('Empieza').fill('01:30');
  await p.getByLabel('Acaba').fill('03:30');
  await captura(p, 'riego');
  await guardar(p);
  await visible(p.getByText('Hoy', { exact: true }));
  // 2 h a 1 kW: media hora a 0,1105, una a 0,1205 y media a 0,1305.
  await visible(p.getByText(/Nogales de abajo · 0,24\s€ · 6\sm³/).first());
  await captura(p, 'agua');
  await p.getByRole('link', { name: /Apuntar hecho el riego/ }).click();
  await visible(p.getByRole('heading', { name: 'Apuntar labor' }));
  await p.waitForFunction(
    () => document.querySelector('[formcontrolname=coste]')?.value === '0.24',
  );
  assert.equal(await p.getByLabel('Agua (m³)').inputValue(), '6');
  await captura(p, 'riego-hecho');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByText('Hecho', { exact: true }));

  // Pozo, con aviso por nivel bajo.
  await p.getByRole('button', { name: 'Pozo' }).click();
  await p.getByRole('link', { name: 'Apuntar el nivel' }).click();
  await guardar(p, { Fecha: dia(-30), 'Anillos a la vista': '4.5' });
  await p.getByRole('link', { name: 'Apuntar el nivel' }).click();
  await guardar(p, { 'Anillos a la vista': '6' });
  await visible(p.getByText('El pozo está bajo.'));
  await visible(p.getByText(/El agua ha bajado 1,5 anillos/));
  await captura(p, 'pozo');

  // Contador: el consumo sale de restar, y una lectura menor pregunta.
  await p.getByRole('button', { name: 'Contador' }).click();
  await p.getByRole('link', { name: 'Apuntar lectura' }).click();
  await guardar(p, { Fecha: dia(-60), Lectura: '100' });
  await p.getByRole('link', { name: 'Apuntar lectura' }).click();
  await p.getByLabel('Lectura', { exact: true }).fill('90');
  await p.getByRole('button', { name: 'Guardar', exact: true }).click();
  await visible(p.getByText(/marcaba 100 m³, más que ahora/));
  await responder(p, 'Corregir');
  await guardar(p, { Lectura: '160' });
  await visible(p.getByText(/60 m³ gastados desde/));
  await captura(p, 'contador');

  // Cosecha y cuentas: lo cobrado y la luz del riego ya están sumados.
  await abrir(p, 'Cosecha');
  await p.getByRole('link', { name: 'Apuntar cosecha' }).click();
  await elegir(p, 'Zona', 'Nogales de abajo');
  await guardar(p, { Producto: 'Nueces', Cantidad: '250', Cobrado: '500' });
  await visible(p.getByText('250 kg · 2,5 kg/árbol'));
  await captura(p, 'cosecha');
  await abrir(p, 'Cuentas');
  await p.getByRole('link', { name: 'Gasto o ingreso' }).click();
  await elegir(p, 'Categoría', 'Gasoil');
  await guardar(p, { Importe: '80.5' });
  await visible(p.getByText(/419,26/)); // 500 − 80,50 − 0,24
  await captura(p, 'cuentas');

  // Lo escrito sin red se sube al volver, con el pozo y el contador.
  await ana.red(true);
  await visible(p.getByText('Al día'));
  for (const [tabla, n] of Object.entries({
    ajustes: 1,
    riegos_programados: 1,
    labores: 1,
    pozo_lecturas: 2,
    contador_lecturas: 2,
    cosechas: 1,
    movimientos: 1,
  }))
    assert.equal(vivos(tabla).length, n, tabla);
  assert.deepEqual(vivos('riegos_programados')[0].dias, [1, 2, 3, 4, 5, 6, 7]);

  // Lluvia: la estimación se corrige con lo que marcó el pluviómetro.
  await abrir(p, 'Lluvia');
  const estimada = p.getByRole('link', { name: /Estimada/ }).first();
  await visible(estimada);
  await captura(p, 'lluvia');
  await estimada.click();
  assert.equal(await p.getByLabel('Cantidad').inputValue(), '2');
  await guardar(p, { Cantidad: '7.5' });
  await visible(p.getByText('Apuntada'));
  assert.equal((await p.getByText('7,5 mm').count()) > 0, true);

  await abrir(p, 'Comparar campañas');
  await visible(p.getByText('250 kg', { exact: true }));
  assert.ok((await p.getByText('Sin datos').count()) > 0);
  await captura(p, 'comparar');
  assert.deepEqual(ana.errores, []);
});
