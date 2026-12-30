import type { Tarea, Unidad } from './bd-local';

/** Las fechas son textos AAAA-MM-DD: sin horas no hay líos de zona horaria y se comparan solas. */
export function hoy(): string {
  const d = new Date();
  return texto(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

const texto = (d: Date) => d.toISOString().slice(0, 10);

export function sumar(fecha: string, cantidad: number, unidad: Unidad): string {
  const [ano, mes, dia] = fecha.split('-').map(Number);
  if (unidad === 'dias' || unidad === 'semanas')
    return texto(new Date(Date.UTC(ano, mes - 1, dia + cantidad * (unidad === 'semanas' ? 7 : 1))));
  const meses = mes - 1 + cantidad * (unidad === 'anos' ? 12 : 1);
  // El 31 pasa al último día de los meses más cortos.
  const ultimo = new Date(Date.UTC(ano, meses + 1, 0)).getUTCDate();
  return texto(new Date(Date.UTC(ano, meses, Math.min(dia, ultimo))));
}

export function fechaCorta(fecha: string): string {
  return new Date(`${fecha}T00:00:00Z`).toLocaleDateString('es-ES', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function nombreDia(fecha: string, dia: string): string {
  if (fecha === dia) return 'Hoy';
  if (fecha === sumar(dia, 1, 'dias')) return 'Mañana';
  const nombre = new Date(`${fecha}T00:00:00Z`).toLocaleDateString('es-ES', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
  });
  return nombre[0].toUpperCase() + nombre.slice(1).replace(',', '');
}

/** Cuándo vuelve a tocar una tarea hecha en `hecha`, o null si no se repite. */
export function siguiente(
  tarea: Pick<Tarea, 'inicio' | 'fecha' | 'repetir_cada' | 'repetir_unidad' | 'repetir_desde'>,
  hecha: string,
): string | null {
  const { repetir_cada: cada, repetir_unidad: unidad } = tarea;
  if (!cada || !unidad) return null;
  if (tarea.repetir_desde === 'hecha') return sumar(hecha, cada, unidad);
  // Con mucho retraso se saltan las veces perdidas: no tiene sentido hacerla dos veces seguidas.
  const despuesDe = hecha > tarea.fecha ? hecha : tarea.fecha;
  let k = 1;
  while (sumar(tarea.inicio, k * cada, unidad) <= despuesDe) k++;
  return sumar(tarea.inicio, k * cada, unidad);
}

const UNA: Record<Unidad, string> = {
  dias: 'día',
  semanas: 'semana',
  meses: 'mes',
  anos: 'año',
};
export const VARIAS: Record<Unidad, string> = {
  dias: 'días',
  semanas: 'semanas',
  meses: 'meses',
  anos: 'años',
};

export function textoRepeticion(t: Pick<Tarea, 'repetir_cada' | 'repetir_unidad'>): string {
  if (!t.repetir_cada || !t.repetir_unidad) return '';
  return t.repetir_cada === 1
    ? `cada ${UNA[t.repetir_unidad]}`
    : `cada ${t.repetir_cada} ${VARIAS[t.repetir_unidad]}`;
}
