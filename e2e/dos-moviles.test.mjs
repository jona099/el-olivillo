// Dos móviles contra un Supabase simulado. Necesita la compilación con --base-href /el-olivillo/
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { servir } from './servidor.mjs';

process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = await import('playwright-core');

const PARCELA = '10000000-0000-4000-8000-000000000001';
const USUARIOS = {
  'ana@prueba.test': { id: '00000000-0000-4000-8000-00000000000a', nombre: 'Ana' },
  'luis@prueba.test': { id: '00000000-0000-4000-8000-00000000000b', nombre: 'Luis' },
};
const CLAVE = 'clave-de-prueba';
const datos = {
  parcelas: [{ id: PARCELA, nombre: 'Prueba' }],
  perfiles: Object.values(USUARIOS),
  miembros: Object.values(USUARIOS).map((u) => ({
    parcela_id: PARCELA,
    usuario_id: u.id,
    rol: 'propietario',
  })),
  labores: new Map(),
  fotos: new Map(),
};
const archivos = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let navegador, pagina;

function atender(pedido) {
  const url = new URL(pedido.url());
  const [, servicio, , ...resto] = url.pathname.split('/');
  const autor = JSON.parse(
    Buffer.from(pedido.headers().authorization?.split('.')[1] ?? 'e30', 'base64url').toString() ||
      '{}',
  ).sub;
  if (servicio === 'auth') {
    if (resto[0] !== 'token') return { status: 204 };
    const { email, password } = pedido.postDataJSON();
    const usuario = USUARIOS[email];
    if (!usuario || password !== CLAVE)
      return { status: 400, json: { code: 'invalid_credentials', message: 'Invalid' } };
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return {
      json: {
        access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: usuario.id, exp })}.x`,
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
        user: { id: usuario.id, email, aud: 'authenticated' },
      },
    };
  }
  if (!autor) return { status: 401, json: { message: 'sin sesión' } };
  if (servicio === 'storage') {
    const ruta = resto.slice(1).join('/');
    if (pedido.method() === 'POST') {
      archivos.set(ruta, pedido.postDataBuffer());
      return { json: { Key: ruta } };
    }
    const archivo =
      archivos.get(ruta.replace(/^(authenticated\/)?(fotos\/)?/, 'fotos/')) ?? archivos.get(ruta);
    return archivo ? { body: FOTO, contentType: 'image/jpeg' } : { status: 404, json: {} };
  }
  const tabla = datos[resto[0]];
  if (Array.isArray(tabla)) return { json: tabla };
  if (pedido.method() === 'POST') {
    const filas = [pedido.postDataJSON()].flat();
    for (const f of filas)
      tabla.set(f.id, {
        creado_por: autor,
        creado_en: new Date().toISOString(),
        ...tabla.get(f.id),
        ...f,
        modificado_en: new Date().toISOString(),
      });
    return { status: 201 };
  }
  const desde = url.searchParams.get('modificado_en')?.replace('gt.', '') ?? '';
  return { json: [...tabla.values()].filter((f) => f.modificado_en > desde) };
}

let FOTO;

async function movil(email) {
  const contexto = await navegador.newContext({
    viewport: { width: 375, height: 740 },
    locale: 'es-ES',
  });
  const estado = { sinRed: false };
  await contexto.route('https://*.supabase.co/**', async (ruta) => {
    if (estado.sinRed) return ruta.abort('internetdisconnected');
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers':
        '*, authorization, apikey, content-type, prefer, x-client-info, x-upsert, content-profile, accept-profile, x-supabase-api-version',
      'access-control-allow-methods': '*',
    };
    if (ruta.request().method() === 'OPTIONS') return ruta.fulfill({ status: 200, headers: cors });
    const { json, ...r } = atender(ruta.request());
    return ruta.fulfill({
      ...r,
      headers: { ...cors, 'content-type': r.contentType ?? 'application/json' },
      body: r.body ?? (json === undefined ? '' : JSON.stringify(json)),
    });
  });
  const p = await contexto.newPage();
  p.setDefaultTimeout(15000);
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(pagina.url);
  await p.getByLabel('Email').fill(email);
  await p.getByLabel('Contraseña').fill(CLAVE);
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.getByText('Al día').waitFor();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  return {
    p,
    errores,
    red: async (hay) => {
      estado.sinRed = !hay;
      await contexto.setOffline(!hay);
    },
  };
}

const visible = (localizador) => localizador.waitFor({ timeout: 15000 });

before(async () => {
  pagina = await servir();
  navegador = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : 'chrome',
  });
  const p = await navegador.newPage();
  FOTO = Buffer.from(
    await p.evaluate(() => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [2400, 1200];
      c.getContext('2d').fillRect(0, 0, 900, 900);
      return c.toDataURL('image/jpeg').split(',')[1];
    }),
    'base64',
  );
  await p.close();
});
after(async () => {
  await navegador?.close();
  pagina?.servidor.close();
});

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
  await p.getByLabel('Contraseña').fill('otra');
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
  await visible(luis.p.getByText('Todavía no hay labores apuntadas.'));
  await luis.p.getByRole('button', { name: 'Deshacer' }).click();
  await visible(luis.p.getByText('Rotavator en el olivar'));

  // Salir borra los datos del móvil y pide entrar otra vez.
  await visible(luis.p.getByText('Al día'));
  await luis.p.getByRole('link', { name: /Al día/ }).click();
  if (process.env.CAPTURAS)
    await luis.p.screenshot({ path: `${process.env.CAPTURAS}/cuenta.png`, fullPage: true });
  await luis.p.getByRole('button', { name: 'Cerrar sesión' }).click();
  await visible(luis.p.getByRole('button', { name: 'Entrar' }));
  const bases = await luis.p.evaluate(async () => (await indexedDB.databases()).map((b) => b.name));
  assert.ok(!bases.some((b) => b.startsWith('olivillo-')), bases.join());

  assert.deepEqual([...ana.errores, ...luis.errores], []);
});
