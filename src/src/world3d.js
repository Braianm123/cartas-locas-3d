// Mundo 3D: planeta, cielo, luces, cartas de verdad y camara viva.
//
// Esta capa solo pinta. No conoce las reglas ni decide nada: recibe cartas,
// cuentas y colores, y los convierte en objetos de la escena. Lo que antes era
// una mesa plana con la mano en HTML ahora es un planeta con la mano tambien
// en 3D, asi que todo lo que se toca (mano, mazo) se resuelve con rayos contra
// la escena y no con rectangulos del documento.
import * as THREE from '../vendor/three.module.js';
import { CardData, CardColor, CardType } from './card_data.js';
import { front_texture, back_texture, FACE_HEX } from './card_tex.js';
import {
  SCENARIOS, DEFAULT_SCENARIO, get_scenario, build_scenario,
  make_sky_tex, PLANET_R, TABLE_TOP_Y,
} from './scenarios.js';

const CENTER_RING_Y = -0.14;
const DISCARD_BASE_Y = -0.05;
const DRAW_PILE_BASE_Y = -0.05;
const DECK_X = -1.05;
const DISCARD_X = 1.05;
const RING_RADIUS = 2.65;

export const CARD_W = 1.46;
export const CARD_H = 2.19;
const CARD_R = 0.195;
const CORE_DEPTH = 0.016;
const FACE_Z = 0.0095;
const DISCARD_STEP_Y = 0.026;
const SKIP_HEIGHT = 2.05;
const MAX_DISCARD_SHOWN = 7;
// Medio mundo util: hasta aqui llegan los abanicos de los rivales y el mazo.
const ANCHO_UTIL = 6.9;
// Posicion de reposo de la camara. Mas cerca que en la referencia: el centro
// del tablero se lee mejor y el planeta llena mas la pantalla.
const CAM_Y = 8.1;
const CAM_Z = 12.1;
const BASE_DIST = Math.hypot(CAM_Y, CAM_Z);
// Plano a media altura por el que viaja una carta mientras se la arrastra:
// asi va siempre justo debajo del dedo, sin hundirse en el planeta.
const DRAG_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.25);
// Lo mas que puede ocupar en pantalla una carta de la mano y el abanico entero.
// Sin este tope la mano tapaba media pantalla en un monitor ancho, porque esta
// mucho mas cerca de la camara que la mesa.
const MAX_ALTO_CARTA = 0.27;
const MAX_ANCHO_MANO = 0.92;
const MAX_ANCHO_CARTA = 0.25;
// El abanico: cuanto gira una carta respecto a su vecina, cuanto puede girar
// la mano entera de punta a punta, y a que distancia esta el eje de giro.
const FAN_PASO = 0.115;
const FAN_MAX = 0.92;
const FAN_RADIO = 7.4;

/** Orden de la mano en pantalla: por color y, dentro del color, por figura. */
const ORDEN_COLOR = { 0: 0, 3: 1, 2: 2, 1: 3, 4: 4 };
function ordenar_mano(cards) {
  return cards.slice().sort((a, b) => {
    const ca = ORDEN_COLOR[a.color] ?? 9;
    const cb = ORDEN_COLOR[b.color] ?? 9;
    if (ca !== cb) return ca - cb;
    if (a.type !== b.type) return a.type - b.type;
    if (a.value !== b.value) return a.value - b.value;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
const MAX_OPP_CARDS = 6;

// Los asientos de la referencia: yo abajo, y hasta tres rivales repartidos.
const SEAT_LAYOUTS = {
  1: ['bottom'],
  2: ['bottom', 'top'],
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
};
const SLOT = { bottom: 0, top: 1, left: 2, right: 3 };
// De donde cuelga cada pin de avatar en el mundo. Se proyectan a pantalla cada
// cuadro, asi que siguen a la camara sin que nadie los recoloque a mano.
const AVATAR_AT = [
  new THREE.Vector3(-5.3, 0.30, 5.4),
  new THREE.Vector3(-1.4, 1.8, -5.45),
  new THREE.Vector3(-6.4, 1.2, -0.5),
  new THREE.Vector3(6.4, 1.2, -0.5),
];

// --------------------------------------------------------------- tweens
const Easing = {
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inQuad: (t) => t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

// --------------------------------------------------------------- geometria
function rounded_shape(width, height, radius) {
  const s = new THREE.Shape();
  const x = -width / 2, y = -height / 2;
  s.moveTo(x + radius, y);
  s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius);
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

/** La cara lleva UV normalizada a mano: ShapeGeometry la deja en coordenadas
 *  del mundo y la textura saldria recortada. */
function face_geo(shape, width, height) {
  const geo = new THREE.ShapeGeometry(shape, 12);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + width / 2) / width, (pos.getY(i) + height / 2) / height);
  }
  uv.needsUpdate = true;
  return geo;
}

const CORE_SHAPE = rounded_shape(CARD_W, CARD_H, CARD_R);
const CORE_GEO = new THREE.ExtrudeGeometry(CORE_SHAPE, { depth: CORE_DEPTH, bevelEnabled: false, curveSegments: 12 });
CORE_GEO.translate(0, 0, -CORE_DEPTH / 2);
const FACE_W = CARD_W - 0.012;
const FACE_H = CARD_H - 0.012;
const FACE_GEO = face_geo(rounded_shape(FACE_W, FACE_H, CARD_R - 0.006), FACE_W, FACE_H);
const CORE_MAT = new THREE.MeshBasicMaterial({
  color: 0xe6ecf2, side: THREE.FrontSide,
  polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
});

function beams_canvas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d'); g.translate(256, 256);
  for (let i = 0; i < 16; i++) {
    g.rotate((Math.PI * 2) / 16);
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-28, -260); g.lineTo(28, -260); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function stripe_canvas() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 8) {
    g.fillStyle = y % 16 === 0 ? '#cbd5e1' : '#e2e8f0';
    g.fillRect(0, y, 64, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 2);
  return t;
}

/** Traduce una carta (o nada) al glifo que proyectara el holograma. */
function holo_spec(card) {
  if (!card) return { kind: 'skip', text: '⊘', sub: null };
  switch (card.type) {
    case CardType.SKIP: return { kind: 'skip', text: '⊘', sub: null };
    case CardType.SKIP_EVERYONE: return { kind: 'skip', text: '⊘', sub: 'TODOS' };
    case CardType.NUMBER: return { kind: 'text', text: String(card.value ?? 0), sub: null };
    case CardType.REVERSE: return { kind: 'text', text: '⇄', sub: null };
    case CardType.DRAW_TWO: return { kind: 'text', text: '+2', sub: null };
    case CardType.DISCARD_ALL: return { kind: 'text', text: '≡', sub: 'TODO' };
    case CardType.WILD_DRAW_FOUR: return { kind: 'text', text: '+4', sub: null };
    case CardType.WILD_DRAW_SIX: return { kind: 'text', text: '+6', sub: null };
    case CardType.WILD_DRAW_TEN: return { kind: 'text', text: '+10', sub: null };
    case CardType.WILD_REVERSE_DRAW_FOUR: return { kind: 'text', text: '+4', sub: '⇄' };
    case CardType.WILD_COLOR_ROULETTE: return { kind: 'text', text: '★', sub: 'RULETA' };
    default: return { kind: 'skip', text: '⊘', sub: null };
  }
}

/** Dibuja el simbolo/numero luminoso con aro holografico y lineas de escaneo. */
function paint_holo_emblem(canvas, spec, hex) {
  const S = canvas.width;
  const cx = S / 2;
  const cy = spec.sub ? S * 0.44 : S * 0.5;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, S, S);

  // Halo suave translucido para que el holograma destaque igual sobre mesa clara que en galaxia.
  const rad = g.createRadialGradient(cx, cy, S * 0.04, cx, cy, S * 0.44);
  rad.addColorStop(0, 'rgba(255,255,255,0.28)');
  rad.addColorStop(0.45, `${hex}55`);
  rad.addColorStop(0.78, `${hex}1c`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad;
  g.beginPath();
  g.arc(cx, cy, S * 0.44, 0, Math.PI * 2);
  g.fill();

  // Reticula segmentada exterior (aspecto de proyector holografico).
  g.save();
  g.translate(cx, cy);
  g.lineCap = 'round';
  const rOuter = S * 0.405;
  g.strokeStyle = 'rgba(10, 18, 30, 0.35)';
  g.lineWidth = 13;
  for (let i = 0; i < 3; i++) {
    const a0 = i * (Math.PI * 2 / 3) + 0.18;
    g.beginPath();
    g.arc(0, 0, rOuter, a0, a0 + 1.55);
    g.stroke();
  }
  g.strokeStyle = hex;
  g.shadowColor = hex;
  g.shadowBlur = 18;
  g.lineWidth = 7;
  for (let i = 0; i < 3; i++) {
    const a0 = i * (Math.PI * 2 / 3) + 0.18;
    g.beginPath();
    g.arc(0, 0, rOuter, a0, a0 + 1.55);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.88)';
  g.shadowBlur = 8;
  g.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const a0 = i * (Math.PI * 2 / 3) + 0.24;
    g.beginPath();
    g.arc(0, 0, rOuter, a0, a0 + 1.43);
    g.stroke();
  }
  g.restore();

  if (spec.kind === 'skip') {
    // Simbolo de bloqueo/prohibido dibujado con geometria pura: nitido en todos los moviles.
    const r = S * 0.275;
    const dx = Math.cos(Math.PI * 0.75) * r;
    const dy = Math.sin(Math.PI * 0.75) * r;
    const drawGlyph = (stroke, width, blur) => {
      g.save();
      g.lineCap = 'round';
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.shadowColor = blur ? hex : 'transparent';
      g.shadowBlur = blur;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + dx, cy - dy);
      g.lineTo(cx - dx, cy + dy);
      g.stroke();
      g.restore();
    };
    drawGlyph('rgba(8, 16, 28, 0.55)', 54, 0);
    drawGlyph(hex, 42, 26);
    drawGlyph('#f4fbff', 17, 10);
  } else {
    const px = spec.text.length >= 3 ? 170 : spec.text.length === 2 ? 210 : 260;
    g.save();
    g.font = `900 ${px}px "Fredoka", "Inter", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8, 16, 28, 0.55)';
    g.lineWidth = 34;
    g.strokeText(spec.text, cx, cy + 6);
    g.strokeStyle = hex;
    g.shadowColor = hex;
    g.shadowBlur = 24;
    g.lineWidth = 22;
    g.strokeText(spec.text, cx, cy + 6);
    g.fillStyle = '#f4fbff';
    g.shadowBlur = 12;
    g.fillText(spec.text, cx, cy + 6);
    g.restore();
  }

  if (spec.sub) {
    const sy = S * 0.855;
    g.save();
    g.font = '900 56px "Fredoka", "Inter", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8, 16, 28, 0.65)';
    g.lineWidth = 18;
    g.strokeText(spec.sub, cx, sy);
    g.strokeStyle = hex;
    g.shadowColor = hex;
    g.shadowBlur = 16;
    g.lineWidth = 10;
    g.strokeText(spec.sub, cx, sy);
    g.fillStyle = '#f4fbff';
    g.shadowBlur = 6;
    g.fillText(spec.sub, cx, sy);
    g.restore();
  }

  // Finas lineas de escaneo horizontales dentro del alfa del simbolo.
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < S; y += 8) g.fillRect(0, y, S, 2);
  g.restore();
}

function dispose_deep(obj) {
  obj.traverse((o) => {
    if (o.geometry && o.geometry !== CORE_GEO && o.geometry !== FACE_GEO) o.geometry.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (m === CORE_MAT) continue;
      // Las caras de las cartas estan en una cache compartida: se reparten
      // entre la mano, los abanicos de los rivales, el mazo y cada carta que
      // vuela. Destruirlas aqui las borraba de la memoria de video y la
      // siguiente vez habia que volver a subirlas enteras, que es de donde
      // salia el tiron al jugar o robar: un gasto que no se ve en el
      // procesador ni en la memoria porque ocurre en la tarjeta grafica.
      if (m.map && m.map.isCanvasTexture && !(m.map.userData && m.map.userData.compartida)) m.map.dispose?.();
      m.dispose?.();
    }
  });
}

export class World3D {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.camera = new THREE.PerspectiveCamera(45, 1, 1.0, 95);
    this.base_pos = new THREE.Vector3(0, 9.2, 13.8);
    this.base_look = new THREE.Vector3(0, 0.35, -0.4);
    this.cam_pos = this.base_pos.clone();
    this.cam_look = this.base_look.clone();
    this.parallax = new THREE.Vector2(0, 0);
    this.parallax_on = true;
    this.parallax_strength = 1.0;
    this.parallax_idle = 0;
    this.parallax_hold = false;
    this.camera.position.copy(this.base_pos);
    this.camera.lookAt(this.base_look);
    this.camera_moved = true;
    this.shake_timer = 0;

    this.tweens = [];
    this.bursts = [];
    this.flying = 0;
    this.animated = [];
    this.particles = null;
    this.particle_mode = 'none';
    this.scenario = DEFAULT_SCENARIO;
    this.seats = SEAT_LAYOUTS[2];
    this.me = 0;
    this.hand_cards = [];
    this.hand_meshes = [];
    this.hovered = null;
    this.hover_enabled = false;
    this.direction = 1;

    this._lights();
    this._planet();
    this._center();
    this._deck();
    this._hands();
    this.resize();
    this.set_scenario(DEFAULT_SCENARIO);
  }

  // ------------------------------------------------------------------ montaje
  _lights() {
    this.amb = new THREE.AmbientLight(0xffffff, 0.38);
    this.scene.add(this.amb);
    this.hemi = new THREE.HemisphereLight(0xe4f7ff, 0x4ca61e, 0.92);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff8dc, 0.92);
    this.sun.position.set(6, 18, 10);
    this.scene.add(this.sun);
    this.accent = new THREE.PointLight(0xffffff, 0, 26);
    this.accent.position.set(-4, 5, -5);
    this.scene.add(this.accent);
  }

  _planet() {
    // El centro cae un radio por debajo de la altura de juego: la cima del
    // planeta queda exactamente donde se apoyan las cartas.
    this.planet_center = new THREE.Vector3(0, TABLE_TOP_Y - PLANET_R, 0);
    this.planet_mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02 });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 56, 40), this.planet_mat);
    this.dome.position.copy(this.planet_center);
    this.scene.add(this.dome);

    this.halo_mat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false,
    });
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R + 0.48, 36, 28), this.halo_mat);
    this.halo.position.copy(this.planet_center);
    this.scene.add(this.halo);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(PLANET_R + 1.4, PLANET_R + 3.2, 64),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee, transparent: true, opacity: 0.36, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.ring.position.set(0, -PLANET_R + 8.8, -1.8);
    this.ring.rotation.set(Math.PI / 2 - 0.36, 0.18, 0.12);
    this.ring.visible = false;
    this.scene.add(this.ring);

    this.beams_mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.AdditiveBlending, color: 0xfff8b5, map: beams_canvas(),
    });
    this.beams = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), this.beams_mat);
    this.beams.position.set(0, 3.2, -14);
    this.scene.add(this.beams);

    this.aurora = new THREE.Group();
    [0x34d399, 0x38bdf8, 0xc084fc].forEach((col, i) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 4.2, 12, 1),
        new THREE.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.24, side: THREE.DoubleSide,
          depthWrite: false, blending: THREE.AdditiveBlending,
        }),
      );
      m.position.set((i - 1) * 4, 5.2 + i * 0.9, -15 - i * 1.2);
      m.rotation.z = (i - 1) * 0.08;
      this.aurora.add(m);
    });
    this.aurora.visible = false;
    this.scene.add(this.aurora);

    this.group = new THREE.Group();          // todo lo que pone cada escenario
    this.scene.add(this.group);
  }

  _center() {
    // Aro de turno: dos tubos curvos con su punta, girando segun el sentido.
    this.arrow_ring = new THREE.Group();
    this.arrow_ring.position.y = CENTER_RING_Y;
    this.arrow_mat = new THREE.MeshBasicMaterial({ color: 0xe52521, transparent: true, opacity: 0.92, depthWrite: false });
    const build_arrows = (dir) => {
      const grp = new THREE.Group();
      for (const sa of [0, Math.PI]) {
        const pts = [];
        for (let i = 0; i < 18; i++) {
          const a = sa + dir * (i / 17) * Math.PI * 0.72;
          pts.push(new THREE.Vector3(Math.cos(a) * RING_RADIUS, 0, Math.sin(a) * RING_RADIUS));
        }
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.14, 8, false),
          this.arrow_mat,
        );
        tube.renderOrder = 95;
        grp.add(tube);
        const ea = sa + dir * Math.PI * 0.72;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.64, 8), this.arrow_mat);
        head.position.set(Math.cos(ea) * RING_RADIUS, 0, Math.sin(ea) * RING_RADIUS);
        // La punta del cono apunta a +Y; se alinea exactamente con la tangente
        // del arco para que ambas flechas senalen siempre el sentido de giro.
        const tangent = new THREE.Vector3(-Math.sin(ea) * dir, 0, Math.cos(ea) * dir).normalize();
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
        head.renderOrder = 95;
        grp.add(head);
      }
      return grp;
    };
    this.arrow_cw = build_arrows(1);
    this.arrow_ccw = build_arrows(-1);
    this.arrow_ccw.visible = false;
    this.arrow_ring.add(this.arrow_cw, this.arrow_ccw);
    this.scene.add(this.arrow_ring);

    this.tri = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.6, 4),
      new THREE.MeshBasicMaterial({ color: 0xe52521, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.tri.rotation.z = Math.PI;
    this.tri.position.set(0, 0.65, -RING_RADIUS - 0.35);
    this.tri.renderOrder = 96;
    this.scene.add(this.tri);

    this.discard = new THREE.Group();
    this.discard.position.set(DISCARD_X, DISCARD_BASE_Y, 0);
    this.scene.add(this.discard);

    // Holograma de bloqueo/carta: se proyecta hacia arriba desde el descarte
    // con haz translucido, lineas de escaneo y el simbolo flotando mirando a camara.
    this.skip = new THREE.Group();
    this.skip.position.set(DISCARD_X, DISCARD_BASE_Y + 0.1, 0);
    this.skip.visible = false;

    this.holo_time = 0;
    this.holo_color = new THREE.Color(FACE_HEX[CardColor.RED]);
    this.holo_canvas = document.createElement('canvas');
    this.holo_canvas.width = 512;
    this.holo_canvas.height = 512;
    paint_holo_emblem(this.holo_canvas, holo_spec(null), FACE_HEX[CardColor.RED]);
    this.holo_tex = new THREE.CanvasTexture(this.holo_canvas);
    this.holo_tex.colorSpace = THREE.SRGBColorSpace;
    this.holo_tex.needsUpdate = true;

    // 1. Aro emisor plano sobre la carta superior.
    this.holo_base_mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: this.holo_color.clone() },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float pulse = 0.78 + 0.22 * sin(uTime * 5.0 - d * 12.0);
          float ring = smoothstep(1.0, 0.76, d) * smoothstep(0.45, 0.72, d);
          float core = smoothstep(0.75, 0.56, d) * 0.22;
          float angle = atan(p.y, p.x);
          float dash = 0.72 + 0.28 * sin(angle * 8.0 + uTime * 2.5);
          float alpha = clamp((ring * dash * 0.85 + core) * pulse, 0.0, 0.9);
          vec3 col = mix(uColor, vec3(0.92, 0.98, 1.0), 0.35 * ring);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05), this.holo_base_mat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.04;
    baseRing.renderOrder = 178;
    this.skip.add(baseRing);

    // 2. Haz conico translucido con lineas de escaneo y brillo Fresnel.
    this.holo_beam_mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: this.holo_color.clone() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewDir = -mvPos.xyz;
          vNormal = normalMatrix * normal;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float nLen = max(length(vNormal), 0.0001);
          float vLen = max(length(vViewDir), 0.0001);
          float ndv = abs(dot(vNormal / nLen, vViewDir / vLen));
          float fresnel = pow(max(0.0, 1.0 - ndv), 1.5);
          float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          float scan = 0.72 + 0.28 * sin(vUv.y * 74.0 - uTime * 9.0);
          float sweep = exp(-pow(abs(vUv.y - fract(uTime * 0.55)) * 7.0, 2.0));
          float rays = 0.8 + 0.2 * sin(vUv.x * 6.28318 * 14.0 + uTime * 1.1);
          float flicker = 0.92 + 0.08 * sin(uTime * 31.0);
          float alpha = (fresnel * 0.50 + 0.12 + sweep * 0.28) * vFade * scan * rays * flicker;
          alpha = clamp(alpha, 0.0, 0.62);
          vec3 col = mix(uColor, vec3(0.92, 0.98, 1.0), clamp(sweep * 0.55 + fresnel * 0.28, 0.0, 0.7));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 0.74, SKIP_HEIGHT, 44, 1, true),
      this.holo_beam_mat,
    );
    beam.position.y = SKIP_HEIGHT / 2;
    beam.renderOrder = 180;
    this.skip.add(beam);

    // 3. Anillo laser fino que sube y baja escaneando el haz.
    this.holo_ring_mat = new THREE.MeshBasicMaterial({
      color: this.holo_color.clone().lerp(new THREE.Color(0xffffff), 0.35),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.holo_scan_ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.024, 8, 48), this.holo_ring_mat);
    this.holo_scan_ring.rotation.x = Math.PI / 2;
    this.holo_scan_ring.position.y = 0.6;
    this.holo_scan_ring.renderOrder = 182;
    this.skip.add(this.holo_scan_ring);

    // 4. Simbolo o numero flotante holografico (siempre orientado a camara).
    this.holo_head = new THREE.Group();
    this.holo_head.position.set(0, 1.22, 0);
    this.holo_sym_mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: this.holo_color.clone() },
        uMap: { value: this.holo_tex },
        uOpacity: { value: 0.96 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;
          float scan = 0.88 + 0.12 * sin(vUv.y * 92.0 - uTime * 11.0);
          float band = exp(-pow(abs(vUv.y - fract(uTime * 0.45)) * 8.0, 2.0)) * 0.35;
          float flicker = 0.95 + 0.05 * sin(uTime * 27.0);
          vec3 col = mix(tex.rgb, mix(uColor, vec3(1.0), 0.72), band);
          gl_FragColor = vec4(col * scan * flicker, clamp(tex.a * uOpacity, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.holo_echo_mat = this.holo_sym_mat.clone();
    this.holo_echo_mat.uniforms = {
      uTime: this.holo_sym_mat.uniforms.uTime,
      uColor: this.holo_sym_mat.uniforms.uColor,
      uMap: this.holo_sym_mat.uniforms.uMap,
      uOpacity: { value: 0.34 },
    };

    this.holo_echo = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 1.54), this.holo_echo_mat);
    this.holo_echo.position.set(0, 0, -0.11);
    this.holo_echo.renderOrder = 184;
    this.holo_head.add(this.holo_echo);

    this.holo_front = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.48), this.holo_sym_mat);
    this.holo_front.renderOrder = 186;
    this.holo_head.add(this.holo_front);
    this.skip.add(this.holo_head);

    // 5. Particulas finas ascendentes dentro del haz de proyeccion.
    const sparkCount = 16;
    const sparkPos = new Float32Array(sparkCount * 3);
    this.holo_spark_seeds = [];
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.4;
      const r = 0.55 + Math.random() * 0.42;
      const y = Math.random() * (SKIP_HEIGHT - 0.15);
      sparkPos[i * 3] = Math.cos(a) * r;
      sparkPos[i * 3 + 1] = y;
      sparkPos[i * 3 + 2] = Math.sin(a) * r;
      this.holo_spark_seeds.push({ a, r, speed: 0.45 + Math.random() * 0.65 });
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.holo_spark_mat = new THREE.PointsMaterial({
      color: this.holo_color.clone().lerp(new THREE.Color(0xffffff), 0.45),
      size: 0.11,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.holo_sparks = new THREE.Points(sparkGeo, this.holo_spark_mat);
    this.holo_sparks.renderOrder = 185;
    this.skip.add(this.holo_sparks);

    this.scene.add(this.skip);

    this.shock = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 36),
      new THREE.MeshBasicMaterial({ color: 0xffe859, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.shock.rotation.x = -Math.PI / 2;
    this.shock.position.set(DISCARD_X, CENTER_RING_Y + 0.02, 0);
    this.shock.renderOrder = 94;
    this.scene.add(this.shock);
  }

  _deck() {
    this.deck_group = new THREE.Group();
    const DEPTH = 0.38;
    const block_geo = new THREE.ExtrudeGeometry(CORE_SHAPE, { depth: DEPTH, bevelEnabled: false, curveSegments: 10 });
    block_geo.translate(0, 0, -DEPTH / 2);
    const block = new THREE.Mesh(block_geo, new THREE.MeshBasicMaterial({
      map: stripe_canvas(), color: 0xffffff,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    }));
    block.rotation.x = Math.PI / 2;
    block.renderOrder = 100;
    this.deck_group.add(block);
    this.deck_block = block;

    const top = new THREE.Mesh(FACE_GEO, new THREE.MeshBasicMaterial({ map: back_texture(), side: THREE.FrontSide }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = DEPTH / 2 + 0.008;
    top.renderOrder = 105;
    this.deck_group.add(top);
    this.deck_top = top;

    // Area tactil invisible un poco mas amplia que el mazo para que robar
    // carta con el dedo en movil sea comodo y preciso.
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(CARD_W + 0.4, 0.9, CARD_H + 0.35),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    hit.position.y = 0.12;
    this.deck_group.add(hit);

    this.diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0xffd926, emissive: 0xaa6600, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.18 }),
    );
    this.diamond.scale.set(0.55, 0.82, 0.55);
    this.diamond.position.set(0, 0.88, 0);
    this.diamond.renderOrder = 108;
    this.deck_group.add(this.diamond);

    this.deck_group.position.set(DECK_X, DRAW_PILE_BASE_Y + 0.19, 0);
    this.deck_group.rotation.set(0, 0.04, 0);
    this.scene.add(this.deck_group);
  }

  _hands() {
    this.fans = [null, new THREE.Group(), new THREE.Group(), new THREE.Group()];
    for (let i = 1; i <= 3; i++) this.scene.add(this.fans[i]);
    this.hand = new THREE.Group();
    this.hand.position.set(0, 2.14, 6.26);
    this.hand.rotation.set(-0.36, 0, 0);
    this.scene.add(this.hand);
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
  }

  // ------------------------------------------------------------------ cartas
  _card(card) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(CORE_GEO, CORE_MAT);
    g.add(core);
    const front = new THREE.Mesh(FACE_GEO, new THREE.MeshBasicMaterial({ map: front_texture(card), side: THREE.FrontSide }));
    front.position.z = FACE_Z;
    g.add(front);
    const back = new THREE.Mesh(FACE_GEO, new THREE.MeshBasicMaterial({ map: back_texture(), side: THREE.FrontSide }));
    back.position.z = -FACE_Z;
    back.rotation.set(0, Math.PI, 0);
    g.add(back);
    g.userData = { card, core, front, back };
    return g;
  }

  _order(group, base) {
    const d = group.userData;
    if (!d) return;
    if (d.core) d.core.renderOrder = base;
    if (d.front) d.front.renderOrder = base + 1;
    if (d.back) d.back.renderOrder = base + 1;
  }

  // ------------------------------------------------------------------ escenario
  set_scenario(id) {
    const meta = get_scenario(id);
    this.scenario = meta.id;

    // Fuera lo del escenario anterior, incluidas sus texturas.
    while (this.group.children.length) {
      const ch = this.group.children[0];
      dispose_deep(ch);
      this.group.remove(ch);
    }
    this.animated = [];
    if (this.particles) {
      this.scene.remove(this.particles);
      dispose_deep(this.particles);
      this.particles = null;
    }
    this.particle_mode = 'none';
    this.aurora.visible = false;
    this.ring.visible = false;
    this.accent.intensity = 0;

    const planet = meta.cat === 'planet';
    this.dome.visible = planet;
    this.halo.visible = planet;
    this.beams.visible = planet;
    if (this.scene.background?.dispose) this.scene.background.dispose();
    if (planet && this.planet_mat.map?.dispose) this.planet_mat.map.dispose();

    const w = {
      group: this.group,
      hemi: this.hemi, sun: this.sun, accent: this.accent,
      beams_mat: this.beams_mat, halo_mat: this.halo_mat, planet_mat: this.planet_mat,
      aurora: this.aurora, ring: this.ring,
      animated: this.animated,
      sky: (a, b, c, stars) => { this.scene.background = make_sky_tex(a, b, c, stars); },
      fog: (hex, near, far) => { this.scene.fog = hex === null ? null : new THREE.Fog(hex, near, far); },
      place: (obj, theta, phi, hOff) => this.place_on_planet(obj, theta, phi, hOff),
      cloud: (x, y, z, s, color) => this._cloud(x, y, z, s, color),
      particles: (...a) => this._particles(...a),
    };
    build_scenario(meta.id, w);
    if (planet) this.planet_mat.needsUpdate = true;
    this._layout_fans();

    // Entrada: el mundo crece un pelin hasta su tamano.
    this._kill(this.group);
    this.group.scale.setScalar(0.92);
    this._tween(this.group, this.group.scale, { x: 1, y: 1, z: 1 }, 0.32, Easing.outBack);
    return meta;
  }

  /** Pone un objeto sobre la superficie del planeta, de pie en su normal. */
  place_on_planet(obj, theta, phi, hOff) {
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ).normalize();
    obj.position.copy(this.planet_center).addScaledVector(dir, PLANET_R + (hOff || 0));
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }

  _cloud(x, y, z, s, color) {
    const mat = new THREE.MeshStandardMaterial({ color: color || 0xffffff, roughness: 0.95, flatShading: true });
    const cloud = new THREE.Group();
    for (const [dx, dy, dz, r] of [[0, 0, 0, 1.5], [-1.5, -0.25, 0.2, 1.05], [1.45, -0.3, -0.15, 1.15], [0.6, 0.55, 0.3, 0.95], [-0.7, 0.4, -0.25, 0.85]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat);
      puff.position.set(dx, dy, dz);
      cloud.add(puff);
    }
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(s || 1);
    this.group.add(cloud);
    return cloud;
  }

  _particles(mode, color, count, spreadX, heightY, zOffset, size) {
    this.particle_mode = mode;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * spreadX;
      pos[i * 3 + 1] = -2 + Math.random() * heightY;
      pos[i * 3 + 2] = zOffset + (Math.random() - 0.5) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: size || 0.16, transparent: true, opacity: 0.85, depthWrite: false });
    this.particles = new THREE.Points(geo, mat);
    this.scene.add(this.particles);
  }

  // ------------------------------------------------------------------ asientos
  set_seats(player_count, me = 0) {
    this.seats = SEAT_LAYOUTS[player_count] || SEAT_LAYOUTS[4];
    this.me = me;
    this._layout_fans();
  }

  /** Qué ranura visual (arriba, izquierda, derecha) ocupa un jugador. */
  slot_of(index) {
    const n = this.seats.length;
    const rel = ((index - this.me) % n + n) % n;
    return SLOT[this.seats[rel]];
  }

  /** Coloca los abanicos a la altura que toca: sobre la mesa o en la ladera. */
  _layout_fans() {
    const table = !get_scenario(this.scenario).cat.startsWith('planet');
    const k = this.spread === undefined ? 1 : this.spread;
    for (let p = 1; p <= 3; p++) {
      const g = this.fans[p];
      if (table) {
        // Sobre una mesa el borde de abajo tiene que quedar por encima del tablero.
        if (p === 1) { g.position.set(1.7, 1.42, -5.25); g.rotation.set(-0.18, -0.08, 0); }
        if (p === 2) { g.position.set(-5.5 * k, 1.36, 0.3); g.rotation.set(-0.16, 0.92, 0.08); }
        if (p === 3) { g.position.set(5.5 * k, 1.36, 0.3); g.rotation.set(-0.16, -0.92, -0.08); }
      } else {
        // En un planeta siguen la curva del suelo de forma simetrica.
        if (p === 1) { g.position.set(1.35, 1.05, -5.5); g.rotation.set(-0.22, -0.08, 0); }
        if (p === 2) { g.position.set(-5.85 * k, 0.25, 0.35); g.rotation.set(-0.26, 0.9, 0.32); }
        if (p === 3) { g.position.set(5.85 * k, 0.25, 0.35); g.rotation.set(-0.26, -0.9, -0.32); }
      }
    }
  }

  seat_world_position(index, y = 0) {
    const slot = this.slot_of(index);
    if (slot === 0) return this.hand.position.clone().setY(this.hand.position.y + y);
    return this.fans[slot].position.clone().setY(this.fans[slot].position.y + y);
  }

  /** El pin del avatar, alineado con el abanico de cada jugador y la pantalla. */
  seat_screen_position(index) {
    const slot = this.slot_of(index);
    const r = this.rect || this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    const portrait = w < h;
    const low = h < 470;
    const pin = Math.min(74, Math.max(50, w * 0.06));
    const half_pin = pin * 0.5;
    const pad_x = Math.max(52, half_pin + 14);
    const min_y = low ? 116 : (portrait ? 120 : 108);
    const max_y = h - (half_pin + 36);
    const proj = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    };

    if (slot === 0) {
      // En vertical va en la banda inferior libre, debajo del abanico de cartas,
      // para nunca tapar ninguna carta ni quedar detras de ella.
      const x = portrait ? Math.max(44, half_pin + 18) : Math.max(pad_x + 10, Math.round(w * 0.08));
      const y = portrait ? max_y : Math.min(max_y, h - Math.round(half_pin + (low ? 30 : 38)));
      return { x, y };
    }

    if (slot === 1) {
      const f = this.fans[1].position;
      const fc = proj(f.x, f.y, f.z);
      const fan_edge = proj(f.x - 1.15, f.y, f.z);
      const gap = Math.max(18, pin * 0.3);
      const x = Math.max(pad_x, Math.min(w - pad_x, fan_edge.x - half_pin - gap));
      return { x, y: Math.max(min_y, Math.min(max_y, fc.y)) };
    }

    // Izquierda (2) y derecha (3): centrados sobre su abanico y ambos a la misma
    // altura, dejando aire entre la etiqueta de nombre y las cartas.
    const f = this.fans[slot].position;
    const f2 = this.fans[2].position;
    const f3 = this.fans[3].position;
    const fc = proj(f.x, f.y, f.z);
    const top_y = Math.min(
      proj(f2.x, f2.y + CARD_H * 0.36, f2.z).y,
      proj(f3.x, f3.y + CARD_H * 0.36, f3.z).y,
    );
    const side_clearance = half_pin + 34 + (portrait ? 6 : 0);
    return {
      x: Math.max(pad_x, Math.min(w - pad_x, fc.x)),
      y: Math.max(min_y, Math.min(max_y, top_y - side_clearance)),
    };
  }

  /** El mazo, ya en pixeles: el aviso de «toca el mazo» cuelga de ahi. */
  deck_screen_position() {
    const r = this.rect || this.canvas.getBoundingClientRect();
    const v = this.deck_top_position().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height };
  }

  // ------------------------------------------------------------------ estado
  sync_deck(n) {
    const vis = n > 0;
    this.deck_group.visible = vis;
    if (!vis) return;
    // El bloque adelgaza apoyado en la mesa y la carta superior baja con el.
    const k = Math.max(0.18, Math.min(1, n / 60));
    const h = 0.38 * k;
    this.deck_block.scale.z = k;
    this.deck_block.position.y = -0.19 + h / 2;
    if (this.deck_top) this.deck_top.position.y = -0.19 + h + 0.008;
  }

  sync_discard(cards) {
    while (this.discard.children.length) {
      const c = this.discard.children[0];
      dispose_deep(c); this.discard.remove(c);
    }
    const shown = cards.slice(-MAX_DISCARD_SHOWN);
    shown.forEach((d, i) => {
      const c = this._card(CardData.from_dict(d));
      c.rotation.set(-Math.PI / 2, 0, ((i * 2654435761) % 1000 / 1000 - 0.5) * 0.5);
      c.position.set(((i * 40503) % 100 / 100 - 0.5) * 0.12, i * DISCARD_STEP_Y, ((i * 69621) % 100 / 100 - 0.5) * 0.12);
      this._order(c, 110 + i * 3);
      this.discard.add(c);
    });
    if (this.skip.visible) this.skip.position.y = this.discard_top_y() + 0.08 + SKIP_HEIGHT / 2;
  }

  discard_top_y() {
    return DISCARD_BASE_Y + Math.max(0, this.discard.children.length - 1) * DISCARD_STEP_Y + 0.015;
  }

  discard_land_y() {
    return DISCARD_BASE_Y + Math.min(MAX_DISCARD_SHOWN - 1, this.discard.children.length) * DISCARD_STEP_Y;
  }

  sync_opponent(index, count) {
    const slot = this.slot_of(index);
    if (slot === 0) return;
    const g = this.fans[slot];
    while (g.children.length) { const c = g.children[0]; dispose_deep(c); g.remove(c); }
    const vis = Math.min(count, MAX_OPP_CARDS);
    const wild = new CardData(CardColor.WILD, 6, -1, 'x');
    for (let i = 0; i < vis; i++) {
      const c = this._card(wild);
      const t = vis === 1 ? 0 : (i / (vis - 1)) * 2 - 1;
      c.position.set(t * 0.72, -Math.pow(t, 2) * 0.18, i * 0.028);
      c.rotation.set(0, 0, -t * 0.22);
      c.scale.setScalar(0.68);
      this._order(c, 80 + slot * 30 + i * 3);
      g.add(c);
    }
  }

  /** La mano propia, en 3D. Las que no se pueden jugar quedan apagadas. */
  sync_hand(cards, playable, my_turn) {
    if (this.dragging) {
      const dm = this.dragging.mesh;
      this._kill(dm);
      this.hand.attach(dm);
      this.dragging = null;
    }
    // La mano se ordena solo para verla. El motor guarda las cartas en el
    // orden en que llegaron, y ese orden importa para el reparto y para la
    // sala; aqui se ordena una copia, de modo que robar una carta no
    // desbaraja el abanico: entra en su sitio, junto a las de su color.
    cards = ordenar_mano(cards);
    this.hand_cards = cards.slice();
    const n = cards.length;

    // Las cartas que ya estaban se reaprovechan y se deslizan a su hueco
    // nuevo. Antes la mano se tiraba y se rehacia entera en cada cambio: de
    // ahi el corte al robar, porque la carta no entraba, aparecia.
    const antes = new Map();
    for (const m of this.hand_meshes) antes.set(m.userData.card.id, m);

    const half = (n - 1) / 2;
    const spacing = Math.min(1.06, Math.max(0.52, 5.6 / Math.max(1, n)));
    this.hand_spacing = spacing;
    // Abanico de verdad: las cartas giran alrededor de un punto por debajo de
    // la mano, como al sujetarlas con una sola mano. El angulo total se reparte
    // entre todas y se limita, para que con quince cartas no den la vuelta.
    const paso = Math.min(FAN_PASO, FAN_MAX / Math.max(1, n - 1));
    const radio = FAN_RADIO;

    this.hand_meshes = [];
    const vistas = new Set();
    cards.forEach((card, i) => {
      const norm = n === 1 ? 0 : (i - half) / half;
      const ang = (i - half) * paso;
      const bx = Math.sin(ang) * radio;
      const by = Math.cos(ang) * radio - radio - Math.pow(norm, 2) * 0.1;
      const bz = i * 0.032;
      const brz = -ang;
      const orden = 200 + i * 3;

      let m = antes.get(card.id);
      const nueva = !m;
      if (nueva) { m = this._card(card); this.hand.add(m); }
      vistas.add(card.id);

      const ok = !my_turn || playable.has(card.id);
      m.userData.playable = playable.has(card.id);
      m.userData.front.material.color.setHex(ok ? 0xffffff : 0x7b808c);
      m.userData.hand_idx = i;
      m.userData.base = new THREE.Vector3(bx, by, bz);
      m.userData.base_rz = brz;
      m.userData.base_order = orden;
      this._order(m, orden);
      this._kill(m);
      m.visible = true;

      if (nueva) {
        // La que llega sube a su sitio desde un poco mas abajo, para que se
        // vea de donde sale y que el abanico le ha hecho hueco.
        m.position.set(bx, by - 0.55, bz);
        m.rotation.set(0, 0, brz);
        m.scale.setScalar(0.45);
        this._tween(m, m.position, { x: bx, y: by, z: bz }, 0.3, Easing.outBack);
        this._tween(m, m.scale, { x: 1, y: 1, z: 1 }, 0.3, Easing.outBack);
      } else {
        this._tween(m, m.position, { x: bx, y: by, z: bz }, 0.24, Easing.outCubic);
        this._tween(m, m.rotation, { x: 0, y: 0, z: brz }, 0.24, Easing.outCubic);
        this._tween(m, m.scale, { x: 1, y: 1, z: 1 }, 0.24, Easing.outCubic);
      }
      this.hand_meshes.push(m);
    });

    for (const [id, m] of antes) {
      if (vistas.has(id)) continue;
      this._kill(m); this.hand.remove(m); dispose_deep(m);
    }
    this.hovered = null;
    this.fit_hand();
    // El puntero no se ha movido, pero la mano si: hay que volver a levantar
    // la carta que tenga debajo, o el realce se perderia en cada redibujado.
    this.update_hover();
  }

  /**
   * Encoge el abanico hasta que quepa de lado a lado.
   *
   * La camara es la misma en todas las pantallas, asi que en vertical el mundo
   * se ve mucho mas estrecho y una mano de diez cartas se saldria por los dos
   * costados. En apaisado no se toca nada: el factor sale 1.
   */
  fit_hand() {
    const mul = this.view_mul || 1;
    const n = this.hand_meshes.length;
    if (!n) { this.hand.scale.setScalar(mul); return; }
    const r = this.rect || this.canvas.getBoundingClientRect();

    // Se mide en pixeles, no en unidades de mundo, porque es en pixeles donde
    // la carta se ve grande o pequena: la mano esta mucho mas cerca de la
    // camara que el descarte y la perspectiva la agranda al doble. Se usan las
    // posiciones de reposo, no las mallas, para que realzar o arrastrar una
    // carta no cambie la escala de toda la mano.
    this.hand.scale.setScalar(1);
    this.hand.updateMatrixWorld(true);
    const caja = (i) => {
      const m = this.hand_meshes[i];
      const b = m.userData.base;
      // La carta esta girada sobre su eje y tiene grosor: las dos cosas
      // ensanchan lo que se ve, asi que entran en la cuenta.
      const rz = m.userData.base_rz || 0;
      const cos = Math.cos(rz), sin = Math.sin(rz);
      let iz = Infinity, de = -Infinity, ar = Infinity, ab = -Infinity;
      for (const dx of [-CARD_W / 2, CARD_W / 2]) {
        for (const dy of [-CARD_H / 2, CARD_H / 2]) {
          for (const dz of [-CORE_DEPTH / 2, CORE_DEPTH / 2]) {
            const v = new THREE.Vector3(b.x + dx * cos - dy * sin, b.y + dx * sin + dy * cos, b.z + dz);
            this.hand.localToWorld(v).project(this.camera);
            const x = (v.x * 0.5 + 0.5) * r.width;
            const y = (-v.y * 0.5 + 0.5) * r.height;
            iz = Math.min(iz, x); de = Math.max(de, x);
            ar = Math.min(ar, y); ab = Math.max(ab, y);
          }
        }
      }
      return { iz, de, alto: ab - ar, ancho: de - iz };
    };
    const media = caja(n >> 1);
    let iz_px = Infinity, de_px = -Infinity;
    for (let i = 0; i < n; i++) { const c = caja(i); iz_px = Math.min(iz_px, c.iz); de_px = Math.max(de_px, c.de); }
    const ancho_px = Math.max(1, de_px - iz_px);
    const k_alto = (r.height * MAX_ALTO_CARTA) / Math.max(1, media.alto);
    const k_ancho = (r.width * MAX_ANCHO_MANO) / ancho_px;
    const k_carta = (r.width * MAX_ANCHO_CARTA) / Math.max(1, media.ancho);
    const escala = Math.min(mul, k_alto, k_ancho, k_carta);
    this.hand.scale.setScalar(Number.isFinite(escala) && escala > 0 ? escala : 1);
  }

  set_ring(color, direction) {
    this.direction = direction >= 0 ? 1 : -1;
    if (this.arrow_cw) this.arrow_cw.visible = this.direction === 1;
    if (this.arrow_ccw) this.arrow_ccw.visible = this.direction === -1;
    const hex = FACE_HEX[color] || '#e52521';
    this.arrow_mat.color.set(hex);
    this.tri.material.color.set(hex);
  }

  pulse_ring() {
    this._kill(this.arrow_ring);
    this.arrow_ring.scale.setScalar(1.14);
    this._tween(this.arrow_ring, this.arrow_ring.scale, { x: 1, y: 1, z: 1 }, 0.3, Easing.outBack);
  }

  show_skip(color, slam, card = null) {
    const hex = FACE_HEX[color] || '#e52521';
    this.holo_color.set(hex);
    this.holo_base_mat.uniforms.uColor.value.copy(this.holo_color);
    this.holo_beam_mat.uniforms.uColor.value.copy(this.holo_color);
    this.holo_sym_mat.uniforms.uColor.value.copy(this.holo_color);
    this.holo_ring_mat.color.copy(this.holo_color).lerp(new THREE.Color(0xffffff), 0.35);
    this.holo_spark_mat.color.copy(this.holo_color).lerp(new THREE.Color(0xffffff), 0.45);
    paint_holo_emblem(this.holo_canvas, holo_spec(card), hex);
    this.holo_tex.needsUpdate = true;

    this.skip.visible = true;
    const y = this.discard_top_y() + 0.02;
    this.skip.position.set(DISCARD_X, y, 0);
    if (slam) {
      this._kill(this.skip);
      this.skip.scale.set(0.42, 0.08, 0.42);
      this._tween(this.skip, this.skip.scale, { x: 1, y: 1, z: 1 }, 0.34, Easing.outBack);
      this.shockwave(color);
      this.shake_timer = 0.16;
    } else {
      this.skip.scale.setScalar(1);
    }
  }

  hide_skip() {
    if (!this.skip.visible) return;
    this._kill(this.skip);
    this._tween(this.skip, this.skip.scale, { x: 0.65, y: 0.01, z: 0.65 }, 0.2, Easing.inQuad, () => {
      this.skip.visible = false;
    });
  }

  shockwave(color) {
    this._kill(this.shock);
    this.shock.material.color.set(FACE_HEX[color] || '#ffe859');
    this.shock.scale.setScalar(0.5);
    this.shock.material.opacity = 0.92;
    this._tween(this.shock, this.shock.scale, { x: 3.6, y: 3.6, z: 1 }, 0.5, Easing.outCubic);
    this._tween(this.shock, this.shock.material, { opacity: 0 }, 0.5, Easing.outQuad);
  }

  shake(dur = 0.2) { this.shake_timer = dur; }

  // ------------------------------------------------------------------ vuelos
  /** Una carta que vuela de un sitio a otro haciendo un arco. */
  fly(from, to, card, face_up, on_done) {
    this.flying++;
    const c = this._card(card);
    c.position.copy(from);
    if (!face_up) c.rotation.set(0, Math.PI, 0);
    this._order(c, 600);
    this.scene.add(c);
    const peak = Math.max(from.y, to.y) + 2.8;
    const done = () => {
      this.scene.remove(c); dispose_deep(c);
      this.flying--;
      on_done?.();
    };
    this._tween(c, c.position, { x: (from.x + to.x) / 2, y: peak, z: (from.z + to.z) / 2 }, 0.22, Easing.outQuad, () => {
      this._tween(c, c.position, { x: to.x, y: to.y, z: to.z }, 0.22, Easing.inQuad, done);
    });
    this._tween(c, c.rotation, { x: -Math.PI / 2, y: 0, z: (Math.random() - 0.5) * 0.4 }, 0.44, Easing.outCubic);
  }

  /** Igual que `fly`, pero devolviendo una promesa para la cola de eventos. */
  fly_async(from, to, card, face_up) {
    return new Promise((res) => this.fly(from, to, card, face_up, res));
  }

  deck_top_position() {
    const y = this.deck_top ? this.deck_top.position.y : 0.33;
    return this.deck_group.position.clone().setY(this.deck_group.position.y + y);
  }

  /** El descarte, ya en pixeles: lo usa el aviso de donde soltar. */
  discard_screen_position() {
    return this._screen_of(new THREE.Vector3(DISCARD_X, this.discard_land_y() + 0.6, 0));
  }

  discard_position() {
    return new THREE.Vector3(DISCARD_X, this.discard_land_y(), 0);
  }

  /** Reparto inicial: una carta por jugador y vuelta, como en una mesa real. */
  async animate_deal(player_count, per) {
    const from = this.deck_top_position();
    for (let r = 0; r < per; r++) {
      for (let p = 0; p < player_count; p++) {
        const to = this.seat_world_position(p, 0.2);
        this.fly(from, to, new CardData(CardColor.WILD, 6, -1, 'd'), false);
        await wait(0.045);
      }
    }
    while (this.flying > 0) await wait(0.04);
  }

  /** Una carta jugada sube en arco y aterriza boca arriba en el descarte. */
  animate_play(card_dict, from) {
    const card = CardData.from_dict(card_dict);
    const origin = from || this.hand.position.clone();
    return this.fly_async(origin, this.discard_position(), card, true);
  }

  /** Una carta robada va del mazo a su dueño; solo la mía enseña la cara. */
  animate_draw(to, card) {
    return this.fly_async(this.deck_top_position(), to, card || new CardData(CardColor.WILD, 6, -1, 'r'), !!card);
  }

  /** Chispas de colores en un punto del mundo. Duran poco y se van solas. */
  burst(color, at, count = 40) {
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.5;
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
      vel.push(Math.cos(a) * r, 1.4 + Math.random() * 2.2, Math.sin(a) * r);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(FACE_HEX[color] || '#ffe859'),
      size: 0.22, transparent: true, opacity: 1, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 300;
    this.scene.add(pts);
    this.bursts.push({ pts, vel, t: 0 });
  }

  color_burst(color, count = 40) {
    this.burst(color, new THREE.Vector3(DISCARD_X, 0.3, 0), count);
  }

  _tick_bursts(dt) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      const arr = b.pts.geometry.attributes.position.array;
      for (let k = 0; k < arr.length; k += 3) {
        arr[k] += b.vel[k] * dt;
        arr[k + 1] += b.vel[k + 1] * dt;
        arr[k + 2] += b.vel[k + 2] * dt;
        b.vel[k + 1] -= 5.2 * dt;            // gravedad
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.t / 0.9);
      if (b.t >= 0.9) {
        this.scene.remove(b.pts);
        dispose_deep(b.pts);
        this.bursts.splice(i, 1);
      }
    }
  }

  get busy() { return this.flying > 0; }

  // ------------------------------------------------------------------ puntero
  /**
   * Donde esta el puntero, en coordenadas de pantalla normalizadas.
   *
   * `mueve_camara` existe porque el dedo y el raton piden cosas distintas: el
   * raton pasea por encima y la camara lo sigue de lejos, pero un dedo solo
   * toca cuando quiere jugar, y si la camara le hiciera caso el mundo daria un
   * tumbo en cada toque. En tactil se apunta sin mover nada.
   */
  set_pointer(nx, ny, mueve_camara = true) {
    this.ndc.set(nx, ny);
    if (mueve_camara && this.parallax_on) {
      this.parallax.set(nx, ny);
      this.parallax_idle = 0;
    }
  }

  /** Devuelve la camara al centro sin alterar el punto de toque (ndc). */
  reset_parallax() {
    this.parallax.set(0, 0);
    this.parallax_idle = 0;
  }

  set_parallax_hold(hold) {
    this.parallax_hold = !!hold;
    if (!this.parallax_hold) this.parallax_idle = 0;
  }

  set_parallax(on) {
    this.parallax_on = on;
    if (!on) this.parallax.set(0, 0);
  }

  set_parallax_strength(v) { this.parallax_strength = v; }

  _pick(objects) {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.intersectObjects(objects, true);
  }

  /** Qué carta de la mano está bajo el puntero, si hay alguna. */
  hand_hit() {
    const hits = this._pick(this.hand_meshes.map((m) => m.userData.front));
    if (!hits.length) return null;
    const m = this.hand_meshes.find((x) => x.userData.front === hits[0].object);
    return m ? m.userData.card : null;
  }

  deck_hit() {
    if (!this.deck_group.visible) return false;
    return this._pick([this.deck_group]).length > 0;
  }

  // --------------------------------------------------------- arrastre
  /**
   * Coge la carta que haya bajo el puntero y la saca de la mano.
   *
   * Se pasa al `scene` con `attach`, que conserva la posicion en el mundo:
   * desde ahi la carta se mueve en coordenadas de mundo, sin pelearse con la
   * inclinacion del abanico. Al soltarla vuelve a la mano del mismo modo.
   */
  grab() {
    if (this.dragging) return null;
    const hits = this._pick(this.hand_meshes.map((m) => m.userData.front));
    if (!hits.length) return null;
    const m = this.hand_meshes.find((x) => x.userData.front === hits[0].object);
    if (!m) return null;
    if (this.hovered) {
      const h = this.hovered;
      this.hovered = null;
      if (h !== m) {
        this._kill(h);
        this._order(h, h.userData.base_order);
        const hb = h.userData.base;
        this._tween(h, h.position, { x: hb.x, y: hb.y, z: hb.z }, 0.16, Easing.outCubic);
        this._tween(h, h.rotation, { x: 0, y: 0, z: h.userData.base_rz }, 0.16, Easing.outCubic);
        this._tween(h, h.scale, { x: 1, y: 1, z: 1 }, 0.15, Easing.outCubic);
      }
    }
    this._kill(m);
    const desde = m.getWorldPosition(new THREE.Vector3());
    const hand_s = this.hand.scale.x || 1;
    this.scene.attach(m);
    this._order(m, 900);
    // Escala relativa a la mano: en movil la mano se encoge (hand_s < 1) y fijar
    // un 1.1 absoluto en espacio de mundo duplicaba el tamano de la carta.
    m.scale.setScalar(hand_s * 1.08);
    this.dragging = { mesh: m, desde, y0: this._screen_of(desde).y, soltable: false };
    return m.userData.card;
  }

  /** Lleva la carta cogida bajo el puntero, sobre un plano a media altura. */
  drag_to() {
    const d = this.dragging;
    if (!d) return false;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(DRAG_PLANE, p)) return d.soltable;
    d.mesh.position.copy(p);
    d.mesh.rotation.set(-0.95, 0, 0);
    // Se suelta cuando la carta ha subido lo bastante hacia el tablero. Es un
    // gesto, no una diana: en una pantalla de movil apuntar al descarte con el
    // pulgar seria pedir demasiado.
    const sube = d.y0 - this._screen_of(p).y;
    const antes = d.soltable;
    d.soltable = sube > (this.rect ? this.rect.height : 720) * 0.12;
    if (d.soltable !== antes) {
      this._kill(this.discard);
      const k = d.soltable ? 1.14 : 1;
      this._tween(this.discard, this.discard.scale, { x: k, y: k, z: k }, 0.16, Easing.outBack);
    }
    return d.soltable;
  }

  /** Suelta la carta. Devuelve si cayo dentro del tablero. */
  release() {
    const d = this.dragging;
    if (!d) return null;
    this.dragging = null;
    this._kill(this.discard);
    this._tween(this.discard, this.discard.scale, { x: 1, y: 1, z: 1 }, 0.18, Easing.outBack);
    return { card: d.mesh.userData.card, soltable: d.soltable, mesh: d.mesh };
  }

  /** Devuelve a su hueco una carta arrastrada que no llego a jugarse. */
  return_card(mesh, inmediato = false) {
    if (!mesh || !mesh.userData) return;
    if (!this.hand_meshes.includes(mesh)) return;
    const b = mesh.userData.base;
    if (!b) return;
    this._kill(mesh);
    this.hand.attach(mesh);
    this._order(mesh, mesh.userData.base_order);
    if (inmediato) {
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.set(0, 0, mesh.userData.base_rz);
      mesh.scale.setScalar(1);
      return;
    }
    if (mesh.scale.x > 1.25 || mesh.scale.x < 0.75) mesh.scale.setScalar(1.08);
    this._tween(mesh, mesh.position, { x: b.x, y: b.y, z: b.z }, 0.24, Easing.outCubic);
    this._tween(mesh, mesh.rotation, { x: 0, y: 0, z: mesh.userData.base_rz }, 0.24, Easing.outCubic);
    this._tween(mesh, mesh.scale, { x: 1, y: 1, z: 1 }, 0.22, Easing.outCubic);
  }

  /** Activa o desactiva el realce al pasar el raton (desactivado en tactil). */
  set_hover_enabled(on) {
    this.hover_enabled = !!on;
    if (!this.hover_enabled && this.hovered) {
      const h = this.hovered;
      this.hovered = null;
      this._kill(h);
      this._order(h, h.userData.base_order);
      const b = h.userData.base;
      if (b) {
        this._tween(h, h.position, { x: b.x, y: b.y, z: b.z }, 0.16, Easing.outCubic);
        this._tween(h, h.rotation, { x: 0, y: 0, z: h.userData.base_rz }, 0.16, Easing.outCubic);
        this._tween(h, h.scale, { x: 1, y: 1, z: 1 }, 0.15, Easing.outCubic);
      }
    }
  }

  /** De un punto del mundo a pixeles de pantalla. */
  _screen_of(v) {
    const r = this.rect || this.canvas.getBoundingClientRect();
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * r.width, y: (-p.y * 0.5 + 0.5) * r.height };
  }

  /** Levanta la carta señalada y devuelve la anterior a su sitio. */
  update_hover() {
    if (this.dragging) return false;
    if (!this.hover_enabled) {
      if (this.hovered) this.set_hover_enabled(false);
      return false;
    }
    const hits = this._pick(this.hand_meshes.map((m) => m.userData.front));
    let hit = null;
    if (hits.length) hit = this.hand_meshes.find((x) => x.userData.front === hits[0].object) || null;
    if (hit === this.hovered) return false;
    if (this.hovered) {
      const h = this.hovered;
      this._kill(h);
      this._order(h, h.userData.base_order);
      const b = h.userData.base;
      this._tween(h, h.position, { x: b.x, y: b.y, z: b.z }, 0.16, Easing.outCubic);
      this._tween(h, h.rotation, { x: 0, y: 0, z: h.userData.base_rz }, 0.16, Easing.outCubic);
      this._tween(h, h.scale, { x: 1, y: 1, z: 1 }, 0.15, Easing.outCubic);
    }
    this.hovered = hit;
    if (hit) {
      this._kill(hit);
      const b = hit.userData.base;
      this._order(hit, 500);
      this._tween(hit, hit.position, { y: b.y + 0.52, z: this.hand_meshes.length * 0.14 + 0.65 }, 0.14, Easing.outCubic);
      this._tween(hit, hit.rotation, { x: 0, y: 0, z: 0 }, 0.14, Easing.outCubic);
      this._tween(hit, hit.scale, { x: 1.12, y: 1.12, z: 1.12 }, 0.14, Easing.outCubic);
    }
    return true;
  }

  /** Sacudida lateral de una carta que no se puede jugar. */
  reject(card_id) {
    const m = this.hand_meshes.find((x) => x.userData.card.id === card_id);
    if (!m || !m.userData.base) return;
    this._kill(m);
    const b = m.userData.base;
    this._order(m, m.userData.base_order);
    this._tween(m, m.position, { y: b.y, z: b.z }, 0.16, Easing.outCubic);
    this._tween(m, m.rotation, { x: 0, y: 0, z: m.userData.base_rz }, 0.16, Easing.outCubic);
    this._tween(m, m.scale, { x: 1, y: 1, z: 1 }, 0.16, Easing.outCubic);
    const bx = b.x;
    this._tween(m, m.position, { x: bx + 0.18 }, 0.06, Easing.outQuad, () => {
      this._tween(m, m.position, { x: bx - 0.16 }, 0.07, Easing.outQuad, () => {
        this._tween(m, m.position, { x: bx }, 0.06, Easing.outQuad);
      });
    });
  }

  /** Dónde está en pantalla una carta de la mano (para globos y textos). */
  card_screen(card_id) {
    const m = this.hand_meshes.find((x) => x.userData.card.id === card_id);
    const r = this.rect || this.canvas.getBoundingClientRect();
    const p = new THREE.Vector3();
    (m || this.hand).getWorldPosition(p);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * r.width, y: (-p.y * 0.5 + 0.5) * r.height };
  }

  // ------------------------------------------------------------------ tweens
  _tween(target, obj, props, dur, ease, done) {
    const start = {};
    for (const k of Object.keys(props)) start[k] = obj[k];
    this.tweens.push({ target, obj, start, props, dur: Math.max(0.001, dur || 0.2), t: 0, ease: ease || Easing.outCubic, done: done || null });
  }

  _kill(target) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      if (this.tweens[i].target === target) this.tweens.splice(i, 1);
    }
  }

  _tick_tweens(dt) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const p = Math.min(1, tw.t / tw.dur);
      const e = tw.ease(p);
      for (const k of Object.keys(tw.props)) tw.obj[k] = tw.start[k] + (tw.props[k] - tw.start[k]) * e;
      if (p >= 1) {
        this.tweens.splice(i, 1);
        tw.done?.();
      }
    }
  }

  // ------------------------------------------------------------------ bucle
  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.rect = this.canvas.getBoundingClientRect();
    this.camera_moved = true;
    // La camara es siempre la misma, asi que en una pantalla estrecha el mundo
    // se veria mas estrecho y los abanicos de los lados se saldrian. En vez de
    // inventar un numero, se calcula a que distancia hay que ponerse para que
    // quepan los 5,8 de mundo que ocupan los rivales, y la mano se aleja con
    // ella para quedarse siempre en el mismo sitio de la pantalla.
    const media = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect;
    const falta = ANCHO_UTIL / Math.max(0.05, media);
    const mul = Math.min(1.7, Math.max(1, falta / BASE_DIST));
    this.view_mul = mul;
    // Cuando ni retirando la camara caben los rivales (una pantalla muy
    // estrecha llega al tope), se les acerca al centro lo justo para que no se
    // salgan. En apaisado sale 1 y se quedan donde se pusieron.
    const antes = this.spread;
    this.spread = Math.min(1, (BASE_DIST * mul * media * 0.9) / ANCHO_UTIL);
    if (antes === undefined || Math.abs(antes - this.spread) > 0.001) this._layout_fans();
    this.base_pos.set(0, CAM_Y * mul, CAM_Z * mul);
    this.hand.position.set(0, 2.08 * mul, 5.72 * mul);
    this.fit_hand();
  }

  render(dt) {
    const now = performance.now();
    this._tick_tweens(dt);
    this._tick_bursts(dt);

    this.beams.rotation.z += dt * 0.04;
    this.arrow_ring.rotation.y -= dt * 0.85 * this.direction;
    this.diamond.rotation.y += dt * 1.9;
    const top_y = this.deck_top ? this.deck_top.position.y : 0.33;
    this.diamond.position.y = top_y + 0.85 + Math.sin(now * 0.004) * 0.14;
    this.tri.position.y = 0.65 + Math.sin(now * 0.005) * 0.1;

    if (this.skip.visible) {
      this.holo_time += dt;
      const t = this.holo_time;
      this.holo_base_mat.uniforms.uTime.value = t;
      this.holo_beam_mat.uniforms.uTime.value = t;
      this.holo_sym_mat.uniforms.uTime.value = t;
      const wave = (t * 0.62) % 1;
      this.holo_scan_ring.position.y = 0.12 + wave * (SKIP_HEIGHT - 0.28);
      const rScale = (0.76 + wave * 0.44) / 0.9;
      this.holo_scan_ring.scale.setScalar(rScale);
      this.holo_ring_mat.opacity = 0.85 * Math.sin(wave * Math.PI);
      this.holo_head.position.y = 1.2 + Math.sin(t * 3.1) * 0.09;
      this.holo_head.lookAt(this.camera.position);
      this.holo_echo.position.x = Math.sin(t * 7.5) * 0.025;
      const sp = this.holo_sparks.geometry.attributes.position.array;
      for (let i = 0; i < this.holo_spark_seeds.length; i++) {
        const sd = this.holo_spark_seeds[i];
        let y = sp[i * 3 + 1] + dt * sd.speed;
        if (y > SKIP_HEIGHT) y -= SKIP_HEIGHT;
        const ang = sd.a + t * 0.55;
        const rr = sd.r * (0.78 + (y / SKIP_HEIGHT) * 0.42);
        sp[i * 3] = Math.cos(ang) * rr;
        sp[i * 3 + 1] = y;
        sp[i * 3 + 2] = Math.sin(ang) * rr;
      }
      this.holo_sparks.geometry.attributes.position.needsUpdate = true;
    }

    if (this.aurora.visible) {
      this.aurora.children.forEach((m, i) => {
        m.position.x = Math.sin(now * 0.0007 + i * 1.4) * 2.2;
        m.material.opacity = 0.18 + Math.sin(now * 0.0012 + i) * 0.08;
      });
    }
    if (this.ring.visible) this.ring.rotation.z += dt * 0.06;
    for (const o of this.animated) o.rotation.y += dt * 0.08;

    if (this.particles) {
      const arr = this.particles.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        if (this.particle_mode === 'snow') {
          arr[i + 1] -= dt * 1.6;
          arr[i] += Math.sin(now * 0.001 + i) * dt * 0.4;
          if (arr[i + 1] < -3) arr[i + 1] = 11;
        } else if (this.particle_mode === 'ember') {
          arr[i + 1] += dt * 1.9;
          arr[i] += Math.sin(now * 0.002 + i) * dt * 0.5;
          if (arr[i + 1] > 11) arr[i + 1] = -2;
        } else if (this.particle_mode === 'firefly') {
          arr[i + 1] += Math.sin(now * 0.002 + i) * dt * 0.35;
          arr[i] += Math.cos(now * 0.0015 + i) * dt * 0.25;
        } else if (this.particle_mode === 'dust') {
          arr[i] += dt * 0.9;
          if (arr[i] > 12) arr[i] = -12;
        }
      }
      this.particles.geometry.attributes.position.needsUpdate = true;
    }

    const sx = this.shake_timer > 0 ? (Math.random() - 0.5) * 0.24 : 0;
    const sy = this.shake_timer > 0 ? (Math.random() - 0.5) * 0.24 : 0;
    if (this.shake_timer > 0) this.shake_timer = Math.max(0, this.shake_timer - dt);

    // Tras soltar o dejar quieto el puntero, la camara vuelve sola al centro
    // para que la mano de cartas nunca quede en un angulo incomodo o recortada.
    this.parallax_idle += dt;
    if (!this.parallax_hold && this.parallax_idle > 0.35 && (this.parallax.x !== 0 || this.parallax.y !== 0)) {
      const k = Math.min(1, dt * 3.8);
      this.parallax.x *= 1 - k;
      this.parallax.y *= 1 - k;
      if (Math.abs(this.parallax.x) < 0.002) this.parallax.x = 0;
      if (Math.abs(this.parallax.y) < 0.002) this.parallax.y = 0;
    }

    const s = this.parallax_on ? this.parallax_strength : 0;
    const tx = this.base_pos.x + this.parallax.x * 2.15 * s;
    const ty = this.base_pos.y - this.parallax.y * 1.0 * s + Math.sin(now * 0.0008) * 0.08;
    const tz = this.base_pos.z - Math.abs(this.parallax.x) * 0.42 * s;
    const lx = this.base_look.x + this.parallax.x * 0.72 * s;
    const ly = this.base_look.y - this.parallax.y * 0.34 * s;

    const before = this.cam_pos.x + this.cam_pos.y + this.cam_pos.z + this.cam_look.x + this.cam_look.y;
    this.cam_pos.x += (tx - this.cam_pos.x) * 0.06;
    this.cam_pos.y += (ty - this.cam_pos.y) * 0.06;
    this.cam_pos.z += (tz - this.cam_pos.z) * 0.06;
    this.cam_look.x += (lx - this.cam_look.x) * 0.06;
    this.cam_look.y += (ly - this.cam_look.y) * 0.06;
    const after = this.cam_pos.x + this.cam_pos.y + this.cam_pos.z + this.cam_look.x + this.cam_look.y;
    if (Math.abs(after - before) > 0.0002) this.camera_moved = true;

    this.camera.position.set(this.cam_pos.x + sx, this.cam_pos.y + sy, this.cam_pos.z);
    this.camera.lookAt(this.cam_look);
    this.renderer.render(this.scene, this.camera);
  }
}

function wait(sec) { return new Promise((r) => setTimeout(r, sec * 1000)); }

export { SCENARIOS, DEFAULT_SCENARIO, get_scenario };
