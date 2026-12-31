export type Momento = 'amanecer' | 'dia' | 'atardecer' | 'noche';

/** Qué luz hay fuera, con el sol aproximado del centro de España: basta para pintar el cielo. */
export function momento(ahora: Date): Momento {
  const dia = (ahora.getTime() - new Date(ahora.getFullYear(), 0, 1).getTime()) / 86_400_000;
  // Medio día de luz: de 4,7 horas en diciembre a 7,5 en junio.
  const mitad = 6.1 + 1.4 * Math.sin((2 * Math.PI * (dia - 80)) / 365);
  const mediodia = 12.2 - ahora.getTimezoneOffset() / 60;
  const hora = ahora.getHours() + ahora.getMinutes() / 60;
  const desdeQueSale = hora - (mediodia - mitad);
  const hastaQueSePone = mediodia + mitad - hora;
  if (desdeQueSale < -0.5 || hastaQueSePone < -0.5) return 'noche';
  if (desdeQueSale < 1) return 'amanecer';
  return hastaQueSePone < 1 ? 'atardecer' : 'dia';
}

export function saludo(hora: number): string {
  if (hora >= 6 && hora < 14) return 'Buenos días';
  return hora >= 14 && hora < 21 ? 'Buenas tardes' : 'Buenas noches';
}
