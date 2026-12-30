// Envía los avisos al móvil. La llama la base de datos con un turno de un solo uso.
import webpush from 'npm:web-push@3.6.7';
import { type Prevision, centro, urlPrevision } from '../_shared/tiempo.ts';
import { type Destino, type Mensaje, cuerpo, mensajes } from './mensajes.ts';

const entorno = (nombre: string) => Deno.env.get(nombre) ?? '';
const URL_BD = entorno('SUPABASE_URL');
const CLAVE_BD =
  entorno('SUPABASE_SERVICE_ROLE_KEY') ||
  JSON.parse(entorno('SUPABASE_SECRET_KEYS') || '{}').default;
const VAPID = {
  subject: 'https://jona099.github.io/el-olivillo/',
  publicKey: entorno('VAPID_PUBLICA'),
  privateKey: entorno('VAPID_PRIVADA'),
};
const TURNO = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

async function llamar<T>(funcion: string, datos: unknown): Promise<T> {
  const r = await fetch(`${URL_BD}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: {
      apikey: CLAVE_BD,
      // Las claves nuevas (sb_secret_) no son JWT y solo van en apikey.
      ...(CLAVE_BD.startsWith('ey') ? { authorization: `Bearer ${CLAVE_BD}` } : {}),
      'content-type': 'application/json',
    },
    body: JSON.stringify(datos),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`${funcion}: ${r.status} ${await r.text()}`);
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

async function pedirPrevision(d: Destino): Promise<Prevision | null> {
  const punto = centro(d.recintos);
  if (!punto) return null;
  try {
    const r = await fetch(urlPrevision(punto), { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch (e) {
    // Sin previsión se avisa igual de las tareas; el tiempo se reintenta a la hora siguiente.
    console.error('Previsión no disponible', e);
    return null;
  }
}

type Resultado = 'enviado' | 'caducada' | 'fallo';

async function enviar(
  s: Destino['suscripciones'][number],
  m: Pick<Mensaje, 'titulo' | 'texto' | 'pantalla'>,
): Promise<Resultado> {
  try {
    const p = webpush.generateRequestDetails(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      cuerpo(m),
      { vapidDetails: VAPID, TTL: 12 * 3600, urgency: 'high' },
    );
    const r = await fetch(p.endpoint, {
      method: 'POST',
      headers: p.headers as Record<string, string>,
      body: new Uint8Array(p.body as Uint8Array),
      signal: AbortSignal.timeout(10_000),
    });
    await r.body?.cancel();
    if (r.ok) return 'enviado';
    console.error('El servicio de avisos ha respondido', r.status);
    return r.status === 404 || r.status === 410 ? 'caducada' : 'fallo';
  } catch (e) {
    console.error('No se ha podido enviar', e instanceof Error ? e.message : e);
    return 'fallo';
  }
}

Deno.serve(async (pedido) => {
  const { turno } = await pedido.json().catch(() => ({}));
  if (typeof turno !== 'string' || !TURNO.test(turno)) return new Response(null, { status: 401 });
  const lote = await llamar<{
    prueba: boolean;
    hoy: string;
    hora: number;
    destinos: Destino[];
  } | null>('avisos_por_enviar', { turno });
  if (!lote) return new Response(null, { status: 401 });

  const enviados: { usuario_id: string; parcela_id: string; clave: string }[] = [];
  const caducadas = new Set<string>();
  let total = 0;
  const previsiones = new Map<string, Promise<Prevision | null>>();
  // La prueba es para la persona, no para cada una de sus parcelas.
  const destinos = lote.prueba ? lote.destinos.slice(0, 1) : lote.destinos;
  for (const d of destinos) {
    if (!lote.prueba && !previsiones.has(d.parcela_id))
      previsiones.set(d.parcela_id, pedirPrevision(d));
    const lista: Mensaje[] = lote.prueba
      ? [
          {
            titulo: 'Aviso de prueba',
            texto: 'Los avisos funcionan en este móvil.',
            pantalla: 'tiempo',
            claves: [],
          },
        ]
      : mensajes(d, await previsiones.get(d.parcela_id)!, lote.hoy, lote.hora);
    for (const m of lista) {
      const resultados = await Promise.all(d.suscripciones.map((s) => enviar(s, m)));
      resultados.forEach((r, i) => r === 'caducada' && caducadas.add(d.suscripciones[i].id));
      if (!resultados.includes('enviado')) continue;
      total++;
      for (const clave of m.claves)
        enviados.push({ usuario_id: d.usuario_id, parcela_id: d.parcela_id, clave });
    }
  }
  await llamar('anotar_avisos', { enviados, caducadas: [...caducadas] });
  return Response.json({ enviados: total });
});
