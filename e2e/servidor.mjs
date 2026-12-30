// Sirve dist/ como GitHub Pages: bajo /el-olivillo/ y con 404.html en las rutas internas.
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../dist/el-olivillo/browser/', import.meta.url));
const TIPOS = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export async function servir() {
  const servidor = http.createServer((pedido, respuesta) => {
    const ruta = new URL(pedido.url, 'http://x').pathname.replace(/^\/el-olivillo\//, '');
    let archivo = path.join(RAIZ, ruta || 'index.html');
    const existe = archivo.startsWith(RAIZ) && existsSync(archivo) && statSync(archivo).isFile();
    if (!existe) archivo = path.join(RAIZ, 'index.html');
    respuesta.writeHead(existe ? 200 : 404, {
      'content-type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream',
    });
    createReadStream(archivo).pipe(respuesta);
  });
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
  return { url: `http://localhost:${servidor.address().port}/el-olivillo/`, servidor };
}
