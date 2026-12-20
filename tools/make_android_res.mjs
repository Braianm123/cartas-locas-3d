// Iconos y pantalla de arranque del proyecto Android.
// Ejecutar desde la raiz del proyecto:  node tools/make_android_res.mjs
//
// Capacitor deja los suyos de muestra (un icono blanco de Capacitor y un
// splash en blanco): esto los sustituye por los del juego. Se vuelve a
// ejecutar cuando cambie el arte; `cap add android` ya no se repite.

import pw from '/opt/node-tools/node_modules/playwright/index.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RES = path.join(ROOT, 'packaging/android/android/app/src/main/res');
if (!fs.existsSync(RES)) {
  console.error(`no encuentro ${RES}. Ejecuta antes:  cd packaging/android && npx cap add android`);
  process.exit(1);
}

const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html', '.png': 'image/png' };
const srv = createServer(async (req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

const NAVY = 'radial-gradient(120% 120% at 50% 15%, #22365F 0%, #121A2E 65%, #0B1120 100%)';

function cards(size, scale, rounded, bg) {
  const inner = Math.round(size * scale);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden}
    .bg{width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
      background:${bg};${rounded ? `border-radius:${Math.round(size * 0.2)}px;` : ''}}
    .s{position:relative;width:${inner}px;height:${inner}px;display:flex;align-items:center;justify-content:center}
    .s img{position:absolute;height:${Math.round(inner * 0.86)}px;
      filter:drop-shadow(0 ${Math.max(1, Math.round(size * 0.015))}px ${Math.max(2, Math.round(size * 0.035))}px rgba(0,0,0,.6))}
    .a{transform:rotate(-16deg) translate(-${Math.round(inner * 0.14)}px,${Math.round(inner * 0.03)}px)}
    .b{transform:rotate(10deg) translate(${Math.round(inner * 0.13)}px,-${Math.round(inner * 0.02)}px)}
  </style></head><body><div class="bg"><div class="s">
    <img class="a" src="${base}/assets/cards/classic/blue_skip.svg">
    <img class="b" src="${base}/assets/cards/classic/red_7.svg">
  </div></div></body></html>`;
}

function splash(w, h) {
  const card = Math.round(Math.min(w, h) * 0.34);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;
      background:radial-gradient(90% 120% at 50% 35%, #22365F 0%, #121A2E 60%, #0B1120 100%)}
    .c{width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center}
    .s{position:relative;width:${card * 2}px;height:${card * 1.5}px;display:flex;align-items:center;justify-content:center}
    .s img{position:absolute;height:${card}px;filter:drop-shadow(0 10px 26px rgba(0,0,0,.6))}
    .a{transform:rotate(-16deg) translateX(-${Math.round(card * 0.42)}px)}
    .b{transform:rotate(10deg) translateX(${Math.round(card * 0.4)}px)}
  </style></head><body><div class="c"><div class="s">
    <img class="a" src="${base}/assets/cards/classic/blue_skip.svg">
    <img class="b" src="${base}/assets/cards/classic/red_7.svg">
  </div></div></body></html>`;
}

// Tamanos de Android. El icono adaptativo (foreground) se dibuja al 108 dp
// pero el sistema solo ensena los 72 dp centrales: por eso lleva mas margen.
const LAUNCHER = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const FOREGROUND = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
const SPLASH_PORT = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
const SPLASH_LAND = { mdpi: [480, 320], hdpi: [800, 480], xhdpi: [1280, 720], xxhdpi: [1600, 960], xxxhdpi: [1920, 1280] };

const b = await pw.chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
async function draw(html, w, h, out) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(160);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await p.screenshot({ path: out, omitBackground: true });
  await ctx.close();
}

let n = 0;
for (const [dpi, size] of Object.entries(LAUNCHER)) {
  await draw(cards(size, 0.78, true, NAVY), size, size, path.join(RES, `mipmap-${dpi}/ic_launcher.png`));
  await draw(cards(size, 0.70, false, NAVY), size, size, path.join(RES, `mipmap-${dpi}/ic_launcher_round.png`));
  n += 2;
}
for (const [dpi, size] of Object.entries(FOREGROUND)) {
  await draw(cards(size, 0.52, false, 'transparent'), size, size, path.join(RES, `mipmap-${dpi}/ic_launcher_foreground.png`));
  n += 1;
}
for (const [dpi, [w, h]] of Object.entries(SPLASH_PORT)) {
  await draw(splash(w, h), w, h, path.join(RES, `drawable-port-${dpi}/splash.png`));
  n += 1;
}
for (const [dpi, [w, h]] of Object.entries(SPLASH_LAND)) {
  await draw(splash(w, h), w, h, path.join(RES, `drawable-land-${dpi}/splash.png`));
  n += 1;
}
await draw(splash(1280, 720), 1280, 720, path.join(RES, 'drawable/splash.png'));
n += 1;
await b.close();
srv.close();

// El fondo del icono adaptativo venia en blanco.
fs.writeFileSync(path.join(RES, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#121A2E</color>\n</resources>\n`);

console.log(`${n} imagenes escritas en ${path.relative(ROOT, RES)}`);
