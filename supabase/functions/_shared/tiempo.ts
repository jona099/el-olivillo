// Lo usan la app y la función que envía los avisos, para que las dos digan lo mismo.

export interface Umbrales {
  /** Vacío: de eso no se avisa. */
  helada_c: number | null;
  lluvia_mm: number | null;
  viento_kmh: number | null;
  tareas: boolean;
}

export const UMBRALES_INICIALES: Umbrales = {
  helada_c: 0,
  lluvia_mm: 10,
  viento_kmh: 40,
  tareas: true,
};

/** Respuesta de Open-Meteo. Algún valor puede faltar en las últimas horas. */
export interface Prevision {
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    precipitation: (number | null)[];
    precipitation_probability: (number | null)[];
    wind_gusts_10m: (number | null)[];
    weather_code: (number | null)[];
  };
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_sum: (number | null)[];
    precipitation_probability_max: (number | null)[];
    wind_gusts_10m_max: (number | null)[];
  };
}

export interface Punto {
  lat: number;
  lon: number;
}

/** Centro aproximado, a 1 km: sobra para la previsión y no revela dónde está la finca exactamente. */
export function centro(formas: { coordinates: unknown }[]): Punto | null {
  const puntos: [number, number][] = [];
  const recorrer = (c: unknown): void => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number') puntos.push([c[0], c[1]]);
    else c.forEach(recorrer);
  };
  formas.forEach((f) => recorrer(f.coordinates));
  if (!puntos.length) return null;
  const medio = (valores: number[]) =>
    Math.round(((Math.min(...valores) + Math.max(...valores)) / 2) * 100) / 100;
  return { lat: medio(puntos.map((p) => p[1])), lon: medio(puntos.map((p) => p[0])) };
}

export function urlPrevision({ lat, lon }: Punto): string {
  const parametros = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: 'Europe/Madrid',
    forecast_days: '7',
    hourly: 'temperature_2m,precipitation,precipitation_probability,wind_gusts_10m,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max',
  });
  return `https://api.open-meteo.com/v1/forecast?${parametros}`;
}

export interface Alerta {
  tipo: 'helada' | 'lluvia' | 'viento';
  /** AAAA-MM-DD */
  fecha: string;
  texto: string;
}

const numero = (n: number) =>
  String(Math.round(n * 10) / 10)
    .replace('.', ',')
    .replace('-', '−');

export function alertas({ daily }: Prevision, u: Umbrales): Alerta[] {
  return daily.time.flatMap((fecha, i) => {
    const [min, lluvia, viento] = [
      daily.temperature_2m_min[i],
      daily.precipitation_sum[i],
      daily.wind_gusts_10m_max[i],
    ];
    const lista: Alerta[] = [];
    if (u.helada_c != null && min != null && min <= u.helada_c)
      lista.push({ tipo: 'helada', fecha, texto: `Helada, mínima de ${numero(min)} °C` });
    if (u.lluvia_mm != null && lluvia != null && lluvia >= u.lluvia_mm)
      lista.push({ tipo: 'lluvia', fecha, texto: `Lluvia, ${numero(lluvia)} mm` });
    if (u.viento_kmh != null && viento != null && viento >= u.viento_kmh)
      lista.push({ tipo: 'viento', fecha, texto: `Viento, rachas de ${numero(viento)} km/h` });
    return lista;
  });
}
