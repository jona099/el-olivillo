import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datos, llamadas, movil, responder, suscripciones, visible } from './entorno.mjs';

const captura = async (p, nombre) => {
  if (!process.env.CAPTURAS) return;
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` });
};
const PARCELA = datos.parcelas[0].id;

test('previsión con alertas, umbrales propios y sin red', async () => {
  const comun = { parcela_id: PARCELA, modificado_en: '2026-12-30T10:00:00Z', borrado_en: null };
  const { p, red, errores } = await movil('ana@prueba.test');
  await p.getByRole('link', { name: 'Tiempo' }).click();
  await visible(p.getByText('falta el contorno de la finca'));
  datos.recintos.set('r', {
    id: 'r',
    ...comun,
    modificado_en: new Date().toISOString(),
    referencia: null,
    superficie_m2: 1,
    geometria: {
      type: 'Polygon',
      coordinates: [
        [
          [-3.2, 39.2],
          [-3.19, 39.2],
          [-3.19, 39.21],
        ],
      ],
    },
  });
  await p.getByRole('link', { name: /Al día/ }).click();
  await p.getByRole('button', { name: 'Sincronizar ahora' }).click();
  await p.getByRole('link', { name: 'Tiempo' }).click();
  await visible(p.getByText('Mañana: Helada, mínima de −2,4 °C'));
  await visible(p.getByText(/: Lluvia, 14,2 mm/));
  assert.equal(await p.getByText(/: Viento/).count(), 0);
  await p.locator('summary').nth(1).click();
  await visible(p.locator('details[open]').getByText('0,2 mm (30 %)').first());
  await captura(p, 'tiempo');

  await p.waitForTimeout(2500); // el service worker termina de guardar la app
  await red(false);
  await p.reload();
  await visible(p.getByText('Mañana: Helada, mínima de −2,4 °C'));
  await p.getByRole('link', { name: 'Configurar avisos' }).click();
  await p.getByLabel(/^Helada/).fill('-3');
  await p.getByLabel(/^Lluvia/).fill('');
  await p.getByLabel(/^Viento/).fill('35');
  await captura(p, 'avisos');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await visible(p.getByText(/: Viento, rachas de 39 km\/h/));
  assert.equal(await p.getByText(/: (Helada|Lluvia)/).count(), 0);
  await red(true);
  await visible(p.getByText('Al día'));
  const c = datos.avisos_config.get(PARCELA);
  assert.deepEqual([c.helada_c, c.lluvia_mm, c.viento_kmh, c.tareas], [-3, null, 35, true]);
  assert.deepEqual(errores, []);
});

test('activar avisos, recibirlos y dejar de recibirlos al salir', async () => {
  const { p, errores } = await movil('luis@prueba.test');
  const contexto = p.context();
  await contexto.grantPermissions(['notifications']);
  // El servicio de avisos del navegador es externo: aquí se simula solo el alta.
  await contexto.addInitScript(() => {
    const endpoint = 'https://fcm.googleapis.com/fcm/send/prueba';
    const alta = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'k', auth: 'a' } }),
      unsubscribe: async () => ((actual = null), true),
    };
    let actual = null;
    PushManager.prototype.getSubscription = async () => actual;
    PushManager.prototype.subscribe = async () => (actual = alta);
  });
  await p.waitForTimeout(2500);
  await p.reload();
  await p.getByRole('link', { name: 'Tiempo' }).click();
  await p.goto(new URL('tiempo/avisos', p.url().replace(/tiempo.*$/, '')).href);
  await p.getByRole('button', { name: 'Activar avisos' }).click();
  await visible(p.getByText(/^Activados/));
  assert.equal(suscripciones.size, 1);
  await p.getByRole('button', { name: 'Enviar aviso de prueba' }).click();
  await visible(p.getByText('Pedido. Debería llegar en unos segundos.'));
  assert.deepEqual(llamadas, ['probar_aviso']);

  // Entrega un aviso como lo haría el servicio real, con el formato del servidor.
  const { cuerpo } = await import('../supabase/functions/avisos/mensajes.ts');
  const cdp = await contexto.newCDPSession(p);
  const alta = new Promise((r) =>
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [x] }) => x && r(x)),
  );
  await cdp.send('ServiceWorker.enable');
  const { registrationId } = await alta;
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(p.url()).origin,
    registrationId,
    data: cuerpo({ titulo: 'Tiempo', texto: 'Mañana: Helada', pantalla: 'tiempo' }),
  });
  let vistas = [];
  for (let i = 0; i < 20 && !vistas.length; i++) {
    await p.waitForTimeout(250);
    vistas = await p.evaluate(async () =>
      (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [
        n.title,
        n.body,
      ]),
    );
  }
  assert.deepEqual(vistas, [['Tiempo', 'Mañana: Helada']]);

  await p.getByRole('link', { name: /Al día/ }).click();
  await p.getByRole('button', { name: 'Cerrar sesión' }).click();
  await responder(p, 'Cerrar sesión');
  await visible(p.getByRole('button', { name: 'Entrar' }));
  assert.equal(suscripciones.size, 0);
  assert.deepEqual(errores, []);
});
