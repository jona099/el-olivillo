import { type Prevision, UMBRALES_INICIALES, type Umbrales, alertas } from '../_shared/tiempo.ts';

export interface Destino {
  usuario_id: string;
  parcela_id: string;
  nombre: string;
  config: Umbrales | null;
  recintos: { coordinates: unknown }[];
  tareas: { titulo: string; fecha: string }[];
  suscripciones: { id: string; endpoint: string; p256dh: string; auth: string }[];
  enviados: string[];
}

export interface Mensaje {
  titulo: string;
  texto: string;
  /** Pantalla que se abre al tocarlo. */
  pantalla: string;
  /** Para no repetirlo. */
  claves: string[];
}

const MAX_TAREAS = 5;

/** Qué hay que decirle ahora a esta persona, sin lo que ya se le ha dicho. */
export function mensajes(
  d: Destino,
  prevision: Prevision | null,
  hoy: string,
  hora: number,
): Mensaje[] {
  const u = d.config ?? UMBRALES_INICIALES;
  const deManana = hora < 14;
  const lista: Mensaje[] = [];

  if (prevision) {
    const siguiente = new Date(Date.parse(hoy) + 86_400_000).toISOString().slice(0, 10);
    const nuevas = alertas(prevision, u)
      // La helada de hoy ya ha pasado, y por la tarde solo interesa mañana.
      .filter((a) => a.fecha === siguiente || (a.fecha === hoy && deManana && a.tipo !== 'helada'))
      .map((a) => ({ ...a, clave: `${a.tipo}/${a.fecha}` }))
      .filter((a) => !d.enviados.includes(a.clave));
    if (nuevas.length)
      lista.push({
        titulo: `Tiempo en ${d.nombre}`,
        texto: nuevas.map((a) => `${a.fecha === hoy ? 'Hoy' : 'Mañana'}: ${a.texto}`).join('\n'),
        pantalla: 'tiempo',
        claves: nuevas.map((a) => a.clave),
      });
  }

  const clave = `tareas/${hoy}`;
  if (u.tareas && deManana && d.tareas.length && !d.enviados.includes(clave)) {
    const n = d.tareas.length;
    const titulos = d.tareas
      .slice(0, MAX_TAREAS)
      .map((t) => (t.fecha < hoy ? `${t.titulo} (atrasada)` : t.titulo));
    if (n > MAX_TAREAS) titulos.push(`y ${n - MAX_TAREAS} más`);
    lista.push({
      titulo: n === 1 ? '1 tarea pendiente' : `${n} tareas pendientes`,
      texto: titulos.join('\n'),
      pantalla: 'tareas',
      claves: [clave],
    });
  }
  return lista;
}

/** Formato que entiende el service worker de Angular. */
export function cuerpo(m: Pick<Mensaje, 'titulo' | 'texto' | 'pantalla'>): string {
  return JSON.stringify({
    notification: {
      title: m.titulo,
      body: m.texto,
      icon: 'icons/icon-192.png',
      tag: m.pantalla,
      renotify: true,
      lang: 'es',
      data: {
        onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url: m.pantalla } },
      },
    },
  });
}
