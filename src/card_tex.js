// Caras de carta dibujadas en lienzo, no cargadas de archivos.
//
// El estilo es el del juego: fondo del color, elipse blanca girada, glifo
// enorme con contorno negro y el mismo glifo pequeno en las dos esquinas. Como
// se pintan aqui, cualquier carta de Sin Piedad (+6, +10, Ruleta, Descarta
// Todo) sale con el mismo trazo que un siete de siempre, sin pedir un archivo
// nuevo por cada una.
import * as THREE from '../vendor/three.module.js';
import { CardColor, CardType } from './card_data.js';

const W = 512, H = 768;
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
  c.width = W; c.height = H;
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
