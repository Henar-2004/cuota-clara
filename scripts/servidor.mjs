import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { actualizar } from './actualizar.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(RAIZ, 'public');
const PUERTO = Number(process.env.PORT) || 4321;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
try { process.loadEnvFile(path.join(RAIZ, '.env')); } catch {}

const refrescar = () => actualizar().then((d) => console.log(`Datos listos: ${d.partidos.length} partidos.`))
  .catch((e) => console.error('No se pudieron actualizar las cuotas (¿hay internet?). Se muestran las últimas guardadas.', e.message));

const servidor = http.createServer(async (req, res) => {
  try {
    const ruta = path.join(PUB, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (ruta !== PUB + path.sep && !ruta.startsWith(PUB + path.sep)) throw 0;
    const f = ruta.endsWith(path.sep) ? path.join(ruta, 'index.html') : ruta;
    const cuerpo = await readFile(f);
    res.writeHead(200, { 'content-type': (TIPOS[path.extname(f)] ?? 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(cuerpo);
  } catch { res.writeHead(404); res.end('No encontrado'); }
});
const url = `http://localhost:${PUERTO}`;
const abrir = () => { if (process.argv.includes('--abrir')) exec(`start "" "${url}"`); };
servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('La app ya estaba abierta.'); abrir(); setTimeout(() => process.exit(0), 1500); } else throw e;
});
servidor.listen(PUERTO, '127.0.0.1', async () => {
  console.log(`Cuota Clara: ${url}\nDescargando cuotas...`);
  await refrescar();
  abrir();
  setInterval(refrescar, 3600e3);
});
