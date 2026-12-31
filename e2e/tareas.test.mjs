import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datos, elegir, movil, responder, visible } from './entorno.mjs';

const captura = async (p, nombre) => {
  if (!process.env.CAPTURAS) return;
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` });
};
const sincronizar = async (p) => {
  await p.getByRole('link', { name: /Al día/ }).click();
  await p.getByRole('button', { name: 'Sincronizar ahora' }).click();
  await p.waitForTimeout(1000);
  await p.getByRole('link', { name: 'Tareas' }).click();
};

test('desbrozar cada 3 meses se completa sin red en dos móviles y queda una sola vez', async () => {
  const [ana, luis] = await Promise.all([movil('ana@prueba.test'), movil('luis@prueba.test')]);
  await ana.p.waitForTimeout(3000); // el service worker termina de guardar la app
  await ana.red(false);

  await ana.p.getByRole('link', { name: 'Tareas' }).click();
  await visible(ana.p.getByText('Todavía no hay tareas.'));
  await ana.p.getByRole('link', { name: 'Nueva tarea' }).click();
  await ana.p.getByLabel('Qué hay que hacer').fill('Desbrozar');
  await ana.p.getByLabel('Próxima fecha').fill('2027-01-15');
  await elegir(ana.p, 'Al completarla, apuntar labor', 'Tractor');
  await ana.p.getByRole('switch', { name: 'Se repite' }).click();
  await ana.p.getByLabel('Cada', { exact: true }).fill('3');
  await captura(ana.p, 'tarea');
  await ana.p.getByRole('button', { name: 'Guardar' }).click();
  await visible(ana.p.getByText('15 ene 2027 · cada 3 meses'));
  await ana.red(true);
  await visible(ana.p.getByText('Al día'));
  await sincronizar(luis.p);
  await visible(luis.p.getByText('Desbrozar'));

  // Los dos la completan sin cobertura; con deshacer de por medio en uno.
  await Promise.all([ana.red(false), luis.red(false)]);
  await ana.p.getByRole('button', { name: 'Completar Desbrozar' }).click();
  await visible(ana.p.getByText('Hecha. La próxima, el 15 abr 2027'));
  await ana.p.getByRole('button', { name: 'Deshacer' }).click();
  await visible(ana.p.getByText('15 ene 2027 · cada 3 meses'));
  for (const { p } of [ana, luis]) {
    await p.getByRole('button', { name: 'Completar Desbrozar' }).click();
    await visible(p.getByText('15 abr 2027 · cada 3 meses'));
  }
  await captura(ana.p, 'tareas');
  for (const m of [ana, luis]) {
    await m.red(true);
    await visible(m.p.getByText('Al día'));
  }
  assert.equal([...datos.tareas.values()][0].fecha, '2027-04-15');
  assert.equal(datos.tareas_hechas.size, 1);
  assert.equal([...datos.labores.values()].filter((l) => !l.borrado_en).length, 1);

  // La labor se completa con apero, horas y coste.
  await ana.p.getByRole('link', { name: 'Desbrozar' }).click();
  await visible(ana.p.getByText('Veces hecha'));
  await captura(ana.p, 'veces');
  await ana.p.getByRole('link', { name: /Ver la labor/ }).click();
  await elegir(ana.p, 'Apero', 'Desbrozadora');
  await ana.p.getByLabel('Horas').fill('1.5');
  await ana.p.getByLabel('Coste').fill('40');
  await captura(ana.p, 'labor');
  await ana.p.getByRole('button', { name: 'Guardar' }).click();
  await visible(ana.p.getByText('Tractor (desbrozadora)'));
  await visible(ana.p.getByText(/1,5 h · 40,00\s€ · Desbrozar/));
  await captura(ana.p, 'labores');
  await visible(ana.p.getByText('Al día'));
  const [labor] = datos.labores.values();
  assert.deepEqual([labor.duracion_min, labor.coste, labor.apero], [90, 40, 'desbrozadora']);
  assert.deepEqual([...ana.errores, ...luis.errores], []);
});

test('una tarea sin repetición queda hecha y se puede volver a dejar pendiente', async () => {
  const { p, errores } = await movil('ana@prueba.test');
  await p.getByRole('link', { name: 'Tareas' }).click();
  await p.getByRole('link', { name: 'Nueva tarea' }).click();
  await p.getByLabel('Qué hay que hacer').fill('Arreglar la valla');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByRole('heading', { name: 'Hoy' }));
  await p.getByRole('button', { name: 'Completar Arreglar la valla' }).click();
  await visible(p.getByRole('heading', { name: 'Hechas' }));
  await p.getByRole('link', { name: 'Arreglar la valla' }).click();
  await visible(p.getByText(/^Hecha el/));
  await p.reload();
  // Salir con algo escrito pregunta antes de perderlo.
  await p.getByLabel('Nota').fill('Llevar alambre');
  await p.getByRole('button', { name: 'Volver', exact: true }).click();
  await responder(p, 'Seguir aquí');
  await visible(p.getByText(/^Hecha el/));
  assert.equal(await p.getByLabel('Nota').inputValue(), 'Llevar alambre');
  await p.getByRole('button', { name: 'Volver a dejarla pendiente' }).click();
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByRole('heading', { name: 'Hoy' }));
  await p.getByRole('link', { name: 'Arreglar la valla' }).click();
  await p.getByRole('button', { name: 'Borrar tarea' }).click();
  await responder(p, 'Borrar');
  await visible(p.getByText('Tarea borrada. Sus labores se conservan.'));
  assert.deepEqual(errores, []);
});

test('si la red parece estar pero no llega, lo guardado se sube solo al volver', async () => {
  const ana = await movil('ana@prueba.test');
  const { p } = ana;
  ana.cobertura(false);
  await p.getByRole('navigation').getByRole('link', { name: 'Tareas' }).click();
  await p.getByRole('link', { name: 'Nueva tarea' }).click();
  await p.getByLabel('Qué hay que hacer').fill('Sin cobertura de verdad');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByText('Sin subir, 1 pendiente'));
  ana.cobertura(true);
  await visible(p.getByText('Al día'));
  assert.ok([...datos.tareas.values()].some((t) => t.titulo === 'Sin cobertura de verdad'));
});
