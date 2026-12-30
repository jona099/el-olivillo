import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const ZONA = '40000000-0000-4000-8000-000000000002';

test('inventario, máquinas, cuaderno, poda y exportar', async () => {
  crearZona({ id: ZONA, nombre: 'Nogales' });
  const { p, errores } = await movil('ana@prueba.test');

  await abrir(p, 'Inventario');
  await p.getByRole('link', { name: 'Artículo' }).click();
  await elegir(p, 'Tipo', 'Fitosanitario');
  await elegir(p, 'Se cuenta en', 'Kilos');
  await captura(p, 'articulo-nuevo');
  await guardar(p, {
    Nombre: 'Cobre 50',
    'Cuánto hay ahora': '5',
    'Avisar si queda menos de': '4.5',
    'Nº de registro': 'ES-00123',
    'Plazo de seguridad': '15',
  });
  await visible(p.getByText('5 kg'));

  // Tratamiento: la zona pone superficie y cultivo; el producto, registro y plazo.
  await abrir(p, 'Cuaderno de campo');
  await p.getByRole('link', { name: 'Tratamiento' }).click();
  await elegir(p, 'Zona', 'Nogales');
  await elegir(p, 'Del inventario', /Cobre 50/);
  assert.equal(await p.getByLabel('Superficie tratada').inputValue(), '0.5');
  assert.equal(await p.getByLabel('Cultivo', { exact: true }).inputValue(), 'Nogal');
  assert.equal(await p.getByLabel('Nº de registro').inputValue(), 'ES-00123');
  await p.getByLabel('Dosis', { exact: true }).fill('2');
  assert.equal(await p.getByLabel('Producto gastado').inputValue(), '1');
  await p.getByLabel('Plaga, enfermedad o mala hierba').fill('Bacteriosis');
  await p.getByLabel('Quién lo aplica').fill('Ana Pérez');
  await captura(p, 'tratamiento');
  await p.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await responder(p, 'Confirmar');
  await visible(p.getByText(/Nogales: no recojas hasta el/));
  await captura(p, 'cuaderno');

  await abrir(p, 'Inventario');
  await visible(p.getByText('Queda poco'));
  await visible(p.getByText('4 kg'));

  // Rectificar deja los dos en el cuaderno y corrige el inventario.
  await abrir(p, 'Cuaderno de campo');
  await p.getByRole('link', { name: /Cobre 50 en Nogales/ }).click();
  await visible(p.getByText('Vigente'));
  assert.equal(await p.getByRole('button', { name: 'Borrar tratamiento' }).count(), 0);
  await p.getByRole('button', { name: 'Buena' }).click();
  await captura(p, 'tratamiento-confirmado');
  await p.getByRole('link', { name: 'Rectificar' }).click();
  await visible(p.getByRole('heading', { name: 'Corregir tratamiento' }));
  await p.getByLabel('Por qué se corrige').fill('La dosis fue otra');
  await p.getByLabel('Dosis', { exact: true }).fill('3');
  assert.equal(await p.getByLabel('Producto gastado').inputValue(), '1.5');
  await p.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await responder(p, 'Confirmar');
  await visible(p.getByText('Rectificado'));
  await abrir(p, 'Inventario');
  await visible(p.getByText('3,5 kg'));
  await visible(p.getByText('Al día'));
  assert.equal(datos.tratamientos.size, 2);
  assert.equal([...datos.tratamientos.values()].filter((t) => t.eficacia === 'buena').length, 1);

  // Máquina con mantenimiento vencido, que se pone al día.
  await abrir(p, 'Máquinas');
  await p.getByRole('link', { name: 'Máquina', exact: true }).click();
  await elegir(p, 'Tipo', 'Tractor');
  await guardar(p, { Nombre: 'Tractor azul', 'Horas que tenía al apuntarla': '1200' });
  await p.getByRole('link', { name: /Tractor azul/ }).click();
  await p.getByRole('link', { name: 'Añadir mantenimiento' }).click();
  await visible(p.getByLabel('Qué hay que hacer'));
  assert.equal(await p.getByLabel('Horas que tenía entonces').inputValue(), '1200');
  await guardar(p, { 'Qué hay que hacer': 'Aceite', Cada: '6', 'La última vez': dia(-400) });
  await visible(p.getByText(/Tocaba el/));
  await captura(p, 'maquina');
  await p.getByRole('button', { name: 'Aceite: hecho hoy' }).click();
  await visible(p.getByText(/Toca el/));

  await abrir(p, 'Poda');
  await p.getByRole('button', { name: 'Añadir 1 propuesta' }).click();
  await visible(p.getByRole('heading', { name: 'Poda del nogal' }));
  await captura(p, 'poda');
  await p.getByRole('link', { name: 'Crear tarea' }).click();
  assert.equal(await p.getByLabel('Qué hay que hacer').inputValue(), 'Poda del nogal');
  await p
    .getByRole('button', { name: 'Volver' })
    .or(p.getByRole('link', { name: 'Volver' }))
    .click();

  // Los archivos se crean en el móvil.
  await abrir(p, 'Cuaderno de campo');
  await p.getByRole('link', { name: 'Sacarlo en Excel o PDF' }).click();
  await visible(p.getByRole('heading', { name: 'Exportar' }));
  await captura(p, 'exportar');
  for (const [boton, firma] of [
    ['Excel', 'PK'],
    ['PDF', '%PDF'],
  ]) {
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('button', { name: boton }).click(),
    ]);
    const ruta = await d.path();
    assert.equal(readFileSync(ruta).subarray(0, firma.length).toString(), firma);
    if (process.env.CAPTURAS)
      await d.saveAs(`${process.env.CAPTURAS}/cuaderno.${boton === 'Excel' ? 'xlsx' : 'pdf'}`);
  }
  assert.deepEqual(errores, []);
});
