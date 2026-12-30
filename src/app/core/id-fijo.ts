/**
 * Mismo texto, mismo identificador: si dos personas apuntan lo mismo sin cobertura
 * (la misma vez de una tarea, la lluvia de un día), al sincronizar queda uno solo.
 */
export async function idFijo(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto);
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', datos)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
