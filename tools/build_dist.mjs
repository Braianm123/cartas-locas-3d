// Copia a dist/ exactamente lo que se publica, nada mas. De ahi comen los dos
// empaquetados: packaging/android (Capacitor) y packaging/desktop (Electron).
// Ejecutar desde la raiz del proyecto:  node tools/build_dist.mjs [destino]

import fs from 'node:fs';
import path from 'node:path';
import { shipped_files } from './files.mjs';

const ROOT = process.cwd();
const DEST = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
if (DEST === ROOT) { console.error('el destino no puede ser la raiz del proyecto'); process.exit(1); }

// Se borra antes: si no, un archivo que ya no existe seguiria viajando dentro
// del APK para siempre.
fs.rmSync(DEST, { recursive: true, force: true });

const files = shipped_files(ROOT);
let bytes = 0;
for (const f of files) {
  const to = path.join(DEST, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
  bytes += fs.statSync(to).size;
}

// El service worker solo tiene sentido en la web: dentro de un APK o de
// Electron los archivos ya son locales y una cache a medias solo estorba.
const sw = path.join(ROOT, 'sw.js');
if (process.env.SIN_SW !== '1' && fs.existsSync(sw)) {
  fs.copyFileSync(sw, path.join(DEST, 'sw.js'));
  bytes += fs.statSync(sw).size;
} else {
  // Marca la copia como nativa: asi src/pwa.js no pide un sw.js que no viaja,
  // y la consola del APK no se llena de 404 que no significan nada.
  const idx = path.join(DEST, 'index.html');
  const html = fs.readFileSync(idx, 'utf8');
  fs.writeFileSync(idx, html.replace('<meta charset="utf-8">',
    '<meta charset="utf-8">\n<meta name="cartas-locas-nativa" content="1">'));
}

console.log(`dist listo en ${DEST}: ${files.length} archivos, ${(bytes / 1048576).toFixed(1)} MB`);
