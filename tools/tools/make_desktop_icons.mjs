// Iconos de la aplicacion de escritorio, en los tamanos que pide
// electron-builder para Linux (una carpeta con NxN.png) y Windows/macOS.
// Ejecutar desde la raiz del proyecto:  node tools/make_desktop_icons.mjs
import pw from '/opt/node-tools/node_modules/playwright/index.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'packaging/desktop/iconos');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = createServer(async (req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file)); } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const BG = 'radial-gradient(120% 120% at 50% 15%, #22365F 0%, #121A2E 65%, #0B1120 100%)';
const html = (size) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden}
  .bg{width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
    background:${BG};border-radius:${Math.round(size * 0.2)}px}
  .s{position:relative;width:${Math.round(size * 0.8)}px;height:${Math.round(size * 0.8)}px;
    display:flex;align-items:center;justify-content:center}
  .s img{position:absolute;height:${Math.round(size * 0.68)}px;
    filter:drop-shadow(0 ${Math.max(1, Math.round(size * 0.012))}px ${Math.max(2, Math.round(size * 0.03))}px rgba(0,0,0,.6))}
  .a{transform:rotate(-16deg) translate(-${Math.round(size * 0.11)}px,${Math.round(size * 0.02)}px)}
  .b{transform:rotate(10deg) translate(${Math.round(size * 0.1)}px,-${Math.round(size * 0.015)}px)}
</style></head><body><div class="bg"><div class="s">
  <img class="a" src="${base}/assets/cards/classic/blue_skip.svg">
  <img class="b" src="${base}/assets/cards/classic/red_7.svg">
</div></div></body></html>`;

const b = await pw.chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
for (const size of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
  const ctx = await b.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(html(size), { waitUntil: 'networkidle' });
  await p.waitForTimeout(140);
  await p.screenshot({ path: path.join(OUT, `${size}x${size}.png`), omitBackground: true });
  await ctx.close();
}
await b.close(); srv.close();
fs.copyFileSync(path.join(OUT, '512x512.png'), path.join(OUT, 'icon-512.png'));
console.log('iconos de escritorio en packaging/desktop/iconos');
