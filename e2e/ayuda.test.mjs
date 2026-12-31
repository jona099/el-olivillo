import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrir, captura, movil, pagina, responder, visible } from './entorno.mjs';

test('los consejos salen una vez, la ayuda es la de cada pantalla y el panel busca', async () => {
  const { p, errores } = await movil('ana@prueba.test');
  const consejo = p.getByRole('complementary', { name: 'Consejo' });
  await visible(consejo);
  await captura(p, 'inicio');
  await consejo.getByRole('button', { name: 'Entendido' }).click();
  await consejo.waitFor({ state: 'detached' });
  await p.reload();
  await visible(p.getByRole('heading', { name: 'Labores' }));
  assert.equal(await consejo.count(), 0);

  await abrir(p, 'Agua');
  await p.getByRole('button', { name: 'Ayuda de esta pantalla' }).click();
  const hoja = p.getByRole('dialog', { name: 'Medir el pozo y el contador' });
  await visible(hoja);
  await captura(p, 'ayuda-rapida');
  await hoja.getByRole('link', { name: 'Ver toda la ayuda' }).click();
  await visible(p.getByRole('heading', { name: 'Ayuda', level: 1 }));
  await visible(p.getByText(/Llevas 0 de 6/));
  await captura(p, 'ayuda');
  // Sin fijarse en tildes ni mayúsculas.
  await p.getByLabel('¿Qué quieres hacer?').fill('CONTRASENA');
  await p.getByText('Mi cuenta, contraseña y versiones').click();
  await p.getByRole('link', { name: 'Abrir mi cuenta' }).click();
  await visible(p.getByRole('heading', { name: 'Mi cuenta' }));
  assert.deepEqual(errores, []);
});

test('al publicar una versión nueva sale la ventana y recarga, sin cortar lo que se escribe', async () => {
  const { p, errores } = await movil('ana@prueba.test');
  await abrir(p, 'Mi cuenta');
  await p.getByRole('button', { name: 'Buscar actualización' }).click();
  await visible(p.getByText('Ya tienes la última versión'));

  // Con algo a medio escribir, espera a que se salga de la pantalla.
  await p.getByRole('navigation').getByRole('link', { name: 'Tareas' }).click();
  await p.getByRole('link', { name: 'Nueva tarea' }).click();
  await p.getByLabel('Qué hay que hacer').fill('Podar');
  pagina.estado.publicada = { version: '9.9', novedades: ['Una novedad de prueba'] };
  const ventana = p.getByRole('dialog', { name: 'Hay una versión nueva' });
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForTimeout(4000);
  assert.equal(await ventana.count(), 0);
  await p.getByRole('button', { name: 'Volver' }).click();
  await responder(p, 'Salir');
  await visible(ventana);
  await visible(ventana.getByText('Una novedad de prueba'));
  await captura(p, 'version');

  // «Ahora no» la aparta, pero se puede volver a abrir desde Mi cuenta.
  await ventana.getByRole('button', { name: 'Ahora no' }).click();
  await ventana.waitFor({ state: 'hidden' });
  await abrir(p, 'Mi cuenta');
  await p.getByRole('button', { name: 'Ver la versión nueva' }).click();
  const recarga = p.waitForEvent('load');
  await ventana.getByRole('button', { name: 'Recargar' }).click();
  await recarga;
  await p.getByRole('button', { name: 'Buscar actualización' }).click();
  await visible(p.getByText('Ya tienes la última versión'));
  assert.deepEqual(errores, []);
});
