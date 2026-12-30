/** Números y dinero como se escriben aquí. */
export const numero = (n: number, decimales = 2) =>
  n.toLocaleString('es-ES', { maximumFractionDigits: decimales });

export const euros = (n: number) =>
  n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });

export const kwh = (n: number) =>
  `${n.toLocaleString('es-ES', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} €/kWh`;

export const horaTexto = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** "enero 2027" a partir de AAAA-MM. */
export const mesTexto = (mes: string) =>
  new Date(`${mes}-01T00:00:00Z`).toLocaleDateString('es-ES', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
