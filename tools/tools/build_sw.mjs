// Escribe sw.js con la lista de archivos que el juego necesita y una version
// derivada del contenido, para que el navegador cambie de cache cuando cambie
// algo. Ejecutar desde la raiz del proyecto:  node tools/build_sw.mjs
//
// No se escribe la lista a mano a proposito: un archivo olvidado significa una
// partida que no arranca sin conexion, y eso no se nota hasta que falla.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { shipped_files } from './files.mjs';

const ROOT = process.cwd();

const files = shipped_files(ROOT);
const h = crypto.createHash('sha256');
for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(ROOT, f))); }
const version = h.digest('hex').slice(0, 12);

// './' es la portada: sin ella, abrir la aplicacion instalada sin conexion
// daria un error de red antes de llegar a index.html.
const list = ['./', ...files];
const bytes = files.reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);

const out = `// GENERADO POR tools/build_sw.mjs — no editar a mano.
// ${list.length} entradas, ${(bytes / 1048576).toFixed(1)} MB.
const VERSION = '${version}';
const CACHE = 'cartas-locas-' + VERSION;
const FILES = ${JSON.stringify(list, null, 0)};

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // De una en una: si falla una sola, addAll tira todo el precargado abajo.
    await Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('cartas-locas-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo lo propio: la sala online y cualquier otra llamada salen sin tocar.
  if (url.origin !== self.location.origin) return;

  // Navegacion: red primero para coger la version nueva, cache si no hay red.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return await fetch(req); }
      catch { return (await caches.match('./')) || (await caches.match('index.html')) || Response.error(); }
    })());
    return;
  }

  // El codigo de la aplicacion va por red primero. Es la unica forma de que no
  // se mezclen versiones: la navegacion ya traia el index.html nuevo, pero si
  // sus modulos salian de una cache vieja, el HTML nuevo acababa ejecutando el
  // codigo anterior y reventaba buscando elementos que ya no existen. Pesa poco
  // y la cache sigue detras para cuando no haya red.
  const codigo = /\\.(?:js|css)$/.test(url.pathname) && !url.pathname.includes('/vendor/');
  if (codigo) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch (err) {
        return (await caches.match(req, { ignoreSearch: true }))
          || new Response('', { status: 504, statusText: 'sin conexion' });
      }
    })());
    return;
  }

  // Lo demas: cache primero. Son cartas, iconos y three.js, que no cambian
  // dentro de una version y pesan lo que pesan.
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'sin conexion' });
    }
  })());
});
`;

fs.writeFileSync(path.join(ROOT, 'sw.js'), out);
console.log(`sw.js escrito: ${list.length} entradas, ${(bytes / 1048576).toFixed(1)} MB, version ${version}`);
