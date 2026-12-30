// Navegador real contra un Supabase, un Catastro y una ortofoto simulados.
// Necesita la compilación con --base-href /el-olivillo/
import { after, before } from 'node:test';
import { servir } from './servidor.mjs';

process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = await import('playwright-core');

const PARCELA = '10000000-0000-4000-8000-000000000001';
const USUARIOS = {
  'ana@prueba.test': { id: '00000000-0000-4000-8000-00000000000a', nombre: 'Ana' },
  'luis@prueba.test': { id: '00000000-0000-4000-8000-00000000000b', nombre: 'Luis' },
};
const CLAVE = 'clave-de-prueba';
export const datos = {
  parcelas: [{ id: PARCELA, nombre: 'Prueba' }],
  perfiles: Object.values(USUARIOS),
  miembros: Object.values(USUARIOS).map((u) => ({
    parcela_id: PARCELA,
    usuario_id: u.id,
    rol: 'propietario',
  })),
  recintos: new Map(),
  zonas: new Map(),
  tareas: new Map(),
  tareas_hechas: new Map(),
  labores: new Map(),
  fotos: new Map(),
};
export const archivos = new Map();
const CORS = { 'access-control-allow-origin': '*' };
// Cuadrado de unos 100 × 100 m en mitad de La Mancha.
const CATASTRO = `<F xmlns:gml="g" xmlns:cp="c"><cp:areaValue>9600</cp:areaValue><gml:PolygonPatch><gml:exterior>
  <gml:posList>39.2 -3.2 39.2009 -3.2 39.2009 -3.19885 39.2 -3.19885 39.2 -3.2</gml:posList>
  </gml:exterior></gml:PolygonPatch></F>`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export let navegador, pagina;

export function atender(pedido) {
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

export let FOTO;

export async function movil(email) {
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
  await contexto.route('https://www.ign.es/**', (r) =>
    estado.sinRed
      ? r.abort('internetdisconnected')
      : r.fulfill({ body: FOTO, contentType: 'image/jpeg', headers: CORS }),
  );
  await contexto.route('https://ovc.catastro.meh.es/**', (r) =>
    estado.sinRed
      ? r.abort('internetdisconnected')
      : r.fulfill({ body: CATASTRO, contentType: 'text/xml', headers: CORS }),
  );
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

export const visible = (localizador) => localizador.waitFor({ timeout: 15000 });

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
