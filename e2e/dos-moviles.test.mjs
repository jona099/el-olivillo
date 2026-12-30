import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FOTO,
  archivos,
  atender,
  datos,
  movil,
  navegador,
  pagina,
  responder,
  visible,
} from './entorno.mjs';

test('rechaza una contraseña incorrecta', async () => {
  const p = await navegador.newPage();
  await p.route('https://*.supabase.co/**', (r) => {
    const { json, status } =
      r.request().method() === 'OPTIONS' ? { status: 200 } : atender(r.request());
    return r.fulfill({
      status,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers':
          '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version',
      },
      contentType: 'application/json',
      body: JSON.stringify(json ?? {}),
    });
  });
  await p.goto(pagina.url);
  await p.getByLabel('Email').fill('ana@prueba.test');
  await p.getByLabel('Contraseña', { exact: true }).fill('otra');
  await p.getByRole('button', { name: 'Entrar' }).click();
  await visible(p.getByText('El email o la contraseña no son correctos.'));
  await p.close();
});

test('una labor con foto hecha sin red llega una sola vez al otro móvil', async () => {
  const [ana, luis] = await Promise.all([movil('ana@prueba.test'), movil('luis@prueba.test')]);
  await ana.p.waitForTimeout(3000); // el service worker termina de guardar la app
  await ana.red(false);

  await ana.p.getByRole('link', { name: 'Apuntar' }).click();
  await ana.p.getByRole('combobox', { name: 'Tipo' }).click();
  await ana.p.getByRole('option', { name: 'Tractor' }).click();
  await ana.p.getByLabel('Nota').fill('Rotavator en el olivar');
  await ana.p
    .locator('input[type=file]')
    .setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: FOTO });
  await visible(ana.p.getByAltText('Foto nueva'));
  if (process.env.CAPTURAS) await ana.p.screenshot({ path: `${process.env.CAPTURAS}/editar.png` });
  await ana.p.getByRole('button', { name: 'Guardar' }).click();
  await visible(ana.p.getByText('Sin conexión, 2 pendientes'));

  // Cerrar y volver a abrir la app sin red no pierde nada.
  await ana.p.reload();
  await visible(ana.p.getByText('Rotavator en el olivar'));
  await visible(ana.p.getByText('Sin conexión, 2 pendientes'));
  assert.equal(datos.labores.size, 0);

  await ana.red(true);
  await visible(ana.p.getByText('Al día'));
  assert.equal(datos.labores.size, 1);
  assert.equal(datos.fotos.size, 1);
  assert.equal(archivos.size, 1);

  await luis.p.getByRole('link', { name: /Al día/ }).click();
  await luis.p.getByRole('button', { name: 'Sincronizar ahora' }).click();
  await luis.p.getByRole('link', { name: 'Volver' }).click();
  await visible(luis.p.getByText('Rotavator en el olivar'));
  assert.equal(await luis.p.getByText('Rotavator en el olivar').count(), 1);
  if (process.env.CAPTURAS) await luis.p.screenshot({ path: `${process.env.CAPTURAS}/lista.png` });
  await luis.p.getByText('Rotavator en el olivar').click();
  await visible(luis.p.getByAltText('Foto de la labor'));
  await visible(luis.p.getByText('Apuntada por Ana'));

  // Borrar y deshacer.
  await luis.p.getByRole('button', { name: 'Borrar labor' }).click();
  await responder(luis.p, 'Cancelar');
  await luis.p.getByRole('button', { name: 'Borrar labor' }).click();
  if (process.env.CAPTURAS) {
    await luis.p.waitForTimeout(500);
    await luis.p.screenshot({ path: `${process.env.CAPTURAS}/confirmar.png` });
  }
  await responder(luis.p, 'Borrar');
  await visible(luis.p.getByText('Todavía no hay labores apuntadas.'));
  await luis.p.getByRole('button', { name: 'Deshacer' }).click();
  await visible(luis.p.getByText('Rotavator en el olivar'));

  // Salir borra los datos del móvil y pide entrar otra vez.
  await visible(luis.p.getByText('Al día'));
  await luis.p.getByRole('link', { name: /Al día/ }).click();
  if (process.env.CAPTURAS)
    await luis.p.screenshot({ path: `${process.env.CAPTURAS}/cuenta.png`, fullPage: true });
  await luis.p.getByRole('button', { name: 'Cerrar sesión' }).click();
  await responder(luis.p, 'Cerrar sesión');
  await visible(luis.p.getByRole('button', { name: 'Entrar' }));
  const bases = await luis.p.evaluate(async () => (await indexedDB.databases()).map((b) => b.name));
  assert.ok(!bases.some((b) => b.startsWith('olivillo-')), bases.join());

  // Al entrar otra vez, mientras se descarga se ve el esqueleto y no un «no hay nada».
  let soltar;
  const parada = new Promise((r) => (soltar = r));
  await luis.p.context().route('https://*.supabase.co/rest/**', async (r) => {
    await parada;
    await r.fallback();
  });
  await luis.p.getByLabel('Email').fill('luis@prueba.test');
  await luis.p.getByLabel('Contraseña', { exact: true }).fill('clave-de-prueba');
  await luis.p.getByRole('button', { name: 'Entrar' }).click();
  await visible(luis.p.locator('app-esqueleto'));
  await luis.p.waitForTimeout(700);
  assert.equal(await luis.p.locator('app-vacio').count(), 0);
  if (process.env.CAPTURAS)
    await luis.p.screenshot({ path: `${process.env.CAPTURAS}/esqueleto.png` });
  soltar();
  await visible(luis.p.getByText('Rotavator en el olivar'));

  assert.deepEqual([...ana.errores, ...luis.errores], []);
});
