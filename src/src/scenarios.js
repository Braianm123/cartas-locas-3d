// Los 20 escenarios 3D: nueve planetas y once interiores.
//
// Cada uno decide el cielo, la niebla, el color y la fuerza de las tres luces,
// la textura del planeta o de la mesa, los objetos del decorado y el tipo de
// particulas que flotan en el aire. El mundo se construye sobre un grupo que se
// vacia entero al cambiar de escenario, asi que ninguno deja nada del anterior.
//
// Las medidas estan en las unidades del mundo: el planeta mide 12 de radio y su
// cima cae exactamente en la altura de juego, asi que un objeto colocado con
// `place` a 0.6 radianes del polo queda en la ladera que se ve en pantalla.
import * as THREE from '../vendor/three.module.js';

export const PLANET_R = 12.0;
export const TABLE_TOP_Y = -0.22;

/** Metadatos: lo que ve quien abre el selector. */
export const SCENARIOS = Object.freeze([
  { id: 'clasico', cat: 'planet', badge: 'Planeta', name: 'Isla Clásica', subtitle: 'Cielo azul y praderas', thumb: 'linear-gradient(180deg,#38bdf8 0%,#93e5ff 48%,#84cc16 49%,#22c55e 100%)', icon: '🌴' },
  { id: 'desierto', cat: 'planet', badge: 'Planeta', name: 'Desierto Dorado', subtitle: 'Pirámides y dunas', thumb: 'linear-gradient(180deg,#f97316 0%,#fdba74 48%,#eab308 49%,#b45309 100%)', icon: '🏜️' },
  { id: 'bosque', cat: 'planet', badge: 'Planeta', name: 'Bosque Encantado', subtitle: 'Hongos y luciérnagas', thumb: 'linear-gradient(180deg,#0f766e 0%,#34d399 48%,#15803d 49%,#064e3b 100%)', icon: '🍄' },
  { id: 'artico', cat: 'planet', badge: 'Planeta', name: 'Glaciar Ártico', subtitle: 'Auroras y nieve', thumb: 'linear-gradient(180deg,#6366f1 0%,#67e8f9 48%,#e0f2fe 49%,#38bdf8 100%)', icon: '❄️' },
  { id: 'volcan', cat: 'planet', badge: 'Planeta', name: 'Reino Volcánico', subtitle: 'Lava y obsidiana', thumb: 'linear-gradient(180deg,#450a0a 0%,#ea580c 48%,#292524 49%,#dc2626 100%)', icon: '🌋' },
  { id: 'espacio', cat: 'planet', badge: 'Planeta', name: 'Galaxia Neón', subtitle: 'Anillos y nebulosa', thumb: 'linear-gradient(180deg,#0f172a 0%,#6d28d9 48%,#22d3ee 52%,#1e1b4b 100%)', icon: '🪐' },
  { id: 'oceano', cat: 'planet', badge: 'Planeta', name: 'Océano Coral', subtitle: 'Arrecifes y burbujas', thumb: 'linear-gradient(180deg,#0369a1 0%,#06b6d4 48%,#0d9488 52%,#f472b6 100%)', icon: '🐠' },
  { id: 'dulce', cat: 'planet', badge: 'Planeta', name: 'Dulce Nube', subtitle: 'Caramelo y algodón', thumb: 'linear-gradient(180deg,#fbcfe8 0%,#f9a8d4 48%,#fef3c7 52%,#c084fc 100%)', icon: '🍩' },
  { id: 'ruinas', cat: 'planet', badge: 'Planeta', name: 'Ruinas Mayas', subtitle: 'Piedra y antorchas', thumb: 'linear-gradient(180deg,#14532d 0%,#3f6212 45%,#a8a29e 52%,#f59e0b 100%)', icon: '🗿' },
  { id: 'alfombra', cat: 'interior', badge: 'Piso', name: 'Piso de la Sala', subtitle: 'Alfombra cálida y sofá', thumb: 'linear-gradient(180deg,#f5e6d3 0%,#e2c6a4 44%,#c26d4f 50%,#7c5032 100%)', icon: '🧶' },
  { id: 'cafeteria', cat: 'interior', badge: 'Café', name: 'Cafetería Europea', subtitle: 'Mármol, latte y vitrina', thumb: 'linear-gradient(180deg,#fde68a 0%,#d6a26f 42%,#f8fafc 46%,#92400e 100%)', icon: '🥐' },
  { id: 'sala', cat: 'interior', badge: 'Mesa', name: 'Sala Acogedora', subtitle: 'Mesa de roble y sofás', thumb: 'linear-gradient(180deg,#fef3c7 0%,#d6a26f 48%,#9a5b32 52%,#5c3a21 100%)', icon: '🛋️' },
  { id: 'mesa', cat: 'interior', badge: 'Mesa', name: 'Mesa de Café', subtitle: 'Café rústico y madera', thumb: 'linear-gradient(180deg,#451a03 0%,#78350f 40%,#065f46 42%,#047857 100%)', icon: '☕' },
  { id: 'biblioteca', cat: 'interior', badge: 'Sala', name: 'Biblioteca Antigua', subtitle: 'Cuero verde y estanterías', thumb: 'linear-gradient(180deg,#451a03 0%,#713f12 42%,#065f46 48%,#022c22 100%)', icon: '📚' },
  { id: 'terraza', cat: 'interior', badge: 'Terraza', name: 'Terraza al Atardecer', subtitle: 'Luces cálidas y teca', thumb: 'linear-gradient(180deg,#7c2d12 0%,#fb923c 44%,#fde68a 49%,#78350f 100%)', icon: '🌇' },
  { id: 'nave', cat: 'interior', badge: 'Nave', name: 'Nave Espacial', subtitle: 'Puente holográfico', thumb: 'linear-gradient(180deg,#020617 0%,#1e293b 46%,#06b6d4 52%,#0f172a 100%)', icon: '🚀' },
  { id: 'lounge', cat: 'interior', badge: 'Mesa', name: 'Salón Lounge', subtitle: 'Mesa VIP y ciudad', thumb: 'linear-gradient(180deg,#064e3b 0%,#0f766e 40%,#78350f 45%,#022c22 100%)', icon: '🍸' },
  { id: 'taberna', cat: 'interior', badge: 'Mesa', name: 'Taberna Medieval', subtitle: 'Roble, velas y jarras', thumb: 'linear-gradient(180deg,#292524 0%,#57534e 36%,#78350f 44%,#451a03 100%)', icon: '🍺' },
  { id: 'zen', cat: 'interior', badge: 'Mesa', name: 'Jardín Zen', subtitle: 'Bambú, arena y cerezos', thumb: 'linear-gradient(180deg,#fce7f3 0%,#d6d3d1 42%,#eab308 46%,#a16207 100%)', icon: '🌸' },
  { id: 'arcade', cat: 'interior', badge: 'Mesa', name: 'Club Retro Arcade', subtitle: 'Rejilla neón ochentera', thumb: 'linear-gradient(180deg,#09090b 0%,#3b0764 46%,#06b6d4 52%,#ec4899 100%)', icon: '🕹️' },
]);

export const DEFAULT_SCENARIO = 'clasico';

/** El escenario pedido, o la isla clasica si el nombre no existe. */
export function get_scenario(id) {
  return SCENARIOS.find((s) => s.id === id) || SCENARIOS[0];
}

export function is_planet(id) { return get_scenario(id).cat === 'planet'; }

// ------------------------------------------------------------------ texturas
const ANISO = 4;

function finish(canvas, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (aniso) t.anisotropy = ANISO;
  return t;
}

function lienzo(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Cielo: un degradado vertical de tres paradas, con estrellas si hace falta. */
export function make_sky_tex(topCol, midCol, botCol, addStars) {
  const c = lienzo(512, 512);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, topCol);
  gr.addColorStop(0.55, midCol);
  gr.addColorStop(1, botCol);
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 512);
  if (addStars) {
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.65})`;
      g.beginPath();
      g.arc(Math.random() * 512, Math.random() * 420, 0.8 + Math.random() * 1.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  return finish(c, false);
}

/** Suelo del planeta: degradado radial, manchas alternas y vetas opcionales. */
export function make_planet_tex(stops, spotLight, spotDark, veinsColor) {
  const c = lienzo(512, 512);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(256, 256, 12, 256, 256, 260);
  for (const [at, col] of stops) gr.addColorStop(at, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 512);
  for (let s = 0; s < 220; s++) {
    g.fillStyle = s % 2 === 0 ? spotLight : spotDark;
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 24, 0, Math.PI * 2);
    g.fill();
  }
  if (veinsColor) {
    g.strokeStyle = veinsColor;
    g.lineWidth = 3;
    for (let v = 0; v < 22; v++) {
      g.beginPath();
      let x = Math.random() * 512, y = Math.random() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (Math.random() - 0.5) * 90;
        y += (Math.random() - 0.5) * 90;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  return finish(c, true);
}

function oak_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#c48f5a'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 140; i++) {
    g.strokeStyle = i % 3 === 0 ? 'rgba(92,54,24,0.22)' : 'rgba(235,195,140,0.18)';
    g.lineWidth = 2 + Math.random() * 5;
    const y = Math.random() * 1024;
    g.beginPath(); g.moveTo(0, y);
    g.bezierCurveTo(340, y + (Math.random() - 0.5) * 32, 680, y + (Math.random() - 0.5) * 32, 1024, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(72,40,18,0.45)'; g.lineWidth = 24;
  g.beginPath(); g.arc(512, 512, 476, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,236,200,0.28)'; g.lineWidth = 6;
  g.beginPath(); g.arc(512, 512, 438, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function cafe_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#7a4a24'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 120; i++) {
    g.strokeStyle = i % 2 === 0 ? 'rgba(42,20,6,0.28)' : 'rgba(210,160,105,0.14)';
    g.lineWidth = 2 + Math.random() * 4;
    const y = Math.random() * 1024;
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y + (Math.random() - 0.5) * 14); g.stroke();
  }
  // El camino de tela y los posavasos van horneados en la misma textura: dos
  // planos a la misma altura pelearian por el mismo pixel.
  g.fillStyle = 'rgba(235,218,188,0.85)';
  g.fillRect(0, 390, 1024, 244);
  g.strokeStyle = 'rgba(130,85,45,0.45)'; g.lineWidth = 4;
  g.strokeRect(0, 404, 1024, 216);
  g.fillStyle = 'rgba(92,52,24,0.65)';
  g.beginPath(); g.arc(210, 210, 58, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(820, 220, 54, 0, Math.PI * 2); g.fill();
  return finish(c, true);
}

function scifi_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#0f172a'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(34,211,238,0.14)'; g.lineWidth = 2;
  for (let p = 0; p < 1024; p += 64) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 1024); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(1024, p); g.stroke();
  }
  g.strokeStyle = '#22d3ee'; g.lineWidth = 10;
  g.beginPath(); g.arc(512, 512, 466, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(245,158,11,0.75)'; g.lineWidth = 6;
  g.setLineDash([42, 24]);
  g.beginPath(); g.arc(512, 512, 360, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(34,211,238,0.45)'; g.lineWidth = 4;
  g.beginPath(); g.arc(512, 512, 200, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function lounge_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(512, 512, 40, 512, 512, 520);
  gr.addColorStop(0, '#0f766e'); gr.addColorStop(0.75, '#064e3b'); gr.addColorStop(1, '#022c22');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  g.strokeStyle = 'rgba(245,158,11,0.65)'; g.lineWidth = 8;
  g.beginPath(); g.arc(512, 512, 464, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(254,240,138,0.28)'; g.lineWidth = 3;
  g.beginPath(); g.arc(512, 512, 220, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function tavern_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#5c3418'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 180; i++) {
    g.strokeStyle = i % 2 === 0 ? 'rgba(30,14,4,0.34)' : 'rgba(180,120,65,0.18)';
    g.lineWidth = 2 + Math.random() * 5;
    const y = Math.random() * 1024;
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y + (Math.random() - 0.5) * 18); g.stroke();
  }
  g.strokeStyle = 'rgba(28,14,6,0.55)'; g.lineWidth = 10;
  for (let p = 200; p < 1024; p += 200) {
    g.beginPath(); g.moveTo(0, p); g.lineTo(1024, p); g.stroke();
  }
  g.strokeStyle = 'rgba(120,90,60,0.45)'; g.lineWidth = 22;
  g.beginPath(); g.arc(512, 512, 470, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function zen_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#e7d5a8'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 160; i++) {
    g.strokeStyle = i % 2 === 0 ? 'rgba(161,98,7,0.16)' : 'rgba(255,250,235,0.22)';
    g.lineWidth = 3;
    const y = i * 6.4;
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
  }
  g.strokeStyle = 'rgba(133,77,14,0.38)'; g.lineWidth = 14;
  g.beginPath(); g.arc(512, 512, 456, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(244,114,182,0.42)'; g.lineWidth = 6;
  g.beginPath(); g.arc(512, 512, 340, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function arcade_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#09090b'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(6,182,212,0.35)'; g.lineWidth = 3;
  for (let p = 0; p < 1024; p += 64) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 1024); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(1024, p); g.stroke();
  }
  g.strokeStyle = '#ec4899'; g.lineWidth = 12;
  g.beginPath(); g.arc(512, 512, 466, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#22d3ee'; g.lineWidth = 6;
  g.beginPath(); g.arc(512, 512, 370, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function hardwood_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  const tones = ['#a47148', '#b07d52', '#95643c', '#bc8a5f'];
  const rows = 8;
  const h = 1024 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 180;
    for (let x = -256; x < 1280; x += 320) {
      g.fillStyle = tones[(r + Math.floor(x / 320) + 10) % tones.length];
      g.fillRect(x + offset, r * h, 320, h);
      g.strokeStyle = 'rgba(62,36,16,0.28)';
      g.lineWidth = 3;
      g.strokeRect(x + offset, r * h, 320, h);
    }
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = k % 2 === 0 ? 'rgba(68,39,18,0.12)' : 'rgba(245,215,176,0.12)';
      g.lineWidth = 2;
      const y = r * h + (k / 14) * h;
      g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y + (Math.random() - 0.5) * 4); g.stroke();
    }
  }
  const t = finish(c, true);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function rug_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#efe1cc';
  g.fillRect(0, 0, 1024, 1024);
  // Trama de tejido suave.
  for (let i = 0; i < 1024; i += 8) {
    g.fillStyle = i % 16 === 0 ? 'rgba(138,94,60,0.06)' : 'rgba(255,250,242,0.12)';
    g.fillRect(0, i, 1024, 3);
    g.fillRect(i, 0, 3, 1024);
  }
  // Marcos geometricos terracota y salvia.
  g.strokeStyle = '#c26d4f'; g.lineWidth = 36;
  g.strokeRect(48, 48, 928, 928);
  g.strokeStyle = '#4f7769'; g.lineWidth = 14;
  g.strokeRect(94, 94, 836, 836);
  g.strokeStyle = 'rgba(194,109,79,0.5)'; g.lineWidth = 8;
  g.strokeRect(130, 130, 764, 764);
  // Rombos bohemios centrados.
  g.save();
  g.translate(512, 512);
  g.strokeStyle = 'rgba(164,86,58,0.42)'; g.lineWidth = 10;
  for (const r of [240, 330]) {
    g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 1.15, 0); g.lineTo(0, r); g.lineTo(-r * 1.15, 0); g.closePath(); g.stroke();
  }
  g.strokeStyle = 'rgba(79,119,105,0.45)'; g.lineWidth = 6;
  g.beginPath(); g.arc(0, 0, 178, 0, Math.PI * 2); g.stroke();
  g.restore();
  return finish(c, true);
}

function marble_bistro_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(440, 420, 40, 512, 512, 540);
  gr.addColorStop(0, '#fcfaf5');
  gr.addColorStop(0.75, '#f0ebe1');
  gr.addColorStop(1, '#dfd7ca');
  g.fillStyle = gr;
  g.fillRect(0, 0, 1024, 1024);
  // Vetas delicadas de marmol gris-calido.
  for (let i = 0; i < 36; i++) {
    g.strokeStyle = i % 3 === 0 ? 'rgba(130,124,116,0.16)' : 'rgba(170,158,144,0.10)';
    g.lineWidth = 1.5 + Math.random() * 5;
    let x = Math.random() * 1024, y = Math.random() * 1024;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (Math.random() - 0.35) * 180;
      y += (Math.random() - 0.45) * 120;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.strokeStyle = 'rgba(202,154,68,0.78)'; g.lineWidth = 18;
  g.beginPath(); g.arc(512, 512, 476, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(120,86,42,0.28)'; g.lineWidth = 4;
  g.beginPath(); g.arc(512, 512, 434, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function checker_floor_tex() {
  const c = lienzo(512, 512);
  const g = c.getContext('2d');
  const s = 64;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#efe7d8' : '#3d2f28';
      g.fillRect(x * s, y * s, s, s);
    }
  }
  const t = finish(c, true);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

function chalkboard_tex() {
  const c = lienzo(512, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#1f2924';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(255,248,220,0.45)'; g.lineWidth = 4;
  g.strokeRect(16, 16, 480, 224);
  g.fillStyle = '#fef3c7';
  g.font = 'bold 42px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('CAFÉ & CARTAS', 256, 68);
  g.font = '600 22px system-ui, sans-serif';
  g.fillStyle = 'rgba(254,243,199,0.82)';
  g.fillText('Espresso · Latte · Croissant', 256, 120);
  g.fillText('Cappuccino · Matcha · Mocha', 256, 162);
  g.fillStyle = '#fbbf24';
  g.fillText('★  Abierto hoy  ★', 256, 206);
  return finish(c, true);
}

function library_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(512, 512, 40, 512, 512, 520);
  gr.addColorStop(0, '#145a46');
  gr.addColorStop(0.75, '#0b3d2e');
  gr.addColorStop(1, '#05261c');
  g.fillStyle = gr;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 3500; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 3);
  }
  g.strokeStyle = 'rgba(217,173,78,0.72)'; g.lineWidth = 10;
  g.beginPath(); g.arc(512, 512, 456, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4;
  g.beginPath(); g.arc(512, 512, 434, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(254,240,138,0.28)'; g.lineWidth = 3;
  g.beginPath(); g.arc(512, 512, 240, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

function bookshelf_tex() {
  const c = lienzo(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#331c0e';
  g.fillRect(0, 0, 512, 512);
  const cols = ['#7f1d1d', '#1e3a5f', '#14532d', '#78350f', '#581c87', '#9a3412', '#1f2937', '#854d0e'];
  for (let s = 0; s < 4; s++) {
    const baseY = 120 + s * 124;
    let x = 14;
    while (x < 492) {
      const w = 18 + Math.floor(Math.random() * 20);
      const h = 68 + Math.floor(Math.random() * 34);
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      g.fillRect(x, baseY - h, w, h);
      g.fillStyle = 'rgba(245,208,118,0.65)';
      g.fillRect(x + 2, baseY - h + 14, w - 4, 4);
      g.fillRect(x + 2, baseY - 18, w - 4, 3);
      x += w + 3;
    }
    g.fillStyle = '#5c3418';
    g.fillRect(0, baseY, 512, 16);
    g.fillStyle = 'rgba(255,220,170,0.14)';
    g.fillRect(0, baseY, 512, 3);
  }
  return finish(c, true);
}

function terrace_wood_tex() {
  const c = lienzo(1024, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#6c4223';
  g.fillRect(0, 0, 1024, 1024);
  const slats = 10;
  const sh = 1024 / slats;
  for (let i = 0; i < slats; i++) {
    g.fillStyle = i % 2 === 0 ? '#9c663d' : '#8f5b35';
    g.fillRect(0, i * sh + 5, 1024, sh - 10);
    g.fillStyle = 'rgba(255,224,178,0.14)';
    g.fillRect(0, i * sh + 6, 1024, 6);
    g.fillStyle = 'rgba(40,20,8,0.55)';
    g.fillRect(0, (i + 1) * sh - 5, 1024, 5);
  }
  g.strokeStyle = 'rgba(60,32,14,0.48)'; g.lineWidth = 22;
  g.beginPath(); g.arc(512, 512, 478, 0, Math.PI * 2); g.stroke();
  return finish(c, true);
}

// ------------------------------------------------------------------ montaje
//
// `w` es el mundo: trae las luces, los materiales compartidos, el grupo que se
// vacia y los ayudantes de colocacion. Cada rama escribe su escenario sobre el,
// y no toca nada mas.

export function build_scenario(id, w) {
  const meta = get_scenario(id);
  const G = w.group;
  const planet = meta.cat === 'planet';

  if (meta.id === 'clasico') {
    w.sky('#96ebff', '#2da8ff', '#0b68d4', false);
    w.fog(0x52c4ff, 28, 72);
    w.hemi.color.setHex(0xe4f7ff); w.hemi.groundColor.setHex(0x4ca61e); w.hemi.intensity = 0.92;
    w.sun.color.setHex(0xfff8dc); w.sun.intensity = 0.92;
    w.beams_mat.color.setHex(0xfff8b5); w.beams_mat.opacity = 0.85;
    w.halo_mat.color.setHex(0x7dd3fc); w.halo_mat.opacity = 0.16;
    w.planet_mat.map = make_planet_tex([[0, '#d2e62e'], [0.22, '#98cc24'], [0.46, '#3ea833'], [0.7, '#24782b'], [1, '#0b4d9c']], 'rgba(255,248,110,0.14)', 'rgba(35,135,25,0.14)', null);
    w.planet_mat.roughness = 0.78; w.planet_mat.metalness = 0.02;

    w.cloud(-10.5, 5.2, -11.2, 1.25);
    w.cloud(11.0, 4.4, -10.8, 1.45);
    w.cloud(-13.2, 0.4, -7.2, 1.0);
    w.cloud(13.5, 0.8, -6.5, 1.05);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9cb9e, roughness: 0.9 });
    for (const pt of [[-2.2, 0.44], [2.1, 0.42], [-0.5, 0.34]]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.46), stoneMat);
      w.place(slab, pt[0], pt[1], 0.02); G.add(slab);
    }
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x3ea82b, roughness: 0.68, flatShading: true });
    for (const pt of [[-2.35, 0.58, 2.1], [2.65, 0.54, 2.3], [-2.8, 0.68, 1.4], [2.25, 0.64, 1.5]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.66, pt[2], 4), pineMat);
      w.place(cone, pt[0], pt[1], pt[2] * 0.42); G.add(cone);
    }
    const temple = new THREE.Group();
    const tBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 1.3), new THREE.MeshStandardMaterial({ color: 0xdfd0a6, roughness: 0.8 }));
    tBody.position.y = 0.48; temple.add(tBody);
    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.74, 4), new THREE.MeshStandardMaterial({ color: 0xcab47a, roughness: 0.75 }));
    tRoof.rotation.y = Math.PI / 4; tRoof.position.y = 1.28; temple.add(tRoof);
    w.place(temple, -1.78, 0.54, 0); G.add(temple);

    const towerMat = new THREE.MeshStandardMaterial({ color: 0x2c8be0, roughness: 0.5, transparent: true, opacity: 0.76 });
    for (let i = -3; i <= 3; i++) {
      const h = 2.4 + (Math.abs(i) % 2) * 1.2 + (i === 0 ? 0.7 : 0);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 1.1), towerMat);
      w.place(tw, -Math.PI / 2 + i * 0.22, 0.66, h * 0.4); G.add(tw);
    }
  } else if (meta.id === 'desierto') {
    w.sky('#fde68a', '#fb923c', '#7c2d12', false);
    w.fog(0xfb923c, 26, 70);
    w.hemi.color.setHex(0xffedd5); w.hemi.groundColor.setHex(0xb45309); w.hemi.intensity = 1.0;
    w.sun.color.setHex(0xffdf80); w.sun.intensity = 1.0;
    w.beams_mat.color.setHex(0xffb703); w.beams_mat.opacity = 0.78;
    w.halo_mat.color.setHex(0xf59e0b); w.halo_mat.opacity = 0.22;
    w.planet_mat.map = make_planet_tex([[0, '#fde047'], [0.24, '#eab308'], [0.52, '#d97706'], [0.78, '#92400e'], [1, '#451a03']], 'rgba(255,240,180,0.16)', 'rgba(180,83,9,0.18)', null);
    w.planet_mat.roughness = 0.92; w.planet_mat.metalness = 0.0;

    w.cloud(-10, 4.8, -11, 1.2, 0xffedd5);
    w.cloud(10.5, 4.1, -11, 1.35, 0xfed7aa);
    const pyrMat = new THREE.MeshStandardMaterial({ color: 0xe6b566, roughness: 0.85, flatShading: true });
    for (const pt of [[-1.8, 0.62, 2.3, 1.6], [-1.35, 0.66, 1.6, 1.2], [2.15, 0.62, 2.1, 1.5]]) {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(pt[3], pt[2], 4), pyrMat);
      w.place(pyr, pt[0], pt[1], pt[2] * 0.42); pyr.rotateY(Math.PI / 4); G.add(pyr);
    }
    const cacMat = new THREE.MeshStandardMaterial({ color: 0x3f8f29, roughness: 0.8 });
    for (const pt of [[-2.5, 0.56], [2.7, 0.52], [-0.4, 0.62], [0.45, 0.58]]) {
      const c = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.2, 8), cacMat);
      stem.position.y = 0.6; c.add(stem);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.55, 8), cacMat);
      arm.position.set(0.28, 0.72, 0); arm.rotation.z = -0.8; c.add(arm);
      w.place(c, pt[0], pt[1], 0); G.add(c);
    }
    w.particles('dust', 0xffe4b5, 90, 24, 12, -10, 0.14);
  } else if (meta.id === 'bosque') {
    w.sky('#6ee7b7', '#0f766e', '#042f2e', false);
    w.fog(0x0d5c56, 26, 70);
    w.hemi.color.setHex(0xa7f3d0); w.hemi.groundColor.setHex(0x064e3b); w.hemi.intensity = 0.95;
    w.sun.color.setHex(0xd1fae5); w.sun.intensity = 0.85;
    w.accent.color.setHex(0x34d399); w.accent.intensity = 1.0;
    w.beams_mat.color.setHex(0x6ee7b7); w.beams_mat.opacity = 0.62;
    w.halo_mat.color.setHex(0x34d399); w.halo_mat.opacity = 0.22;
    w.planet_mat.map = make_planet_tex([[0, '#4ade80'], [0.25, '#16a34a'], [0.52, '#0f766e'], [0.8, '#064e3b'], [1, '#022c22']], 'rgba(110,231,183,0.12)', 'rgba(6,78,59,0.2)', 'rgba(94,234,212,0.45)');
    w.planet_mat.roughness = 0.8; w.planet_mat.metalness = 0.04;

    const capCols = [0x38bdf8, 0xc084fc, 0xfbbf24, 0xf472b6];
    [[-2.2, 0.56, 1.5], [2.4, 0.54, 1.6], [-1.7, 0.62, 1.2], [1.85, 0.60, 1.25], [2.8, 0.62, 1.1]].forEach((pt, idx) => {
      const mush = new THREE.Group();
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * pt[2], 0.24 * pt[2], 0.95 * pt[2], 10), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      st.position.y = 0.45 * pt[2]; mush.add(st);
      const col = capCols[idx % capCols.length];
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55 * pt[2], 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
      cap.position.y = 0.85 * pt[2]; mush.add(cap);
      w.place(mush, pt[0], pt[1], 0); G.add(mush);
    });
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.72, flatShading: true });
    for (const pt of [[-2.65, 0.64, 2.2], [-1.3, 0.65, 1.9], [1.35, 0.65, 2.0]]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.72, pt[2], 5), treeMat);
      w.place(t, pt[0], pt[1], pt[2] * 0.42); G.add(t);
    }
    w.particles('firefly', 0xfef08a, 85, 22, 11, -8, 0.16);
  } else if (meta.id === 'artico') {
    w.sky('#bae6fd', '#6366f1', '#1e1b4b', true);
    w.fog(0x7dd3fc, 28, 72);
    w.hemi.color.setHex(0xe0f2fe); w.hemi.groundColor.setHex(0x38bdf8); w.hemi.intensity = 1.05;
    w.sun.color.setHex(0xffffff); w.sun.intensity = 0.9;
    w.beams_mat.color.setHex(0xa5f3fc); w.beams_mat.opacity = 0.42;
    w.halo_mat.color.setHex(0x38bdf8); w.halo_mat.opacity = 0.25;
    w.aurora.visible = true;
    w.planet_mat.map = make_planet_tex([[0, '#f8fafc'], [0.32, '#e0f2fe'], [0.58, '#7dd3fc'], [0.82, '#0284c7'], [1, '#0c4a6e']], 'rgba(255,255,255,0.2)', 'rgba(56,189,248,0.16)', 'rgba(255,255,255,0.65)');
    w.planet_mat.roughness = 0.42; w.planet_mat.metalness = 0.08;

    const iceMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.18, roughness: 0.15, metalness: 0.12, transparent: true, opacity: 0.88, flatShading: true });
    for (const pt of [[-2.35, 0.58, 2.5], [-1.95, 0.64, 1.8], [2.45, 0.56, 2.6], [2.0, 0.64, 1.7], [0, 0.66, 1.9]]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.62, pt[2], 5), iceMat);
      w.place(sp, pt[0], pt[1], pt[2] * 0.42); G.add(sp);
    }
    const igloo = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 }));
    w.place(igloo, -1.38, 0.58, 0); G.add(igloo);
    w.particles('snow', 0xffffff, 130, 26, 14, -10, 0.15);
  } else if (meta.id === 'volcan') {
    w.sky('#fb923c', '#991b1b', '#1c1917', false);
    w.fog(0x450a0a, 24, 65);
    w.hemi.color.setHex(0xfdba74); w.hemi.groundColor.setHex(0x7c2d12); w.hemi.intensity = 0.9;
    w.sun.color.setHex(0xff7849); w.sun.intensity = 0.95;
    w.accent.color.setHex(0xff4500); w.accent.intensity = 1.3;
    w.beams_mat.color.setHex(0xf97316); w.beams_mat.opacity = 0.55;
    w.halo_mat.color.setHex(0xef4444); w.halo_mat.opacity = 0.28;
    w.planet_mat.map = make_planet_tex([[0, '#44403c'], [0.3, '#292524'], [0.6, '#1c1917'], [0.85, '#7f1d1d'], [1, '#450a0a']], 'rgba(234,88,12,0.16)', 'rgba(28,25,23,0.28)', '#ff6b00');
    w.planet_mat.roughness = 0.88; w.planet_mat.metalness = 0.08;

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9, flatShading: true });
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a00 });
    for (const pt of [[-2.1, 0.60, 2.3], [2.25, 0.58, 2.4]]) {
      const v = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 1.05, pt[2], 7), rockMat);
      cone.position.y = pt[2] * 0.45; v.add(cone);
      const crater = new THREE.Mesh(new THREE.CircleGeometry(0.36, 10), lavaMat);
      crater.rotation.x = -Math.PI / 2; crater.position.y = pt[2] * 0.9 + 0.02; v.add(crater);
      w.place(v, pt[0], pt[1], 0); G.add(v);
    }
    for (const pt of [[-2.6, 0.56, 1.9], [2.7, 0.54, 1.8], [-1.35, 0.64, 1.5], [1.4, 0.64, 1.6]]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, pt[2], 5), rockMat);
      w.place(spire, pt[0], pt[1], pt[2] * 0.42); G.add(spire);
    }
    w.particles('ember', 0xff8c00, 110, 22, 12, -8, 0.16);
  } else if (meta.id === 'espacio') {
    w.sky('#4c1d95', '#1e1b4b', '#020617', true);
    w.fog(0x0f172a, 30, 75);
    w.hemi.color.setHex(0xc4b5fd); w.hemi.groundColor.setHex(0x0891b2); w.hemi.intensity = 0.95;
    w.sun.color.setHex(0xe0f2fe); w.sun.intensity = 0.9;
    w.accent.color.setHex(0x22d3ee); w.accent.intensity = 1.2;
    w.beams_mat.color.setHex(0xc084fc); w.beams_mat.opacity = 0.36;
    w.halo_mat.color.setHex(0x22d3ee); w.halo_mat.opacity = 0.3;
    w.ring.visible = true;
    w.planet_mat.map = make_planet_tex([[0, '#312e81'], [0.32, '#1e1b4b'], [0.6, '#0f172a'], [0.82, '#155e75'], [1, '#020617']], 'rgba(34,211,238,0.14)', 'rgba(232,121,249,0.14)', '#22d3ee');
    w.planet_mat.roughness = 0.35; w.planet_mat.metalness = 0.35;

    const cryCols = [0x22d3ee, 0xe879f9, 0x818cf8];
    [[-2.2, 0.58, 1.8], [2.3, 0.58, 1.9], [-1.5, 0.64, 1.4], [1.6, 0.64, 1.4]].forEach((pt, idx) => {
      const c = cryCols[idx % 3];
      const cry = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.5 }),
      );
      cry.scale.set(0.75, pt[2], 0.75);
      w.place(cry, pt[0], pt[1], pt[2] * 0.48); G.add(cry);
    });
    w.particles('star', 0x67e8f9, 150, 34, 18, -14, 0.18);
  } else if (meta.id === 'oceano') {
    w.sky('#0284c7', '#06b6d4', '#083344', false);
    w.fog(0x0891b2, 24, 66);
    w.hemi.color.setHex(0xa5f3fc); w.hemi.groundColor.setHex(0x0d9488); w.hemi.intensity = 1.0;
    w.sun.color.setHex(0xe0f2fe); w.sun.intensity = 0.85;
    w.accent.color.setHex(0x22d3ee); w.accent.intensity = 0.9;
    w.beams_mat.color.setHex(0x67e8f9); w.beams_mat.opacity = 0.45;
    w.halo_mat.color.setHex(0x22d3ee); w.halo_mat.opacity = 0.25;
    w.planet_mat.map = make_planet_tex([[0, '#2dd4bf'], [0.3, '#06b6d4'], [0.6, '#0284c7'], [0.85, '#0369a1'], [1, '#082f49']], 'rgba(103,232,249,0.18)', 'rgba(8,51,68,0.18)', 'rgba(240,253,250,0.28)');
    w.planet_mat.roughness = 0.35; w.planet_mat.metalness = 0.12;

    const coralCols = [0xf472b6, 0xfb923c, 0xa855f7, 0x34d399];
    [[-2.2, 0.56, 1.8], [2.3, 0.56, 1.9], [-1.5, 0.62, 1.4], [1.6, 0.62, 1.5], [2.7, 0.62, 1.3]].forEach((pt, idx) => {
      const coral = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45 * pt[2], 0),
        new THREE.MeshStandardMaterial({ color: coralCols[idx % 4], roughness: 0.65 }),
      );
      coral.scale.set(0.7, 1.3, 0.7);
      w.place(coral, pt[0], pt[1], pt[2] * 0.4); G.add(coral);
    });
    w.particles('ember', 0xe0f2fe, 110, 26, 14, -10, 0.17);
  } else if (meta.id === 'dulce') {
    w.sky('#fef3c7', '#fbcfe8', '#c084fc', false);
    w.fog(0xfbcfe8, 28, 72);
    w.hemi.color.setHex(0xffffff); w.hemi.groundColor.setHex(0xf9a8d4); w.hemi.intensity = 1.05;
    w.sun.color.setHex(0xfffbeb); w.sun.intensity = 0.9;
    w.beams_mat.color.setHex(0xfef08a); w.beams_mat.opacity = 0.5;
    w.halo_mat.color.setHex(0xf472b6); w.halo_mat.opacity = 0.22;
    w.planet_mat.map = make_planet_tex([[0, '#fef3c7'], [0.28, '#fbcfe8'], [0.58, '#f9a8d4'], [0.82, '#c084fc'], [1, '#7e22ce']], 'rgba(255,255,255,0.28)', 'rgba(244,114,182,0.16)', null);
    w.planet_mat.roughness = 0.68; w.planet_mat.metalness = 0.02;

    w.cloud(-10.2, 5.0, -11, 1.3, 0xfff1f2);
    w.cloud(10.6, 4.2, -10.8, 1.4, 0xfef3c7);
    const candyCols = [0xf43f5e, 0x38bdf8, 0xfacc15, 0xa855f7];
    [[-2.2, 0.58], [2.3, 0.56], [-1.5, 0.64], [1.7, 0.62]].forEach((pt, idx) => {
      const pop = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      stick.position.y = 0.65; pop.add(stick);
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.2, 10, 20), new THREE.MeshStandardMaterial({ color: candyCols[idx % 4], roughness: 0.35 }));
      head.position.y = 1.45; pop.add(head);
      w.place(pop, pt[0], pt[1], 0); G.add(pop);
    });
    w.particles('firefly', 0xffffff, 80, 24, 12, -10, 0.16);
  } else if (meta.id === 'ruinas') {
    w.sky('#bbf7d0', '#166534', '#052e16', false);
    w.fog(0x14532d, 26, 68);
    w.hemi.color.setHex(0xfef08a); w.hemi.groundColor.setHex(0x14532d); w.hemi.intensity = 0.95;
    w.sun.color.setHex(0xffedd5); w.sun.intensity = 0.95;
    w.accent.color.setHex(0xf59e0b); w.accent.intensity = 1.1;
    w.beams_mat.color.setHex(0xfde047); w.beams_mat.opacity = 0.45;
    w.halo_mat.color.setHex(0x4ade80); w.halo_mat.opacity = 0.2;
    w.planet_mat.map = make_planet_tex([[0, '#a8a29e'], [0.28, '#57534e'], [0.55, '#3f6212'], [0.82, '#166534'], [1, '#052e16']], 'rgba(250,204,21,0.12)', 'rgba(20,83,45,0.25)', 'rgba(168,162,158,0.45)');
    w.planet_mat.roughness = 0.88; w.planet_mat.metalness = 0.04;

    const ruinsMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.9, flatShading: true });
    for (const pt of [[-2.1, 0.58], [2.2, 0.56]]) {
      const pyr = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 2.1), ruinsMat); b1.position.y = 0.3; pyr.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 1.4), ruinsMat); b2.position.y = 0.9; pyr.add(b2);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.8), ruinsMat); b3.position.y = 1.45; pyr.add(b3);
      w.place(pyr, pt[0], pt[1], 0); G.add(pyr);
    }
    // Antorchas a los pies de cada piramide: la llama es lo unico que da calor
    // a una ladera tan verde.
    for (const pt of [[-1.75, 0.52], [2.55, 0.5]]) {
      const torch = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }));
      post.position.y = 0.75; torch.add(post);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      fire.position.y = 1.72; torch.add(fire);
      w.place(torch, pt[0], pt[1], 0); G.add(torch);
    }
    w.particles('firefly', 0xfbbf24, 90, 24, 12, -8, 0.16);
  } else if (meta.id === 'alfombra') {
    w.sky('#fff7ed', '#ead4bb', '#b48a62', false);
    w.fog(0xdec6ab, 28, 66);
    w.hemi.color.setHex(0xfffaf0); w.hemi.groundColor.setHex(0x8a5d3b); w.hemi.intensity = 1.08;
    w.sun.color.setHex(0xffebd0); w.sun.intensity = 0.92;
    w.accent.color.setHex(0xffd699); w.accent.intensity = 0.72;

    // Piso completo de madera: la partida se juega directamente en el suelo de la sala.
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      new THREE.MeshStandardMaterial({ map: hardwood_tex(), roughness: 0.72 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = TABLE_TOP_Y - 0.08;
    G.add(floor);

    // Alfombra tejida gruesa sobre la que descansan las cartas.
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.08, 13.4),
      [
        new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.95 }),
        new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.95 }),
        new THREE.MeshStandardMaterial({ map: rug_tex(), roughness: 0.94 }),
        new THREE.MeshStandardMaterial({ color: 0x8f4e38, roughness: 0.98 }),
        new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.95 }),
        new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.95 }),
      ],
    );
    rug.position.set(0, TABLE_TOP_Y - 0.04, 0);
    G.add(rug);

    // Pared trasera con zocalo de madera blanca.
    const wall = new THREE.Mesh(new THREE.BoxGeometry(44, 16, 0.6), new THREE.MeshStandardMaterial({ color: 0xf4eadc, roughness: 0.92 }));
    wall.position.set(0, TABLE_TOP_Y + 7.9, -10.8); G.add(wall);
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(44, 0.75, 0.16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
    baseboard.position.set(0, TABLE_TOP_Y + 0.3, -10.45); G.add(baseboard);

    // Sofa amplio con respaldo, cojines y almohadas decorativas.
    const sofa = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color: 0x4f7769, roughness: 0.9 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.7 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.0, 3.0), fabric);
    base.position.set(0, 0.85, 0); sofa.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.3, 0.75), fabric);
    back.position.set(0, 1.9, -1.12); sofa.add(back);
    for (const ax of [-5.5, 5.5]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 3.0), fabric);
      arm.position.set(ax, 1.35, 0); sofa.add(arm);
    }
    for (const [fx, fz] of [[-5.1, -1.1], [5.1, -1.1], [-5.1, 1.1], [5.1, 1.1]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.42, 10), wood);
      foot.position.set(fx, 0.21, fz); sofa.add(foot);
    }
    const pillowCols = [0xd97757, 0xeab308, 0xfef3c7];
    [[-3.9, 0.22], [-0.4, -0.14], [3.8, -0.22]].forEach(([px, rot], idx) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 0.45), new THREE.MeshStandardMaterial({ color: pillowCols[idx], roughness: 0.88 }));
      pil.position.set(px, 1.85, -0.45); pil.rotation.z = rot; pil.rotation.x = -0.18; sofa.add(pil);
    });
    sofa.position.set(-0.5, TABLE_TOP_Y - 0.08, -8.4);
    G.add(sofa);

    // Ventana soleada con marco y cortinas laterales.
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 0.22), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    winFrame.position.set(6.8, 5.2, -10.42); G.add(winFrame);
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.4), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    winGlass.position.set(6.8, 5.2, -10.28); G.add(winGlass);
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0xf7ede0, roughness: 0.92 });
    for (const cx of [4.1, 9.5]) {
      const curt = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.28), curtainMat);
      curt.position.set(cx, 4.8, -10.18); G.add(curt);
    }

    // Cuadro decorativo sobre el sofa.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 0.2), new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.72 }));
    frame.position.set(-2.6, 5.2, -10.42); G.add(frame);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.0), new THREE.MeshBasicMaterial({ color: 0xe8a87c }));
    art.position.set(-2.6, 5.2, -10.30); G.add(art);

    // Lampara de pie calida a la derecha y planta en maceta a la izquierda.
    const lamp = new THREE.Group();
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.14, 18), new THREE.MeshStandardMaterial({ color: 0xc29346, metalness: 0.72, roughness: 0.28 }));
    lampBase.position.y = 0.07; lamp.add(lampBase);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.4, 10), new THREE.MeshStandardMaterial({ color: 0xc29346, metalness: 0.72, roughness: 0.28 }));
    pole.position.y = 2.7; lamp.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.98, 1.25, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff5db, emissive: 0xffd080, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.85 }));
    shade.position.y = 5.4; lamp.add(shade);
    lamp.position.set(8.2, TABLE_TOP_Y - 0.08, -7.8);
    G.add(lamp);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.5, 1.15, 16), new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.85 }));
    pot.position.set(-8.6, TABLE_TOP_Y + 0.5, -7.6); G.add(pot);
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12), new THREE.MeshStandardMaterial({ color: 0x3b8c4e, roughness: 0.75 }));
    foliage.position.set(-8.6, TABLE_TOP_Y + 2.0, -7.6); G.add(foliage);

    // Pequena mesa auxiliar atras a la izquierda con dos libros apilados.
    const sideT = new THREE.Group();
    const sTop = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.2, 0.16, 20), wood);
    sTop.position.y = 1.5; sideT.add(sTop);
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.5, 12), wood);
    sLeg.position.y = 0.75; sideT.add(sLeg);
    const book1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.72), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.75 }));
    book1.position.set(0, 1.67, 0); book1.rotation.y = 0.25; sideT.add(book1);
    const book2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.15, 0.62), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.75 }));
    book2.position.set(0.05, 1.83, -0.02); book2.rotation.y = -0.18; sideT.add(book2);
    sideT.position.set(-7.6, TABLE_TOP_Y - 0.08, -4.8);
    G.add(sideT);

    w.particles('dust', 0xffe8c2, 65, 22, 10, -8, 0.11);
  } else if (meta.id === 'cafeteria') {
    w.sky('#fef3c7', '#e5b887', '#6c3e20', false);
    w.fog(0xdab894, 26, 62);
    w.hemi.color.setHex(0xfff9eb); w.hemi.groundColor.setHex(0x6b4226); w.hemi.intensity = 1.05;
    w.sun.color.setHex(0xffe7ba); w.sun.intensity = 0.96;
    w.accent.color.setHex(0xffc966); w.accent.intensity = 0.92;

    // Suelo de damero clasico de cafeteria.
    const cafeFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      new THREE.MeshStandardMaterial({ map: checker_floor_tex(), roughness: 0.6 }),
    );
    cafeFloor.rotation.x = -Math.PI / 2;
    cafeFloor.position.y = TABLE_TOP_Y - 4.3;
    G.add(cafeFloor);

    // Mesa redonda bistro de marmol crema con borde de laton dorado.
    const bistroTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.48, 0.34, 56),
      [
        new THREE.MeshStandardMaterial({ color: 0xc29346, metalness: 0.78, roughness: 0.25 }),
        new THREE.MeshStandardMaterial({ map: marble_bistro_tex(), roughness: 0.32, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.8 }),
      ],
    );
    bistroTop.position.set(0, TABLE_TOP_Y - 0.17, 0);
    G.add(bistroTop);
    const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(6.56, 0.09, 12, 56), new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.8, roughness: 0.22 }));
    brassTrim.rotation.x = Math.PI / 2; brassTrim.position.set(0, TABLE_TOP_Y - 0.06, 0); G.add(brassTrim);
    const bistroPed = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 4.1, 16), new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.65, roughness: 0.38 }));
    bistroPed.position.set(0, TABLE_TOP_Y - 2.25, 0); G.add(bistroPed);

    // Taza de latte con platillo y croissant en la esquina trasera (fuera de cartas).
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.08, 20), ceramic);
    saucer.position.set(-4.6, TABLE_TOP_Y + 0.04, -3.5); G.add(saucer);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.48, 20), ceramic);
    cup.position.set(-4.6, TABLE_TOP_Y + 0.31, -3.5); G.add(cup);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.31, 18), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.35 }));
    coffee.rotation.x = -Math.PI / 2; coffee.position.set(-4.6, TABLE_TOP_Y + 0.56, -3.5); G.add(coffee);

    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 0.07, 20), ceramic);
    plate.position.set(4.5, TABLE_TOP_Y + 0.035, -3.6); G.add(plate);
    const croissant = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.13, 10, 16, Math.PI * 1.15), new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.68 }));
    croissant.rotation.x = Math.PI / 2; croissant.rotation.z = -0.3; croissant.position.set(4.5, TABLE_TOP_Y + 0.18, -3.6); G.add(croissant);

    // Pared de fondo, pizarra con menu, mostrador y maquina de espresso.
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(42, 16, 0.6), new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.88 }));
    backWall.position.set(0, 3.2, -10.5); G.add(backWall);

    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x3e2112, roughness: 0.72 }));
    boardFrame.position.set(-2.6, 5.1, -10.12); G.add(boardFrame);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.75), new THREE.MeshBasicMaterial({ map: chalkboard_tex() }));
    board.position.set(-2.6, 5.1, -9.98); G.add(board);

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 0.24), new THREE.MeshStandardMaterial({ color: 0x3e2112, roughness: 0.7 }));
    winFrame.position.set(6.2, 4.6, -10.12); G.add(winFrame);
    const winSky = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.6), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
    winSky.position.set(6.2, 4.6, -9.98); G.add(winSky);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(15.5, 2.5, 2.3), new THREE.MeshStandardMaterial({ color: 0x3d2415, roughness: 0.78 }));
    counter.position.set(-1.5, TABLE_TOP_Y - 1.15, -8.3); G.add(counter);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.2, 2.6), new THREE.MeshStandardMaterial({ color: 0xf3eee6, roughness: 0.3 }));
    counterTop.position.set(-1.5, TABLE_TOP_Y + 0.18, -8.3); G.add(counterTop);

    // Maquina de espresso roja y laton.
    const espBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 1.25), new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.45, roughness: 0.28 }));
    espBody.position.set(-4.8, TABLE_TOP_Y + 0.98, -8.2); G.add(espBody);
    const espTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 1.3), new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.78, roughness: 0.22 }));
    espTop.position.set(-4.8, TABLE_TOP_Y + 1.76, -8.2); G.add(espTop);

    // Vitrina de pasteleria.
    const dome = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 1.5), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.1 }));
    dome.position.set(1.6, TABLE_TOP_Y + 0.85, -8.2); G.add(dome);
    for (const px of [0.8, 1.6, 2.4]) {
      const pastry = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.7 }));
      pastry.scale.set(1.2, 0.75, 1); pastry.position.set(px, TABLE_TOP_Y + 0.48, -8.2); G.add(pastry);
    }

    // Lamparas colgantes calidas.
    for (const lx of [-5.2, 0, 5.2]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 8), new THREE.MeshStandardMaterial({ color: 0x1f2937 }));
      cord.position.set(lx, 7.2, -6.2); G.add(cord);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
      globe.position.set(lx, 5.6, -6.2); G.add(globe);
    }

    w.particles('dust', 0xffe4a0, 65, 22, 10, -8, 0.13);
  } else if (meta.id === 'biblioteca') {
    w.sky('#3b1f0d', '#1c1108', '#0c0805', false);
    w.fog(0x1f130b, 24, 58);
    w.hemi.color.setHex(0xffdfa8); w.hemi.groundColor.setHex(0x2d1a0e); w.hemi.intensity = 0.88;
    w.sun.color.setHex(0xffd282); w.sun.intensity = 0.98;
    w.accent.color.setHex(0x22c55e); w.accent.intensity = 0.65;

    // Escritorio clasico de nogal con cuero verde esmeralda y filetes dorados.
    const deskTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.45, 0.42, 48),
      [
        new THREE.MeshStandardMaterial({ color: 0x45220f, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ map: library_tex(), roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: 0x2a1409, roughness: 0.8 }),
      ],
    );
    deskTop.position.set(0, TABLE_TOP_Y - 0.21, 0); G.add(deskTop);
    const deskRim = new THREE.Mesh(new THREE.TorusGeometry(6.56, 0.14, 12, 56), new THREE.MeshStandardMaterial({ color: 0x5c3418, roughness: 0.45 }));
    deskRim.rotation.x = Math.PI / 2; deskRim.position.set(0, TABLE_TOP_Y - 0.14, 0); G.add(deskRim);

    // Pared de estanterias llenas de libros.
    const wall = new THREE.Mesh(new THREE.BoxGeometry(42, 16, 0.6), new THREE.MeshStandardMaterial({ color: 0x2b170b, roughness: 0.9 }));
    wall.position.set(0, 3.2, -10.2); G.add(wall);
    const shelfTex = bookshelf_tex();
    for (const sx of [-7.8, -2.6, 2.6, 7.8]) {
      const shelf = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 9.2), new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.85 }));
      shelf.position.set(sx, 3.2, -9.85); G.add(shelf);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 9.6, 0.4), new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.7 }));
      trim.position.set(sx - 2.45, 3.2, -9.75); G.add(trim);
    }

    // Lampara verde de banquero en la esquina trasera derecha.
    const bLamp = new THREE.Group();
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0xc29346, metalness: 0.8, roughness: 0.24 }));
    bBase.position.y = 0.07; bLamp.add(bBase);
    const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.35, 10), new THREE.MeshStandardMaterial({ color: 0xc29346, metalness: 0.8, roughness: 0.24 }));
    bStem.position.y = 0.75; bLamp.add(bStem);
    const bShade = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x14532d, emissiveIntensity: 0.75, roughness: 0.25 }));
    bShade.rotation.z = Math.PI / 2; bShade.rotation.x = -Math.PI / 2; bShade.position.set(0, 1.48, 0.15); bLamp.add(bShade);
    bLamp.position.set(4.55, TABLE_TOP_Y, -3.7); G.add(bLamp);

    // Pila de libros antiguos atras a la izquierda.
    const bk1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.26, 0.95), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75 }));
    bk1.position.set(-4.5, TABLE_TOP_Y + 0.13, -3.6); bk1.rotation.y = 0.3; G.add(bk1);
    const bk2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.82), new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.75 }));
    bk2.position.set(-4.5, TABLE_TOP_Y + 0.37, -3.6); bk2.rotation.y = -0.22; G.add(bk2);

    w.particles('dust', 0xfde68a, 60, 22, 10, -8, 0.12);
  } else if (meta.id === 'terraza') {
    w.sky('#7c2d12', '#fb923c', '#fde68a', false);
    w.fog(0xea9a62, 28, 72);
    w.hemi.color.setHex(0xffedd5); w.hemi.groundColor.setHex(0x78350f); w.hemi.intensity = 1.02;
    w.sun.color.setHex(0xffc978); w.sun.intensity = 1.0;
    w.accent.color.setHex(0xf97316); w.accent.intensity = 0.85;

    // Mesa de listones de teca para exterior.
    const deckTable = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.45, 0.4, 48),
      [
        new THREE.MeshStandardMaterial({ color: 0x5c3418, roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ map: terrace_wood_tex(), roughness: 0.65 }),
        new THREE.MeshStandardMaterial({ color: 0x3b210e, roughness: 0.85 }),
      ],
    );
    deckTable.position.set(0, TABLE_TOP_Y - 0.2, 0); G.add(deckTable);

    // Piso de piedra y barandilla de hierro.
    const stoneFloor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshStandardMaterial({ color: 0x8c7b6b, roughness: 0.9 }));
    stoneFloor.rotation.x = -Math.PI / 2; stoneFloor.position.y = TABLE_TOP_Y - 4.2; G.add(stoneFloor);

    const railMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.65, roughness: 0.4 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(34, 0.22, 0.22), railMat);
    topBar.position.set(0, TABLE_TOP_Y + 0.85, -9.2); G.add(topBar);
    for (let x = -14; x <= 14; x += 2) {
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.2, 0.14), railMat);
      picket.position.set(x, TABLE_TOP_Y - 1.65, -9.2); G.add(picket);
    }

    // Postes de madera con guirnalda de luces calidas arriba.
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3418, roughness: 0.82 });
    for (const px of [-9.5, 9.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 10.5, 10), postMat);
      post.position.set(px, TABLE_TOP_Y + 1.1, -8.5); G.add(post);
    }
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const x = -9.5 + u * 19.0;
      const sag = Math.sin(u * Math.PI) * 1.15;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
      bulb.position.set(x, 6.2 - sag, -8.5); G.add(bulb);
    }

    // Macetas de terracota a los lados.
    for (const tx of [-7.8, 7.8]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 1.4, 14), new THREE.MeshStandardMaterial({ color: 0xc26d4f, roughness: 0.85 }));
      pot.position.set(tx, TABLE_TOP_Y - 0.1, -7.8); G.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.78, flatShading: true }));
      bush.position.set(tx, TABLE_TOP_Y + 1.45, -7.8); G.add(bush);
    }

    w.particles('firefly', 0xffe082, 75, 24, 12, -9, 0.16);
  } else if (meta.id === 'sala') {
    w.sky('#fef3c7', '#d6b48c', '#8b5e3c', false);
    w.fog(0xc9a37a, 24, 60);
    w.hemi.color.setHex(0xfff4e0); w.hemi.groundColor.setHex(0x7c5332); w.hemi.intensity = 1.05;
    w.sun.color.setHex(0xffe7ba); w.sun.intensity = 0.95;
    w.accent.color.setHex(0xffd28a); w.accent.intensity = 0.85;

    const tTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.6, 6.45, 0.44, 48),
      [new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.72 }), new THREE.MeshStandardMaterial({ map: oak_tex(), roughness: 0.52 }), new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.8 })],
    );
    tTop.position.set(0, TABLE_TOP_Y - 0.22, 0); G.add(tTop);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x4e311c, roughness: 0.78 });
    for (const p of [[-3.8, -3.2], [3.8, -3.2], [-3.8, 3.2], [3.8, 3.2]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 4.2, 12), legMat);
      leg.position.set(p[0], TABLE_TOP_Y - 2.32, p[1]); G.add(leg);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshStandardMaterial({ color: 0x7a5132, roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = TABLE_TOP_Y - 4.4; G.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 16, 0.6), new THREE.MeshStandardMaterial({ color: 0xede0d1, roughness: 0.9 }));
    backWall.position.set(0, 3.2, -9.8); G.add(backWall);

    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x4f7769, roughness: 0.85 });
    const backSofa = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.2, 2.1), sofaMat);
    backSofa.position.set(0, TABLE_TOP_Y - 1.3, -7.2); G.add(backSofa);

    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
    artFrame.position.set(-2.8, 4.4, -9.45); G.add(artFrame);
    const artInner = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.1), new THREE.MeshBasicMaterial({ color: 0xe6a15c }));
    artInner.position.set(-2.8, 4.4, -9.32); G.add(artInner);

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.6, 0.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    winFrame.position.set(3.8, 4.2, -9.45); G.add(winFrame);
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    winGlass.position.set(3.8, 4.2, -9.32); G.add(winGlass);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.48, 1.1, 14), new THREE.MeshStandardMaterial({ color: 0xc26d4f }));
    pot.position.set(6.8, TABLE_TOP_Y - 3.85, -7.4); G.add(pot);
    const leafy = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), new THREE.MeshStandardMaterial({ color: 0x3b8c4e }));
    leafy.position.set(6.8, TABLE_TOP_Y - 2.35, -7.4); G.add(leafy);
    w.particles('dust', 0xffe8b5, 70, 22, 10, -8, 0.12);
  } else if (meta.id === 'mesa') {
    w.sky('#5c2d16', '#2e160c', '#120804', false);
    w.fog(0x28130a, 22, 56);
    w.hemi.color.setHex(0xffe0b2); w.hemi.groundColor.setHex(0x3a2415); w.hemi.intensity = 0.88;
    w.sun.color.setHex(0xffd27d); w.sun.intensity = 1.05;
    w.accent.color.setHex(0xffa726); w.accent.intensity = 1.0;

    const cafeTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.55, 0.38, 48),
      [new THREE.MeshStandardMaterial({ color: 0x45220f }), new THREE.MeshStandardMaterial({ map: cafe_tex(), roughness: 0.65 }), new THREE.MeshStandardMaterial({ color: 0x2e1609 })],
    );
    cafeTop.position.set(0, TABLE_TOP_Y - 0.19, 0); G.add(cafeTop);

    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.56, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    mug.position.set(-4.3, TABLE_TOP_Y + 0.28, -3.6); G.add(mug);

    const cafeBack = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 0.6), new THREE.MeshStandardMaterial({ color: 0x5c3424, roughness: 0.9 }));
    cafeBack.position.set(0, 3.0, -9.8); G.add(cafeBack);
    const chalkFrame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x3b1e10 }));
    chalkFrame.position.set(0, 4.4, -9.45); G.add(chalkFrame);
    const chalk = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.6), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    chalk.position.set(0, 4.4, -9.32); G.add(chalk);
    w.particles('firefly', 0xffd54f, 55, 22, 10, -10, 0.18);
  } else if (meta.id === 'nave') {
    w.sky('#1e1b4b', '#090d16', '#020617', true);
    w.fog(null);
    w.hemi.color.setHex(0xa5f3fc); w.hemi.groundColor.setHex(0x0f172a); w.hemi.intensity = 0.95;
    w.sun.color.setHex(0xe0f2fe); w.sun.intensity = 0.85;
    w.accent.color.setHex(0x22d3ee); w.accent.intensity = 1.25;

    const deckTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.1, 0.44, 6),
      [new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: scifi_tex(), roughness: 0.32, metalness: 0.45 }), new THREE.MeshStandardMaterial({ color: 0x0f172a })],
    );
    deckTop.position.set(0, TABLE_TOP_Y - 0.22, 0); G.add(deckTop);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.1, 3.8, 24), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 }));
    ped.position.set(0, TABLE_TOP_Y - 2.32, 0); G.add(ped);
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(6.52, 0.08, 12, 6), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    ledRing.rotation.x = Math.PI / 2; ledRing.position.set(0, TABLE_TOP_Y - 0.14, 0); G.add(ledRing);

    const ribMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.32 });
    for (const rx of [-8.5, 8.5]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.8, 12, 1.2), ribMat);
      rib.position.set(rx, 2.2, -7.8); rib.rotation.z = rx < 0 ? -0.22 : 0.22; G.add(rib);
    }
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 22), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, roughness: 0.6 }));
    moon.position.set(4.5, 4.2, -16.5); G.add(moon);
    w.animated.push(moon);
    w.particles('star', 0x67e8f9, 120, 32, 16, -14, 0.18);
  } else if (meta.id === 'lounge') {
    w.sky('#0f172a', '#064e3b', '#022c22', true);
    w.fog(null);
    w.hemi.color.setHex(0xfef08a); w.hemi.groundColor.setHex(0x022c22); w.hemi.intensity = 0.88;
    w.sun.color.setHex(0xffe0b2); w.sun.intensity = 0.85;
    w.accent.color.setHex(0xf59e0b); w.accent.intensity = 1.15;

    const lngTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.4, 0.4, 48),
      [new THREE.MeshStandardMaterial({ color: 0x451a03, metalness: 0.4, roughness: 0.35 }), new THREE.MeshStandardMaterial({ map: lounge_tex(), roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: 0x1c0d04 })],
    );
    lngTop.position.set(0, TABLE_TOP_Y - 0.2, 0); G.add(lngTop);
    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(6.55, 0.16, 14, 56), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.75, roughness: 0.25 }));
    brassRim.rotation.x = Math.PI / 2; brassRim.position.set(0, TABLE_TOP_Y - 0.18, 0); G.add(brassRim);

    const panelBack = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 0.6), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.85 }));
    panelBack.position.set(0, 3.0, -9.8); G.add(panelBack);
    for (let b = -3; b <= 3; b++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      win.position.set(b * 3.8, 3.6, -9.45); G.add(win);
    }
    w.particles('firefly', 0xfde047, 75, 26, 12, -12, 0.16);
  } else if (meta.id === 'taberna') {
    w.sky('#451a03', '#292524', '#0c0a09', false);
    w.fog(0x1c1917, 22, 56);
    w.hemi.color.setHex(0xfdba74); w.hemi.groundColor.setHex(0x292524); w.hemi.intensity = 0.85;
    w.sun.color.setHex(0xffd27d); w.sun.intensity = 0.95;
    w.accent.color.setHex(0xf59e0b); w.accent.intensity = 1.3;

    const tavTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.45, 0.44, 48),
      [new THREE.MeshStandardMaterial({ color: 0x3b1d0c, roughness: 0.82 }), new THREE.MeshStandardMaterial({ map: tavern_tex(), roughness: 0.72 }), new THREE.MeshStandardMaterial({ color: 0x261206 })],
    );
    tavTop.position.set(0, TABLE_TOP_Y - 0.22, 0); G.add(tavTop);
    const tavWall = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 0.6), new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.95 }));
    tavWall.position.set(0, 3.0, -9.8); G.add(tavWall);
    for (const p of [[-4.4, -3.5], [4.4, -3.5]]) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.62, 12), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      candle.position.set(p[0], TABLE_TOP_Y + 0.31, p[1]); G.add(candle);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      flame.position.set(p[0], TABLE_TOP_Y + 0.72, p[1]); G.add(flame);
    }
    w.particles('ember', 0xf59e0b, 60, 22, 10, -8, 0.14);
  } else if (meta.id === 'zen') {
    w.sky('#fce7f3', '#e7e5e4', '#d6d3d1', false);
    w.fog(0xe7e5e4, 24, 60);
    w.hemi.color.setHex(0xffffff); w.hemi.groundColor.setHex(0xd6d3d1); w.hemi.intensity = 1.05;
    w.sun.color.setHex(0xfff1f2); w.sun.intensity = 0.88;
    w.accent.color.setHex(0xf9a8d4); w.accent.intensity = 0.6;

    const zenTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.4, 0.36, 48),
      [new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65 }), new THREE.MeshStandardMaterial({ map: zen_tex(), roughness: 0.55 }), new THREE.MeshStandardMaterial({ color: 0x713f12 })],
    );
    zenTop.position.set(0, TABLE_TOP_Y - 0.18, 0); G.add(zenTop);
    const zenBack = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 0.6), new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.9 }));
    zenBack.position.set(0, 3.0, -9.8); G.add(zenBack);
    // Un bambu a cada lado y un cerezo al fondo, para que el blanco no quede solo.
    for (const bx of [-7.4, 7.4]) {
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 7.4, 10), new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.7 }));
      cane.position.set(bx, TABLE_TOP_Y + 2.1, -6.2); G.add(cane);
    }
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 10), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    trunk.position.set(-5.4, TABLE_TOP_Y - 0.1, -8.2); G.add(trunk);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.8, flatShading: true }));
    bloom.position.set(-5.4, TABLE_TOP_Y + 2.3, -8.2); G.add(bloom);
    w.particles('snow', 0xf472b6, 95, 24, 12, -9, 0.16);
  } else if (meta.id === 'arcade') {
    w.sky('#2e1065', '#09090b', '#020617', true);
    w.fog(null);
    w.hemi.color.setHex(0x22d3ee); w.hemi.groundColor.setHex(0xec4899); w.hemi.intensity = 0.92;
    w.sun.color.setHex(0xe0f2fe); w.sun.intensity = 0.85;
    w.accent.color.setHex(0xec4899); w.accent.intensity = 1.35;

    const arcTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.25, 0.42, 8),
      [new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.6, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: arcade_tex(), roughness: 0.38, metalness: 0.35 }), new THREE.MeshStandardMaterial({ color: 0x09090b })],
    );
    arcTop.position.set(0, TABLE_TOP_Y - 0.21, 0); G.add(arcTop);
    const arcRim = new THREE.Mesh(new THREE.TorusGeometry(6.58, 0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xec4899 }));
    arcRim.rotation.x = Math.PI / 2; arcRim.position.set(0, TABLE_TOP_Y - 0.14, 0); G.add(arcRim);
    // Dos maquinas recreativas al fondo: la sala necesita horizonte.
    for (const mx of [-8.2, 8.2]) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.2, 1.8), new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.4, roughness: 0.5 }));
      cab.position.set(mx, TABLE_TOP_Y + 1.6, -8.4); G.add(cab);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), new THREE.MeshBasicMaterial({ color: mx < 0 ? 0x22d3ee : 0xec4899 }));
      screen.position.set(mx, TABLE_TOP_Y + 3.1, -7.48); G.add(screen);
    }
    w.particles('star', 0x22d3ee, 110, 30, 14, -12, 0.17);
  }

  return { meta, planet };
}
