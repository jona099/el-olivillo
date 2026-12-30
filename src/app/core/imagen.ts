const LADO_MAXIMO = 1600;

/** Reduce la foto a unos 300 KB. Al redibujarla se pierden también sus datos ocultos, como el GPS. */
export async function comprimir(archivo: Blob): Promise<Blob> {
  const original = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(original.width, original.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(original.width * escala);
  lienzo.height = Math.round(original.height * escala);
  lienzo.getContext('2d')!.drawImage(original, 0, 0, lienzo.width, lienzo.height);
  original.close();
  return new Promise((bien, mal) =>
    lienzo.toBlob(
      (b) => (b ? bien(b) : mal(new Error('No se ha podido preparar la foto'))),
      'image/jpeg',
      0.75,
    ),
  );
}
