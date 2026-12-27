// Caras de carta dibujadas en lienzo, no cargadas de archivos.
//
// El estilo es el del juego: fondo del color, elipse blanca girada, glifo
// enorme con contorno negro y el mismo glifo pequeno en las dos esquinas. Como
// se pintan aqui, cualquier carta de Sin Piedad (+6, +10, Ruleta, Descarta
// Todo) sale con el mismo trazo que un siete de siempre, sin pedir un archivo
// nuevo por cada una.
import * as THREE from '../vendor/three.module.js';
import { CardColor, CardType } from './card_data.js';

// El dibujo se hace en 512x768 y se guarda a 320x480. La carta mas grande que
// se llega a ver ocupa el 27 % del alto de la pantalla, que en un movil de
// densidad 3 son unos 700 pixeles fisicos: 480 de textura bastan para un
// dibujo plano de colores y un numero, que no es una foto. A 512x768 cada
// carta se llevaba 1,5 MB de memoria de video y las 108 del mazo sumaban
// 162 MB; asi bajan a 66 MB, que en un movil es la diferencia entre caber y
// que el sistema ande tirando texturas y volviendolas a subir.
//
// Se escala el lienzo en vez de reescribir las medidas una por una: el dibujo
// sigue hablando en 512x768 y el resultado sale mas pequeno.
const W = 512, H = 768;
const ESCALA = 0.625;
const ANISO = 4;

// Los colores del juego de referencia, no los nuestros de antes: son mas vivos
// y es lo que pide la identidad nueva.
export const FACE_HEX = Object.freeze({
  [CardColor.RED]: '#e52521',
  [CardColor.BLUE]: '#0077cc',
  [CardColor.GREEN]: '#25a244',
  [CardColor.YELLOW]: '#f5c400',
  [CardColor.WILD]: '#14151a',
});

const FONT = '900 {px}px "Fredoka", "Inter", system-ui, sans-serif';
const cache = new Map();

/** Glifo grande y caption pequeno de cada tipo de carta. */
function marks(card) {
  switch (card.type) {
    case CardType.NUMBER: return { big: String(card.value), small: null };
    case CardType.SKIP: return { big: '⊘', small: null };
    case CardType.REVERSE: return { big: '⇄', small: null };
    case CardType.DRAW_TWO: return { big: '+2', small: null };
    case CardType.DISCARD_ALL: return { big: '≡', small: 'TODO' };
    case CardType.SKIP_EVERYONE: return { big: '⊘', small: 'TODOS' };
    case CardType.WILD: return { big: 'UNO', small: null };
    case CardType.WILD_DRAW_FOUR: return { big: '+4', small: null };
    case CardType.WILD_DRAW_SIX: return { big: '+6', small: null };
    case CardType.WILD_DRAW_TEN: return { big: '+10', small: null };
    case CardType.WILD_REVERSE_DRAW_FOUR: return { big: '+4', small: '⇄' };
    case CardType.WILD_COLOR_ROULETTE: return { big: '★', small: 'RULETA' };
    default: return { big: '?', small: null };
  }
}

function rounded(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function finish(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  // Estas texturas viven en la cache de aqui y las comparten todas las cartas
  // iguales: nadie debe destruirlas al deshacerse de una malla.
  t.userData = { compartida: true };
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function blank() {
  const c = document.createElement('canvas');
  c.width = Math.round(W * ESCALA);
  c.height = Math.round(H * ESCALA);
  // La escala se aplica aqui una vez. `getContext` devuelve siempre el mismo
  // contexto, asi que quien lo pida despues ya lo recibe escalado.
  c.getContext('2d').scale(ESCALA, ESCALA);
  return c;
}

/** El dorso: negro, elipse roja girada y el logotipo amarillo encima. */
export function back_texture() {
  if (cache.has('back')) return cache.get('back');
  const c = blank();
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.save();
  rounded(g, 24, 24, W - 48, H - 48, 42);
  g.clip();
  g.fillStyle = '#0e0e10'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.42);
  g.fillStyle = '#e52521';
  g.beginPath(); g.ellipse(0, 0, 198, 298, 0, 0, Math.PI * 2); g.fill();
  g.rotate(0.18);
  g.font = FONT.replace('{px}', '134');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 22; g.strokeStyle = '#111'; g.strokeText('UNO', 0, 6);
  g.fillStyle = '#f5c400'; g.fillText('UNO', 0, 6);
  g.restore();
  g.restore();
  g.strokeStyle = '#b8c4d0'; g.lineWidth = 10;
  rounded(g, 5, 5, W - 10, H - 10, 60); g.stroke();
  const t = finish(c);
  cache.set('back', t);
  return t;
}

/** Icono en miniatura de esquina para Descarta Todo: abanico y flecha curva. */
function draw_discard_corner(g, x, y, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const cards = [
    { x: -38, y: 12, a: -0.78 },
    { x: -20, y: 0, a: -0.45 },
    { x: -2, y: -6, a: -0.14 },
    { x: 18, y: -4, a: 0.14 },
  ];
  for (const cd of cards) {
    g.save();
    g.translate(cd.x, cd.y);
    g.rotate(cd.a);
    rounded(g, -22, -32, 44, 64, 7);
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 4.5;
    g.strokeStyle = '#111111';
    g.stroke();
    g.restore();
  }
  // Flecha negra curva cruzando el abanico hacia la derecha.
  g.strokeStyle = '#111111';
  g.lineWidth = 7.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-36, 18);
  g.quadraticCurveTo(4, -22, 48, -4);
  g.stroke();
  g.fillStyle = '#111111';
  g.beginPath();
  g.moveTo(62, 4);
  g.lineTo(39, -15);
  g.lineTo(35, 11);
  g.closePath();
  g.fill();
  g.restore();
}

/** Dibuja una capa de la pila plana inferior de Descarta Todo. */
function draw_stack_card(g, cx, cy) {
  g.beginPath();
  g.moveTo(cx - 72, cy - 38);
  g.lineTo(cx + 88, cy - 38);
  g.quadraticCurveTo(cx + 100, cy - 38, cx + 98, cy - 26);
  g.lineTo(cx + 82, cy + 44);
  g.quadraticCurveTo(cx + 80, cy + 54, cx + 68, cy + 54);
  g.lineTo(cx - 88, cy + 54);
  g.quadraticCurveTo(cx - 100, cy + 54, cx - 98, cy + 44);
  g.lineTo(cx - 84, cy - 26);
  g.quadraticCurveTo(cx - 82, cy - 38, cx - 72, cy - 38);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = '#111111';
  g.lineJoin = 'round';
  g.stroke();
}

/** Cara ilustrada de Descarta Todo, fiel al diseno clasico enviado por el usuario. */
function draw_discard_all_face(g, colorHex) {
  g.fillStyle = colorHex;
  g.fillRect(0, 0, W, H);

  // Ovalo blanco hueco inclinado.
  g.save();
  g.translate(W / 2, H / 2);
  g.rotate(-0.36);
  g.lineWidth = 24;
  g.strokeStyle = '#ffffff';
  g.beginPath();
  g.ellipse(0, 0, 186, 286, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Sombra sutil del grupo central.
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath();
  g.ellipse(186, 560, 108, 42, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Pila plana de 4 cartas en la parte inferior izquierda.
  for (let i = 0; i < 4; i++) {
    draw_stack_card(g, 178, 536 - i * 20);
  }

  // Abanico de 4 cartas blancas en la parte superior derecha.
  const fan = [
    { x: 222, y: 294, a: -0.34 },
    { x: 264, y: 280, a: -0.15 },
    { x: 308, y: 274, a: 0.04 },
    { x: 350, y: 288, a: 0.24 },
  ];
  for (const cd of fan) {
    g.save();
    g.translate(cd.x, cd.y);
    g.rotate(cd.a);
    rounded(g, -48, -72, 96, 144, 12);
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 9.5;
    g.strokeStyle = '#111111';
    g.stroke();
    g.restore();
  }

  // Flecha negra curva desde el abanico hasta la pila descartada.
  g.save();
  g.strokeStyle = '#111111';
  g.lineWidth = 11.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(328, 326);
  g.quadraticCurveTo(334, 428, 250, 448);
  g.stroke();
  g.fillStyle = '#111111';
  g.beginPath();
  g.moveTo(222, 452);
  g.lineTo(260, 428);
  g.lineTo(262, 466);
  g.closePath();
  g.fill();
  g.restore();

  // Iconos pequenos en las dos esquinas opuestas.
  draw_discard_corner(g, 114, 108, 0);
  draw_discard_corner(g, W - 114, H - 108, Math.PI);
}

/** La cara de una carta concreta. Se guarda por tipo, no por ejemplar. */
export function front_texture(card) {
  const key = `${card.color}_${card.type}_${card.value}`;
  if (cache.has(key)) return cache.get(key);

  const wild = card.color === CardColor.WILD;
  const m = marks(card);
  const c = blank();
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.save();
  rounded(g, 24, 24, W - 48, H - 48, 42);
  g.clip();

  if (card.type === CardType.DISCARD_ALL && !wild) {
    draw_discard_all_face(g, FACE_HEX[card.color]);
    g.restore();
    g.strokeStyle = '#b8c4d0'; g.lineWidth = 10;
    rounded(g, 5, 5, W - 10, H - 10, 60); g.stroke();
    const t = finish(c);
    cache.set(key, t);
    return t;
  }

  if (wild) {
    g.fillStyle = '#14151a'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.38);
    for (const [col, at] of [['#e52521', 0], ['#0077cc', 0.5], ['#f5c400', 1], ['#25a244', 1.5]]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
      g.arc(0, 0, 194, at * Math.PI, (at + 0.5) * Math.PI); g.closePath(); g.fill();
    }
    g.lineWidth = 18; g.strokeStyle = '#ffffff';
    g.beginPath(); g.ellipse(0, 0, 184, 265, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
  } else {
    g.fillStyle = FACE_HEX[card.color]; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.38);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(0, 0, 182, 276, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // El glifo se encoge cuando es largo ('+10' no cabe al tamano de un '7').
  const size = m.big.length >= 3 ? 150 : (m.big.length === 2 ? 212 : 264);
  const dy = m.small ? -26 : 12;
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = FONT.replace('{px}', String(size));
  g.lineWidth = 22; g.strokeStyle = '#111';
  g.strokeText(m.big, W / 2, H / 2 + dy);
  g.fillStyle = wild ? '#ffffff' : FACE_HEX[card.color];
  g.fillText(m.big, W / 2, H / 2 + dy);
  if (m.small) {
    g.font = FONT.replace('{px}', '66');
    g.lineWidth = 12; g.strokeStyle = '#111';
    g.strokeText(m.small, W / 2, H / 2 + 112);
    g.fillStyle = wild ? '#ffffff' : FACE_HEX[card.color];
    g.fillText(m.small, W / 2, H / 2 + 112);
  }
  g.restore();

  const corner = card.type === CardType.WILD ? '★' : m.big;
  g.font = FONT.replace('{px}', corner.length >= 3 ? '58' : '84');
  g.fillStyle = '#ffffff'; g.strokeStyle = '#111'; g.lineWidth = 9;
  g.textAlign = 'left'; g.textBaseline = 'top';
  g.strokeText(corner, 48, 42); g.fillText(corner, 48, 42);
  g.save(); g.translate(W - 48, H - 42); g.rotate(Math.PI);
  g.strokeText(corner, 0, 0); g.fillText(corner, 0, 0);
  g.restore();

  g.restore();
  g.strokeStyle = '#b8c4d0'; g.lineWidth = 10;
  rounded(g, 5, 5, W - 10, H - 10, 60); g.stroke();

  const t = finish(c);
  cache.set(key, t);
  return t;
}
