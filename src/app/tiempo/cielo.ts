/** Códigos de la OMM que da Open-Meteo, con su icono. */
export function cielo(codigo: number | null): { icono: string; texto: string } {
  if (codigo == null) return { icono: 'nubes', texto: 'Sin datos' };
  if (codigo === 0) return { icono: 'sol', texto: 'Despejado' };
  if (codigo <= 2) return { icono: 'sol-nubes', texto: 'Nubes y claros' };
  if (codigo === 3) return { icono: 'nubes', texto: 'Nublado' };
  if (codigo <= 48) return { icono: 'niebla', texto: 'Niebla' };
  if (codigo <= 57) return { icono: 'lluvia', texto: 'Llovizna' };
  if (codigo <= 67) return { icono: 'lluvia', texto: 'Lluvia' };
  if (codigo <= 77) return { icono: 'nieve', texto: 'Nieve' };
  if (codigo <= 82) return { icono: 'lluvia', texto: 'Chubascos' };
  if (codigo <= 86) return { icono: 'nieve', texto: 'Chubascos de nieve' };
  return { icono: 'tormenta', texto: 'Tormenta' };
}
