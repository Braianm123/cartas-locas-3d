// Genera un unico archivo HTML con todo el juego dentro: estilos, los 21
// modulos de src/, three.js y las cuatro cartas del menu.
//
// Los modulos no se pueden pegar uno detras de otro sin mas: cada uno tiene su
// propio ambito y varios declaran nombres iguales ($, wait, clamp). Asi que
// cada uno entra en su propia funcion y deja lo que exporta en un registro,
// que es lo que hace un cargador de modulos, hecho a mano y sin red.
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');

// --------------------------------------------------------------- three.js
/** Convierte `export{a as A,b as B}` en el objeto que devuelve la funcion. */
function pares(lista) {
  return lista.split(',').map((p) => {
    const t = p.trim().split(/\s+as\s+/);
    return t.length === 2 ? [t[0].trim(), t[1].trim()] : [t[0].trim(), t[0].trim()];
  });
}

function empaquetar_three() {
  let core = leer('vendor/three.core.min.js');
  const exp_core = core.match(/export\s*\{([^}]*)\};?\s*$/);
  if (!exp_core) throw new Error('el core de three no acaba en export{}');
  const salida_core = pares(exp_core[1]).map(([loc, pub]) => `${JSON.stringify(pub)}:${loc}`);
  core = core.slice(0, exp_core.index) + `\nreturn {${salida_core.join(',')}};`;

  let mod = leer('vendor/three.module.js');
  const imp = mod.match(/import\s*\{([^}]*)\}\s*from\s*["'][^"']+["'];?/);
  if (!imp) throw new Error('three.module no importa del core como se esperaba');
  const entrada = pares(imp[1]).map(([pub, loc]) => `${JSON.stringify(pub)}:${loc}`);
  mod = mod.slice(0, imp.index) + `const {${entrada.join(',')}} = __CORE;` +
        mod.slice(imp.index + imp[0].length);

  const salidas = [];
  // Ojo con el orden: three.module.js empieza con `export{...}from"./core"`,
  // que vuelve a ofrecer lo del core sin llegar a declararlo aqui. Si se
  // quitara solo el `export{...}` quedaria un `from"./core";` suelto, que es
  // una cadena en mitad de la nada y no compila. Primero los reenvios.
  mod = mod.replace(/export\s*\{([^}]*)\}\s*from\s*["'][^"']+["'];?/g, (_, lista) => {
    for (const [de, pub] of pares(lista)) salidas.push(`${JSON.stringify(pub)}:__CORE[${JSON.stringify(de)}]`);
    return '';
  });
  mod = mod.replace(/export\s*\{([^}]*)\};?/g, (_, lista) => {
    for (const [loc, pub] of pares(lista)) salidas.push(`${JSON.stringify(pub)}:${loc}`);
    return '';
  });

  return `const __CORE = (function(){\n${core}\n})();\n` +
         `const __MOD = (function(__CORE){\n${mod}\nreturn {${salidas.join(',')}};\n})(__CORE);\n` +
         `const __THREE = Object.assign({}, __CORE, __MOD);\n`;
}

// ------------------------------------------------------- modulos del juego
const RE_IMPORT = /^import\s+(?:(\*\s+as\s+\w+)|(\{[\s\S]*?\}))\s+from\s+['"]([^'"]+)['"];?/gm;

function analizar(nombre) {
  const texto = leer('src/' + nombre);
  const deps = [];
  // Lo que el modulo ya trae a su ambito, para no declararlo dos veces: un
  // modulo puede importar algo y ademas volver a ofrecerlo.
  const declarados = new Set();
  let cuerpo = texto.replace(RE_IMPORT, (_, estrella, llaves, ruta) => {
    const base = path.basename(ruta);
    if (ruta.includes('vendor/')) {
      const n = estrella.replace(/^\*\s+as\s+/, '');
      declarados.add(n);
      return `const ${n} = __THREE;`;
    }
    deps.push(base);
    if (estrella) {
      const n = estrella.replace(/^\*\s+as\s+/, '');
      declarados.add(n);
      return `const ${n} = __M[${JSON.stringify(base)}];`;
    }
    const lista = llaves.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean)
      .map((s) => {
        const t = s.split(/\s+as\s+/);
        declarados.add((t[1] || t[0]).trim());
        return t.length === 2 ? `${t[0]}: ${t[1]}` : t[0];
      });
    return `const { ${lista.join(', ')} } = __M[${JSON.stringify(base)}];`;
  });

  const expuestos = new Set();
  // `export { a, b } from './x.js'` reexporta: se trae y se vuelve a ofrecer.
  cuerpo = cuerpo.replace(/^export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/gm, (_, lista, ruta) => {
    const base = path.basename(ruta);
    deps.push(base);
    const trozos = [];
    for (const p of lista.split(',')) {
      const t = p.trim().split(/\s+as\s+/);
      const de = t[0].trim(); const a = (t[1] || t[0]).trim();
      expuestos.add(a);
      // Si ya lo habia importado, se ofrece y ya esta: declararlo otra vez
      // seria un `const` repetido y el archivo entero no compilaria.
      if (declarados.has(a)) continue;
      declarados.add(a);
      trozos.push(`${de}: ${a}`);
    }
    if (!trozos.length) return '';
    return `const { ${trozos.join(', ')} } = __M[${JSON.stringify(base)}];`;
  });
  cuerpo = cuerpo.replace(/^export\s*\{([^}]*)\};?/gm, (_, lista) => {
    for (const p of lista.split(',')) {
      const t = p.trim().split(/\s+as\s+/);
      if (t[0].trim()) expuestos.add((t[1] || t[0]).trim());
    }
    return '';
  });
  cuerpo = cuerpo.replace(/^export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
    (_, tipo, nom) => { expuestos.add(nom); return `${tipo} ${nom}`; });

  return { nombre, deps: [...new Set(deps)], expuestos: [...expuestos], cuerpo };
}

const ARCHIVOS = fs.readdirSync(path.join(RAIZ, 'src')).filter((f) => f.endsWith('.js'));
const mods = new Map(ARCHIVOS.map((f) => [f, analizar(f)]));

// Orden de dependencias. Si hubiera un ciclo, mejor saberlo aqui que en el
// navegador, asi que se avisa en vez de seguir.
const orden = [];
const estado = new Map();
function visitar(n, pila) {
  if (estado.get(n) === 'listo') return;
  if (estado.get(n) === 'viendo') throw new Error('ciclo de modulos: ' + pila.concat(n).join(' -> '));
  estado.set(n, 'viendo');
  for (const d of mods.get(n).deps) {
    if (!mods.has(d)) throw new Error(`${n} importa ${d}, que no esta en src/`);
    visitar(d, pila.concat(n));
  }
  estado.set(n, 'listo');
  orden.push(n);
}
for (const f of ARCHIVOS) visitar(f, []);

let js = empaquetar_three() + '\nconst __M = {};\n';
for (const n of orden) {
  const m = mods.get(n);
  js += `\n// ---------------------------------------------------- src/${n}\n`;
  js += `__M[${JSON.stringify(n)}] = (function(){\n${m.cuerpo}\nreturn { ${m.expuestos.join(', ')} };\n})();\n`;
}

// ------------------------------------------------------------------- html
// Si el codigo llevara un </script> cerraria la etiqueta que lo envuelve y el
// resto se pintaria como texto. Se parte en dos para que no lo haga.
js = js.split('</script').join('<\\/script');

let html = leer('index.html');
const css = leer('styles.css');

// Las cuatro cartas del menu y el icono, metidas como datos.
const svg_datos = (p) => 'data:image/svg+xml;utf8,' + encodeURIComponent(leer(p));
html = html.replace(/src="(assets\/cards\/[^"]+)"/g, (_, p) => `src="${svg_datos(p)}"`);
html = html.replace(/<link rel="icon" href="(assets\/cards\/[^"]+)">/, (_, p) => `<link rel="icon" href="${svg_datos(p)}">`);
// Lo que no cabe o no hace falta sin servidor: iconos de instalacion y manifiesto.
html = html.replace(/^.*<link rel="(icon|apple-touch-icon|manifest)"[^>]*href="assets\/icons[^>]*>\n?/gm, '');
html = html.replace(/^.*<link rel="manifest"[^>]*>\n?/gm, '');
// Se sustituye con una funcion, nunca con una cadena: en el texto de
// reemplazo, $& y $' significan "lo que se acaba de encontrar", y el three
// minificado lleva esas dos letras juntas en su codigo. Pasandolo como cadena
// se colaba la etiqueta <script> entera en mitad de un calculo.
html = html.replace(/<link rel="stylesheet" href="styles.css">/, () => `<style>\n${css}\n</style>`);
html = html.replace(/<script type="module" src="src\/main\.js"><\/script>/,
  () => `<script type="module">\n${js}\n</script>`);
// El service worker necesita un servidor y un archivo aparte: aqui sobra.
html = html.replace(/\s*import\(['"]\.\/src\/pwa\.js['"]\)[\s\S]*?\);/g, '');

// Una nota al principio para quien abra el archivo y se pregunte que es.
html = html.replace(/^<!DOCTYPE html>/i, () => `<!DOCTYPE html>
<!--
  CARTAS LOCAS 3D - el juego entero en un solo archivo.

  Dentro va todo: los estilos, los 21 modulos de src/, three.js y las cartas
  del menu. No pide nada por red, asi que se puede abrir con doble clic y
  funciona sin conexion.

  Generado por tools/build_single.mjs; no se edita a mano. El codigo de verdad,
  en archivos separados y comodos de tocar, esta en
  https://github.com/Braianm123123/cartas-locas-3d

  Dos cosas que aqui no van igual que en la web:
   - Para jugar en linea hay que escribir la direccion del servidor entera, con
     https:// delante, porque abierto como archivo local no hay nada de donde
     deducirla.
   - El enlace de invitacion saldria como file://..., que no sirve para mandar
     a nadie. Para invitar, usa la version servida.
-->`);

const destino = path.join(RAIZ, 'entrega', 'cartas-locas-3d-completo.html');
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, html);
console.log(`un solo archivo: ${(Buffer.byteLength(html) / 1048576).toFixed(2)} MB, ${html.split('\n').length} lineas`);
console.log('orden de modulos:', orden.join(' '));
