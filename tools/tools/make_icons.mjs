// Genera los iconos PNG de la aplicacion a partir de los SVG del juego.
// Ejecutar desde la raiz del proyecto:  node tools/make_icons.mjs
// Levanta su propio servidor estatico y dibuja con Chromium (Playwright).

import pw from '/opt/node-tools/node_modules/playwright/index.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'assets/icons');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const srv = createServer(async (req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('no'); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

// `safe` deja mas margen: Android recorta el icono adaptativo en circulo y sin
// ese margen el dibujo pierde las esquinas.
function page({ size, safe, bg }) {
  const pad = Math.round(size * (safe ? 0.19 : 0.07));
  const inner = size - pad * 2;
  const radius = Math.round(size * 0.22);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden}
    .bg{width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
      background:${bg};border-radius:${safe ? 0 : radius}px}
    .stack{position:relative;width:${inner}px;height:${inner}px;display:flex;
      align-items:center;justify-content:center}
    .stack img{position:absolute;height:${Math.round(inner * 0.86)}px;
      filter:drop-shadow(0 ${Math.round(size * 0.015)}px ${Math.round(size * 0.035)}px rgba(0,0,0,.6))}
    .a{transform:rotate(-16deg) translate(-${Math.round(inner * 0.14)}px,${Math.round(inner * 0.03)}px)}
    .b{transform:rotate(10deg) translate(${Math.round(inner * 0.13)}px,-${Math.round(inner * 0.02)}px)}
  </style></head><body><div class="bg"><div class="stack">
    <img class="a" src="${base}/assets/cards/classic/blue_skip.svg">
    <img class="b" src="${base}/assets/cards/classic/red_7.svg">
  </div></div></body></html>`;
}

const BG = 'radial-gradient(120% 120% at 50% 15%, #22365F 0%, #121A2E 65%, #0B1120 100%)';
const jobs = [
  { name: 'icon-192.png', size: 192, safe: false, bg: BG },
  { name: 'icon-512.png', size: 512, safe: false, bg: BG },
  { name: 'icon-maskable-512.png', size: 512, safe: true, bg: BG },
  { name: 'apple-touch-icon.png', size: 180, safe: false, bg: BG },
  { name: 'favicon-64.png', size: 64, safe: false, bg: BG },
];

const b = await pw.chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--force-device-scale-factor=1'],
});
for (const j of jobs) {
  const ctx = await b.newContext({ viewport: { width: j.size, height: j.size }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(page(j), { waitUntil: 'networkidle' });
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(OUT, j.name), omitBackground: true });
  await ctx.close();
  console.log('escrito', j.name, `${j.size}x${j.size}`);
}
await b.close();
srv.close();
