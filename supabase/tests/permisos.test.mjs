// Aplica las migraciones en un Postgres en memoria y comprueba quién puede ver y tocar qué.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { before, test } from 'node:test';

const ANA = '00000000-0000-4000-8000-00000000000a';
const LUIS = '00000000-0000-4000-8000-00000000000b';
const EXTRA = '00000000-0000-4000-8000-00000000000c';
const P1 = '10000000-0000-4000-8000-000000000001';
const P2 = '10000000-0000-4000-8000-000000000002';
const L1 = '20000000-0000-4000-8000-000000000001';
const db = new PGlite();

/** Ejecuta una consulta como la haría la API con la sesión de ese usuario. */
async function como(usuario, sql, rol = 'authenticated') {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('prueba.uid', $1, true)`, [usuario ?? '']);
    await tx.exec(`set local role ${rol}`);
    return (await tx.query(sql)).rows;
  });
}
const labor = (id, parcela, extra = '') =>
  `insert into labores (id, parcela_id, tipo, fecha, nota) values ('${id}', '${parcela}', 'riego', '2026-12-30', 'n1') ${extra}`;

before(async () => {
  // Lo mínimo que Supabase trae ya creado.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; create schema net; create schema cron;
    create table net.pedidos (url text, body jsonb);
    create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
      returns bigint language sql as $$ insert into net.pedidos values (url, body) returning 1 $$;
    create table cron.trabajos (orden text);
    create function cron.schedule(nombre text, cuando text, orden text)
      returns bigint language sql as $$ insert into cron.trabajos values (orden) returning 1 $$;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('prueba.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    create function storage.foldername(name text) returns text[] language sql
      as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    insert into auth.users values ('${ANA}', '{"nombre":"Ana"}');
  `);
  const carpeta = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(carpeta).sort())
    await db.exec(readFileSync(new URL(f, carpeta), 'utf8'));
  await db.exec(`
    insert into auth.users values ('${LUIS}', '{"nombre":"Luis"}'), ('${EXTRA}', '{}');
    insert into parcelas (id, nombre) values ('${P1}', 'Una'), ('${P2}', 'Otra');
    insert into miembros values ('${P1}', '${ANA}', 'propietario'), ('${P1}', '${LUIS}', 'lectura'),
      ('${P2}', '${EXTRA}', 'propietario');
  `);
  await como(ANA, labor(L1, P1));
});

test('crea perfiles para usuarios antiguos y nuevos', async () => {
  const { rows } = await db.query('select nombre from perfiles order by id');
  assert.deepEqual(
    rows.map((r) => r.nombre),
    ['Ana', 'Luis', 'Sin nombre'],
  );
});

test('los miembros ven la labor; un extraño y un anónimo, no', async () => {
  assert.equal((await como(ANA, 'select * from labores')).length, 1);
  assert.equal((await como(LUIS, 'select * from labores')).length, 1);
  for (const t of ['labores', 'fotos', 'historial', 'miembros', 'parcelas', 'perfiles']) {
    const filas = await como(EXTRA, `select * from ${t}`);
    assert.ok(!JSON.stringify(filas).includes(P1), t);
    assert.ok(!JSON.stringify(filas).includes(ANA), t);
    await assert.rejects(como(null, `select * from ${t}`, 'anon'), /permission denied/, t);
  }
});

test('un extraño y el rol de lectura no pueden escribir', async () => {
  const otra = '20000000-0000-4000-8000-000000000009';
  await assert.rejects(como(EXTRA, labor(otra, P1)), /row-level security/);
  await assert.rejects(como(LUIS, labor(otra, P1)), /row-level security/);
  for (const u of [EXTRA, LUIS])
    assert.equal((await como(u, `update labores set nota = 'x' returning id`)).length, 0);
  await assert.rejects(
    como(EXTRA, labor(L1, P2, `on conflict (id) do update set nota = 'robada'`)),
    /row-level security/,
  );
});

test('nadie se añade a una parcela ni borra filas desde la app', async () => {
  await assert.rejects(
    como(EXTRA, `insert into miembros values ('${P1}', '${EXTRA}', 'propietario')`),
    /permission denied/,
  );
  await assert.rejects(como(LUIS, `update miembros set rol = 'propietario'`), /permission denied/);
  await assert.rejects(como(ANA, 'delete from labores'), /permission denied/);
});

test('reenviar no duplica, guarda la versión anterior y respeta autor y parcela', async () => {
  const [antes] = await como(ANA, 'select * from labores');
  await como(
    ANA,
    `insert into labores (id, parcela_id, tipo, fecha, nota, creado_por) values
    ('${L1}', '${P1}', 'riego', '2026-12-30', 'n2', '${EXTRA}')
    on conflict (id) do update set nota = excluded.nota, creado_por = excluded.creado_por`,
  );
  const filas = await como(ANA, 'select * from labores');
  assert.equal(filas.length, 1);
  assert.equal(filas[0].nota, 'n2');
  assert.equal(filas[0].creado_por, ANA);
  assert.ok(filas[0].modificado_en > antes.modificado_en);
  const [h] = await como(ANA, 'select * from historial');
  assert.equal(h.anterior.nota, 'n1');
  await assert.rejects(como(ANA, `update labores set parcela_id = '${P2}'`), /cambiar de parcela/);
});

test('una foto no puede colgar de una labor de otra parcela', async () => {
  await assert.rejects(
    como(
      EXTRA,
      `insert into fotos (id, parcela_id, labor_id) values (gen_random_uuid(), '${P2}', '${L1}')`,
    ),
    /foreign key/,
  );
});

test('los archivos siguen los mismos permisos', async () => {
  const subir = (u, ruta) =>
    como(u, `insert into storage.objects (bucket_id, name) values ('fotos', '${ruta}')`);
  await subir(ANA, `${P1}/a.jpg`);
  await assert.rejects(subir(LUIS, `${P1}/b.jpg`), /row-level security/);
  await assert.rejects(subir(EXTRA, `${P1}/c.jpg`), /row-level security/);
  assert.equal((await como(LUIS, 'select * from storage.objects')).length, 1);
  assert.equal((await como(EXTRA, 'select * from storage.objects')).length, 0);
});

test('recintos y zonas siguen las mismas reglas', async () => {
  const forma = `'{"type":"Polygon","coordinates":[]}'`;
  const zona = (id, parcela) =>
    `insert into zonas (id, parcela_id, nombre, tipo, superficie_m2, geometria)
     values ('${id}', '${parcela}', 'Olivar', 'olivar', 10, ${forma})`;
  const recinto = (parcela, ref) =>
    `insert into recintos (id, parcela_id, referencia, superficie_m2, geometria)
     values (gen_random_uuid(), '${parcela}', ${ref}, 10, ${forma})`;
  const [Z1, Z2] = ['30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'];
  await como(ANA, zona(Z1, P1));
  await como(EXTRA, zona(Z2, P2));
  await como(ANA, recinto(P1, `'45108A02900002'`));
  await como(ANA, recinto(P1, 'null'));
  await assert.rejects(como(ANA, recinto(P1, `'mal'`)), /check constraint/);

  for (const t of ['zonas', 'recintos']) {
    assert.ok((await como(LUIS, `select * from ${t}`)).length);
    assert.ok(!JSON.stringify(await como(EXTRA, `select * from ${t}`)).includes(P1));
    assert.equal((await como(LUIS, `update ${t} set superficie_m2 = 1 returning id`)).length, 0);
    await assert.rejects(como(null, `select * from ${t}`, 'anon'), /permission denied/);
    await assert.rejects(como(ANA, `delete from ${t}`), /permission denied/);
  }
  await assert.rejects(como(LUIS, recinto(P1, 'null')), /row-level security/);
  await assert.rejects(como(EXTRA, recinto(P1, 'null')), /row-level security/);

  await como(ANA, `update labores set zona_id = '${Z1}'`);
  await assert.rejects(como(ANA, `update labores set zona_id = '${Z2}'`), /foreign key/);
});

test('las tareas siguen las mismas reglas', async () => {
  const T1 = '40000000-0000-4000-8000-000000000001';
  const tarea = (id, parcela, cada = '3', unidad = `'meses'`) =>
    `insert into tareas (id, parcela_id, titulo, fecha, inicio, repetir_cada, repetir_unidad)
     values (${id}, '${parcela}', 'Desbrozar', '2027-01-15', '2027-01-15', ${cada}, ${unidad})`;
  const hecha = (parcela, id = T1) =>
    `insert into tareas_hechas (id, parcela_id, tarea_id, prevista, fecha, labor_id)
     values (gen_random_uuid(), '${parcela}', '${id}', '2027-01-15', '2027-01-16', null)`;
  await como(ANA, tarea(`'${T1}'`, P1));
  await como(ANA, hecha(P1));
  await assert.rejects(como(ANA, tarea('gen_random_uuid()', P1, 'null')), /check constraint/);
  await assert.rejects(como(EXTRA, hecha(P2)), /foreign key/);
  for (const t of ['tareas', 'tareas_hechas']) {
    assert.equal((await como(LUIS, `select * from ${t}`)).length, 1);
    assert.equal((await como(EXTRA, `select * from ${t}`)).length, 0);
    assert.equal((await como(LUIS, `update ${t} set fecha = now() returning id`)).length, 0);
    await assert.rejects(como(null, `select * from ${t}`, 'anon'), /permission denied/);
    await assert.rejects(como(ANA, `delete from ${t}`), /permission denied/);
  }
  await assert.rejects(como(LUIS, hecha(P1)), /row-level security/);
  await assert.rejects(como(LUIS, tarea('gen_random_uuid()', P1)), /row-level security/);
});

test('avisos: cada uno ve sus móviles y solo el servidor puede enviarlos', async () => {
  const fcm = 'https://fcm.googleapis.com/fcm/send/abc';
  const alta = (endpoint) =>
    `insert into push_suscripciones (endpoint, p256dh, auth) values ('${endpoint}', 'k', 'a')`;
  await como(ANA, alta(fcm));
  await assert.rejects(como(ANA, alta('https://malo.test/x')), /check constraint/);
  await assert.rejects(
    como(ANA, alta('https://malo.test/fcm.googleapis.com/')),
    /check constraint/,
  );
  assert.equal((await como(LUIS, 'select * from push_suscripciones')).length, 0);
  assert.equal((await como(LUIS, 'delete from push_suscripciones returning id')).length, 0);
  await assert.rejects(
    como(
      LUIS,
      `insert into push_suscripciones (usuario_id, endpoint, p256dh, auth)
      values ('${ANA}', '${fcm}2', 'k', 'a')`,
    ),
    /row-level security/,
  );

  const config = (id, parcela) =>
    `insert into avisos_config (id, parcela_id, helada_c) values ('${id}', '${parcela}', -1.5)`;
  await como(ANA, config(P1, P1));
  await assert.rejects(como(LUIS, config(P1, P1)), /row-level security/);
  await assert.rejects(como(ANA, config(L1, P1)), /constraint/);

  // Prueba: hace falta un móvil, y no se puede repetir sin parar.
  await assert.rejects(como(LUIS, 'select probar_aviso()'), /no tiene los avisos/);
  await como(ANA, 'select probar_aviso()');
  await assert.rejects(como(ANA, 'select probar_aviso()'), /Espera/);
  for (const [f, rol] of [
    ['probar_aviso()', 'anon'],
    ['avisos_por_enviar(gen_random_uuid())', 'authenticated'],
    [`anotar_avisos('[]', '{}')`, 'authenticated'],
    ['privado.lanzar_avisos()', 'authenticated'],
  ])
    await assert.rejects(como(ANA, `select ${f}`, rol), /permission denied/);

  // El turno sirve una vez.
  const [{ body }] = (await db.query('select body from net.pedidos')).rows;
  const gastar = async (turno) =>
    (await como(null, `select avisos_por_enviar('${turno}') r`, 'service_role'))[0].r;
  const prueba = await gastar(body.turno);
  assert.equal(prueba.prueba, true);
  assert.deepEqual(
    prueba.destinos.map((d) => d.usuario_id),
    [ANA],
  );
  assert.equal(await gastar(body.turno), null);
  assert.equal(await gastar(L1), null);

  // Envío programado: datos completos, y lo anotado no se repite.
  const programado = async () => {
    await db.exec('delete from net.pedidos; select privado.lanzar_avisos()');
    return gastar((await db.query('select body from net.pedidos')).rows[0].body.turno);
  };
  await db.exec(`update tareas set fecha = current_date - 1 where parcela_id = '${P1}'`);
  const [d] = (await programado()).destinos;
  assert.equal(d.config.helada_c, -1.5);
  assert.deepEqual([d.tareas.length, d.suscripciones.length, d.enviados], [1, 1, []]);
  await como(
    null,
    `select anotar_avisos('[{"usuario_id":"${ANA}","parcela_id":"${P1}","clave":"x"}]',
    '{}')`,
    'service_role',
  );
  assert.deepEqual((await programado()).destinos[0].enviados, ['x']);
  await como(
    null,
    `select anotar_avisos('[]', array['${d.suscripciones[0].id}']::uuid[])`,
    'service_role',
  );
  assert.deepEqual((await programado()).destinos, []);
  await db.exec((await db.query('select orden from cron.trabajos')).rows[0].orden);
});

test('agua, cuentas, inventario y cuaderno: mismas reglas y datos coherentes', async () => {
  const id = (n) => `30000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const alta = {
    ajustes: [P1, 'bomba_kw', '1'],
    pozo_lecturas: [id(1), 'fecha, anillos', `current_date, 4.5`],
    contador_lecturas: [id(2), 'fecha, lectura_m3', `current_date, 120.5`],
    riegos_programados: [
      id(3),
      'dias, tramos',
      `'{1,2,3,4,5,6,7}', '[{"desde":"22:00","hasta":"01:00"}]'`,
    ],
    movimientos: [id(4), 'tipo, fecha, importe, categoria', `'gasto', current_date, 20, 'gasoil'`],
    cosechas: [id(5), 'fecha, producto, kilos', `current_date, 'Nuez', 300`],
    lluvia: [id(6), 'fecha, mm', `current_date, 12`],
    articulos: [id(7), 'nombre, tipo, unidad', `'Cobre', 'fitosanitario', 'kg'`],
    maquinas: [id(8), 'nombre, tipo', `'Tractor', 'tractor'`],
    mantenimientos: [
      id(9),
      'maquina_id, nombre, cada_meses, ultima_fecha',
      `'${id(8)}', 'Aceite', 6, current_date - 400`,
    ],
    tratamientos: [
      id(10),
      'fecha, superficie_ha, cultivo, plaga, articulo_id, producto, dosis, dosis_unidad, aplicador',
      `current_date, 1, 'Nogal', 'Bacteriosis', '${id(7)}', 'Cobre', 2, 'kg/ha', 'Ana'`,
    ],
    stock_movimientos: [
      id(11),
      'articulo_id, fecha, cantidad, tratamiento_id',
      `'${id(7)}', current_date, -2, '${id(10)}'`,
    ],
    podas: [id(12), 'nombre, mes_inicio, mes_fin', `'Nogales', 11, 1`],
  };
  for (const [tabla, [clave, columnas, valores]] of Object.entries(alta)) {
    const insertar = (parcela) =>
      `insert into ${tabla} (id, parcela_id, ${columnas}) values ('${clave}', '${parcela}', ${valores})`;
    await assert.rejects(como(LUIS, insertar(P1)), /row-level security/, tabla);
    await assert.rejects(como(EXTRA, insertar(P1)), /row-level security|constraint/, tabla);
    await assert.rejects(como(null, `select * from ${tabla}`, 'anon'), /permission denied/, tabla);
    await como(ANA, insertar(P1));
    assert.equal((await como(LUIS, `select * from ${tabla}`)).length, 1, tabla);
    assert.equal((await como(EXTRA, `select * from ${tabla}`)).length, 0, tabla);
    await assert.rejects(como(ANA, `delete from ${tabla}`), /permission denied/, tabla);
  }

  for (const mal of [
    `update riegos_programados set tramos = '[{"desde":"25:00","hasta":"01:00"}]'`,
    `update riegos_programados set tramos = '{}'`,
    `update riegos_programados set dias = '{8}'`,
    `update riegos_programados set dias = '{}'`,
    `update labores set hora = '9:00'`,
  ])
    await assert.rejects(como(ANA, mal), /constraint/, mal);

  // Confirmado, solo admite la eficacia; repetir el mismo envío no falla.
  await como(ANA, `update tratamientos set confirmado_en = '2026-12-30T10:00:00Z'`);
  await como(ANA, `update tratamientos set confirmado_en = '2026-12-30T10:00:00Z'`);
  await como(ANA, `update tratamientos set eficacia = 'buena'`);
  for (const cambio of [`dosis = 3`, `confirmado_en = null`, `borrado_en = now()`])
    await assert.rejects(como(ANA, `update tratamientos set ${cambio}`), /rectificarlo/, cambio);

  const [{ r }] = (await db.query(`select privado.pendiente_de_hoy('${P1}', current_date) r`)).rows;
  const titulos = r.map((x) => x.titulo);
  assert.ok(titulos.includes('Regar la finca (22:00 a 01:00)'), titulos.join());
  assert.ok(titulos.includes('Aceite de Tractor'), titulos.join());
});
