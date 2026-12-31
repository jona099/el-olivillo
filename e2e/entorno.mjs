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
const TABLAS = `recintos zonas avisos_config tareas tareas_hechas labores fotos ajustes maquinas
  mantenimientos articulos pozo_lecturas contador_lecturas riegos_programados movimientos cosechas
  lluvia tratamientos stock_movimientos podas`.split(/\s+/);
export const datos = {
  ...Object.fromEntries(TABLAS.map((t) => [t, new Map()])),
  parcelas: [{ id: PARCELA, nombre: 'Prueba' }],
  perfiles: Object.values(USUARIOS),
  miembros: Object.values(USUARIOS).map((u) => ({
    parcela_id: PARCELA,
    usuario_id: u.id,
    rol: 'propietario',
  })),
};
export const archivos = new Map();
/** Móviles dados de alta en los avisos (dirección → usuario) y funciones pedidas al servidor. */
export const suscripciones = new Map();
export const llamadas = [];

/** Siete días desde hoy: mañana hiela y pasado llueve. */
function prevision() {
  const dos = (n) => String(n).padStart(2, '0');
  const dias = [...Array(7).keys()].map((i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  });
  const horas = dias.flatMap((d) => [...Array(24).keys()].map((h) => `${d}T${dos(h)}:00`));
  const igual = (v) => horas.map(() => v);
  return {
    hourly: {
      time: horas,
      temperature_2m: igual(7.4),
      precipitation: igual(0.2),
      precipitation_probability: igual(30),
      wind_gusts_10m: igual(18),
      weather_code: igual(2),
    },
    daily: {
      time: dias,
      weather_code: [0, 2, 63, 45, 3, 95, 71],
      temperature_2m_max: [12, 9, 11, 13, 14, 12, 6],
      temperature_2m_min: [3, -2.4, 4, 5, 6, 4, 1],
      precipitation_sum: [0, 0, 14.2, 0, 0, 3, 2],
      precipitation_probability_max: [0, 5, 90, 10, 10, 60, 50],
      wind_gusts_10m_max: [20, 18, 35, 12, 22, 39, 25],
    },
  };
}
/** Sube diez céntimos por MWh cada hora: la primera es la más barata y la última, la más cara. */
const precios = () => ({
  PVPC: [...Array(24).keys()].map((h) => ({
    Hora: `${String(h).padStart(2, '0')}-${String(h + 1).padStart(2, '0')}`,
    PCB: `${100 + h * 10},50`,
  })),
});

/** Llueven 2 mm el día 10 de cada mes. */
function lluviaPasada(url) {
  const p = new URL(url).searchParams;
  const time = [];
  for (let d = Date.parse(p.get('start_date')); d <= Date.parse(p.get('end_date')); d += 86_400_000)
    time.push(new Date(d).toISOString().slice(0, 10));
  return { daily: { time, precipitation_sum: time.map((d) => (d.endsWith('-10') ? 2 : 0)) } };
}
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
  if (resto[0] === 'rpc') {
    llamadas.push(resto[1]);
    return { status: 204 };
  }
  if (resto[0] === 'push_suscripciones') {
    if (pedido.method() === 'DELETE')
      suscripciones.delete(url.searchParams.get('endpoint').replace('eq.', ''));
    else suscripciones.set(pedido.postDataJSON().endpoint, autor);
    return { status: 201 };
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
  await contexto.route('https://api.open-meteo.com/**', (r) =>
    estado.sinRed
      ? r.abort('internetdisconnected')
      : r.fulfill({ json: prevision(), headers: CORS }),
  );
  await contexto.route('https://api.esios.ree.es/**', (r) =>
    estado.sinRed ? r.abort('internetdisconnected') : r.fulfill({ json: precios(), headers: CORS }),
  );
  await contexto.route('https://archive-api.open-meteo.com/**', (r) =>
    estado.sinRed
      ? r.abort('internetdisconnected')
      : r.fulfill({ json: lluviaPasada(r.request().url()), headers: CORS }),
  );
  const p = await contexto.newPage();
  // LENTO=4 frena el procesador cuatro veces, para encontrar carreras que solo salen en GitHub.
  if (process.env.LENTO) {
    const cdp = await contexto.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.LENTO) });
  }
  p.setDefaultTimeout(ESPERA_MS);
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(pagina.url);
  if (process.env.CAPTURAS) {
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${process.env.CAPTURAS}/entrar.png` });
  }
  await p.getByLabel('Email').fill(email);
  await p.getByLabel('Contraseña', { exact: true }).fill(CLAVE);
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.getByText('Al día').waitFor();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  return {
    p,
    errores,
    /** La red parece estar pero no llega nada, y el móvil no avisa cuando vuelve. */
    cobertura: (hay) => (estado.sinRed = !hay),
    red: async (hay) => {
      estado.sinRed = !hay;
      await contexto.setOffline(!hay);
    },
  };
}

/** Pulsa un botón de la pregunta que sale por encima y espera a que se cierre: hasta entonces no se
 * puede escribir en lo que hay debajo. */
export async function responder(p, boton) {
  await p.getByRole('dialog').getByRole('button', { name: boton, exact: true }).click();
  await p.locator('dialog[open][aria-labelledby=pregunta-titulo]').waitFor({ state: 'detached' });
}

/** Guarda una imagen de la pantalla si se ha pedido con CAPTURAS. */
export async function captura(p, nombre) {
  if (!process.env.CAPTURAS) return;
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true });
}

const quieta = (p) => p.waitForFunction(() => !document.documentElement.dataset.transicion);

/** Elige una opción, sean botones a la vista o un desplegable. */
export async function elegir(p, campo, opcion) {
  const name = new RegExp(`^${campo}`);
  const c = p.getByRole('radiogroup', { name }).or(p.getByRole('combobox', { name }));
  await c.waitFor();
  await quieta(p);
  if ((await c.evaluate((e) => e.tagName)) !== 'SELECT')
    return c.getByRole('radio', { name: opcion, exact: true }).click();
  const textos = await c.locator('option').allTextContents();
  const label = textos.find((t) => (opcion instanceof RegExp ? opcion.test(t) : t === opcion));
  await c.selectOption({ label });
}

/** Abre una pantalla desde la sección Más. */
export async function abrir(p, nombre) {
  await quieta(p);
  await p.getByRole('navigation').getByRole('link', { name: 'Más' }).click();
  await p.getByRole('heading', { name: 'Más', exact: true }).waitFor();
  await quieta(p);
  await p
    .getByRole('main')
    .getByRole('link', { name: new RegExp(`^${nombre}`) })
    .click();
  await p.getByRole('heading', { name: nombre, level: 1 }).waitFor();
  await quieta(p);
}

/** Rellena, guarda y espera a que lo confirme. */
export async function guardar(p, campos = {}) {
  for (const [campo, valor] of Object.entries(campos))
    await p.getByLabel(campo, { exact: true }).fill(valor);
  await p.getByRole('button', { name: 'Guardar', exact: true }).click();
  await p.locator('.guardar').waitFor({ state: 'detached' });
  await quieta(p);
}

/** Fecha de hoy más unos días, AAAA-MM-DD. */
export function dia(mas = 0) {
  const d = new Date();
  d.setDate(d.getDate() + mas);
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Da de alta una zona en el servidor simulado. */
export function crearZona(cambios) {
  const zona = {
    parcela_id: PARCELA,
    tipo: 'nogales',
    superficie_m2: 5000,
    geometria: {
      type: 'Polygon',
      coordinates: [
        [
          [-3.2, 39.2],
          [-3.199, 39.2],
          [-3.199, 39.201],
          [-3.2, 39.2],
        ],
      ],
    },
    cultivo: 'Nogal',
    variedad: '',
    arboles: 100,
    marco: '',
    ano_plantacion: null,
    nota: '',
    creado_en: new Date().toISOString(),
    modificado_en: new Date().toISOString(),
    borrado_en: null,
    ...cambios,
  };
  datos.zonas.set(zona.id, zona);
  datos.recintos.set(zona.id, { ...zona, referencia: null });
}

const ESPERA_MS = 15000 * Number(process.env.LENTO ?? 1);
export const visible = (localizador) => localizador.waitFor({ timeout: ESPERA_MS });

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
