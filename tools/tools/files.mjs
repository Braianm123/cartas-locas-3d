// Que archivos se publican. Lo usan build_sw.mjs y build_dist.mjs, para que la
// lista del service worker y la del empaquetado no se separen nunca.
import fs from 'node:fs';
import path from 'node:path';

// Lo que no viaja al dispositivo: pruebas, utilidades, documentacion, el
// servidor dedicado (se ejecuta aparte con Node) y los propios empaquetados.
const SKIP_DIRS = new Set(['tools', 'tests', 'docs', 'server', 'packaging', 'dist', 'node_modules', '.git']);
// package.json y su candado son para levantar el servidor y correr las
// pruebas: no pintan nada en la copia que se publica ni dentro del APK.
const SKIP_FILES = new Set(['README.md', 'sw.js', 'package.json', 'package-lock.json', 'vercel.json', 'render.yaml']);
const SKIP_EXT = new Set(['.md']);

export function shipped_files(root) {
  const out = [];
  (function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const rel = path.relative(root, path.join(dir, e.name));
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(rel.split(path.sep)[0])) continue;
        walk(path.join(dir, e.name));
      } else {
        if (SKIP_FILES.has(rel) || SKIP_EXT.has(path.extname(e.name))) continue;
        out.push(rel.split(path.sep).join('/'));
      }
    }
  })(root);
  return out;
}
