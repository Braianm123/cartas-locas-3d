// Vista 3D: mesa, aro de turno, mazo, descarte, cartas de rivales y animaciones.
// La vista nunca modifica el estado: solo pinta eventos.
import * as THREE from '../vendor/three.module.js';
import { CardData, COLOR_HEX } from './card_data.js';

export const CARD_W = 0.72;
export const CARD_H = 1.06;
const CARD_T = 0.0024;                 // grosor aparente de una carta en la pila
const TABLE_R = 4.2;
const DECK_POS = new THREE.Vector3(-1.05, 0.18, 0.1);
const DISCARD_POS = new THREE.Vector3(0.95, 0.18, 0.1);

// Cuanto sigue la camara al puntero. Son numeros pequenos a proposito: el
// parallax tiene que notarse sin que nadie sepa decir que se movio algo.
const PARALLAX_X = 0.62;
const PARALLAX_Y = 0.30;
const PARALLAX_Z = 0.22;
const LOOK_X = 0.22;
const LOOK_Y = 0.10;
const MAX_DISCARD_SHOWN = 20;
const MAX_OPP_CARDS = 10;
// Las cartas de los rivales se ven de canto y en escorzo: a tamano completo
// compiten con el descarte, asi que se reducen.
const OPP_CARD_SCALE = 0.62;
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const FLAT = new THREE.Euler(-Math.PI / 2, 0, 0);

// Asientos en sentido horario en pantalla. El jugador local siempre abajo.
export const SEAT_LAYOUTS = {
  2: ['bottom', 'top'],
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
};
const SEAT_ANCHOR = {
  bottom: { pos: new THREE.Vector3(0, 0.18, 3.05), rot: 0 },
  left: { pos: new THREE.Vector3(-3.0, 0.18, 0.1), rot: Math.PI / 2 },
  top: { pos: new THREE.Vector3(0, 0.18, -2.9), rot: Math.PI },
  right: { pos: new THREE.Vector3(3.0, 0.18, 0.1), rot: -Math.PI / 2 },
};
// Los avatares se colocan al lado del abanico del rival, nunca sobre el banner.
const AVATAR_ANCHOR = {
  bottom: new THREE.Vector3(0, 0.5, 3.6),
  left: new THREE.Vector3(-3.55, 0.5, 1.55),
  top: new THREE.Vector3(-2.15, 0.5, -3.1),
  right: new THREE.Vector3(3.55, 0.5, 1.55),
};

// --------------------------------------------------------------------- texturas
const loader = new THREE.TextureLoader();
const texCache = new Map();
const matCache = new Map();
const CARD_GEO = new THREE.PlaneGeometry(CARD_W, CARD_H);
const QUAD_GEO = new THREE.PlaneGeometry(1, 1);

function tex(path) {
  let t = texCache.get(path);
  if (!t) {
    t = loader.load(path);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(path, t);
  }
  return t;
}
export function preload_textures(paths) { for (const p of paths) tex(p); }

/** Material de cara de carta, compartido por ruta: no se crea uno por copia. */
function card_material(path) {
  let m = matCache.get(path);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      map: tex(path), transparent: true, alphaTest: 0.5, side: THREE.FrontSide, toneMapped: false,
    });
    matCache.set(path, m);
  }
  return m;
}

/** Degradado radial generado por script: sombra de contacto y resplandores. */
function radial_texture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grd.addColorStop(at, color);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Canto de la pila: franjas finas para que se lean las cartas una a una. */
function edge_texture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  for (let y = 0; y < 64; y++) {
    const v = y % 4 === 0 ? 176 : (y % 4 === 2 ? 236 : 214);
    g.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
    g.fillRect(0, y, 4, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let SHADOW_TEX = null, GLOW_TEX = null, EDGE_TEX = null;
function shadow_tex() {
  if (!SHADOW_TEX) SHADOW_TEX = radial_texture([[0, 'rgba(0,0,0,0.62)'], [0.5, 'rgba(0,0,0,0.30)'], [1, 'rgba(0,0,0,0)']]);
  return SHADOW_TEX;
}
function glow_tex() {
  if (!GLOW_TEX) GLOW_TEX = radial_texture([[0, 'rgba(255,255,255,0.95)'], [0.45, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
  return GLOW_TEX;
}

/** Carta 3D: dos quads opuestos separados 0.002, sin sombreado, con alpha scissor. */
export function make_card3d(front_path, back_path = CardData.back_texture_path()) {
  const g = new THREE.Group();
  const front = new THREE.Mesh(CARD_GEO, card_material(front_path));
  front.position.z = 0.001;
  const back = new THREE.Mesh(CARD_GEO, card_material(back_path));
  back.position.z = -0.001;
  back.rotation.y = Math.PI;
  g.add(front, back);
  return g;
}

/** Mancha oscura bajo un objeto: sustituye a las sombras reales, apagadas en web y movil. */
function make_shadow(w, h, opacity = 1) {
  const m = new THREE.Mesh(QUAD_GEO, new THREE.MeshBasicMaterial({
    map: shadow_tex(), transparent: true, depthWrite: false, toneMapped: false, opacity,
  }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, h, 1);
  m.renderOrder = -1;
  return m;
}

// --------------------------------------------------------------------- escena
export class Table3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setClearColor(0x121a2e, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x121a2e);
    this.scene.fog = new THREE.Fog(0x121a2e, 13, 24);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    this.camera_home = new THREE.Vector3(0, 8.0, 6.5);
    this.camera.position.copy(this.camera_home);
    this.camera.lookAt(0, 0.2, 0.4);

    this.scene.add(new THREE.AmbientLight(0xaecbff, 0.72));
    const key = new THREE.DirectionalLight(0xfff0d0, 1.05);   // luz calida principal
    key.position.set(2.5, 7.5, 3.0);
    key.castShadow = false;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x6f96ff, 0.42);   // contraluz frio: da volumen al canto
    rim.position.set(-4.0, 2.4, -4.5);
    rim.castShadow = false;
    this.scene.add(rim);

    this.table_top_y = 0.151;
    this._build_table();
    this._build_ring();
    this._build_color_glow();
    this._build_deck();

    this.discard_group = new THREE.Group();
    this.scene.add(this.discard_group);
    this.discard_shadow = make_shadow(1.9, 2.3, 0.85);
    this.discard_shadow.position.set(DISCARD_POS.x, this.table_top_y + 0.004, DISCARD_POS.z + 0.06);
    this.scene.add(this.discard_shadow);
    this.discard_entries = [];
    this.discard_squash = 0;

    this.opponents = new Map();
    this.flying = new THREE.Group();
    this.scene.add(this.flying);

    this.anims = [];
    this.particles = [];
    this.shake_t = 0;
    this.shake_mag = 0;
    this.shake_total = 1;
    this.ring_spin = 0;
    this.ring_pulse = 1;
    this.ring_mirror = 1;         // 1 horario, -1 antihorario, con transicion suave
    this.ring_mirror_target = 1;
    this.ring_color = new THREE.Color(0xffffff);
    this.ring_target = new THREE.Color(0xffffff);
    this.deck_ready = false;
    this.deck_hover = false;
    this.deck_hover_v = 0;
    // Parallax: la camara sigue de lejos al puntero. Da sensacion de volumen
    // sin mover la mesa ni tocar el HUD, que es DOM y se queda donde esta.
    this.look_at = new THREE.Vector3(0, 0.2, 0.4);
    this.pointer = { x: 0, y: 0 };            // objetivo, -1..1
    this.parallax = { x: 0, y: 0 };           // posicion actual, suavizada
    this.parallax_on = true;
    this._shock = null;
    this.clock = 0;
    this.seat_layout = SEAT_LAYOUTS[2];
    this.resize();
  }

  // ------------------------------------------------------------- construccion
  _build_table() {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(TABLE_R, TABLE_R * 0.97, 0.3, 72),
      new THREE.MeshStandardMaterial({ color: 0x1d2742, roughness: 0.25, metalness: 0.06 }),
    );
    this.scene.add(body);

    // Las UV de las tapas del cilindro no sirven: la textura va en un plano aparte.
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(8.4, 8.4),
      new THREE.MeshStandardMaterial({
        map: tex('assets/environment/table_surface_albedo.svg'),
        transparent: true, roughness: 0.25, metalness: 0.0, toneMapped: false,
      }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = this.table_top_y;
    this.scene.add(surface);

    // Halo tenue alrededor de la mesa: separa el mueble del fondo.
    const halo = new THREE.Mesh(QUAD_GEO, new THREE.MeshBasicMaterial({
      map: glow_tex(), transparent: true, depthWrite: false, toneMapped: false,
      opacity: 0.16, color: new THREE.Color(0x4e7bd6), blending: THREE.AdditiveBlending,
    }));
    halo.rotation.x = -Math.PI / 2;
    halo.scale.set(13, 13, 1);
    halo.position.y = -0.16;
    halo.renderOrder = -3;
    this.scene.add(halo);
  }

  _build_ring() {
    const t = tex('assets/environment/turn_ring_arrows.svg');
    t.wrapS = THREE.RepeatWrapping;
    this.ring_tex = t;
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 6.0),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.6 }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.17;
    this.scene.add(this.ring);
  }

  /** Resplandor del color activo bajo el descarte. */
  _build_color_glow() {
    this.color_glow = new THREE.Mesh(QUAD_GEO, new THREE.MeshBasicMaterial({
      map: glow_tex(), transparent: true, depthWrite: false, toneMapped: false,
      opacity: 0.42, blending: THREE.AdditiveBlending,
    }));
    this.color_glow.rotation.x = -Math.PI / 2;
    this.color_glow.scale.set(3.9, 3.9, 1);
    this.color_glow.position.set(DISCARD_POS.x, this.table_top_y + 0.003, DISCARD_POS.z);
    this.color_glow.renderOrder = -2;
    this.scene.add(this.color_glow);
  }

  /** El mazo es un canto con franjas mas tres cartas sueltas arriba. */
  _build_deck() {
    this.deck_group = new THREE.Group();
    this.deck_group.position.copy(DECK_POS);
    this.scene.add(this.deck_group);

    EDGE_TEX = EDGE_TEX || edge_texture();
    const side = new THREE.MeshStandardMaterial({ map: EDGE_TEX.clone(), color: 0xffffff, roughness: 0.45, metalness: 0.0 });
    side.map.wrapS = side.map.wrapT = THREE.RepeatWrapping;
    this.deck_side_map = side.map;
    const blank = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.45 });
    this.deck_body = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 1, CARD_H), [side, side, blank, blank, side, side]);
    this.deck_group.add(this.deck_body);

    // Las tres de arriba son cartas de verdad, con un desvio minimo cada una.
    this.deck_top = [];
    for (let i = 0; i < 3; i++) {
      const c = make_card3d(CardData.back_texture_path());
      c.rotation.copy(FLAT);
      c.rotation.z = (i - 1) * 0.022;
      c.position.set((i - 1) * 0.009, 0, (i - 1) * 0.007);
      this.deck_group.add(c);
      this.deck_top.push(c);
    }

    this.deck_shadow = make_shadow(1.75, 2.15, 0.9);
    this.deck_shadow.position.set(DECK_POS.x, this.table_top_y + 0.004, DECK_POS.z + 0.06);
    this.scene.add(this.deck_shadow);

    this.deck_glow = new THREE.Mesh(QUAD_GEO, new THREE.MeshBasicMaterial({
      map: glow_tex(), transparent: true, depthWrite: false, toneMapped: false,
      opacity: 0, color: new THREE.Color(0xf7c616), blending: THREE.AdditiveBlending,
    }));
    this.deck_glow.rotation.x = -Math.PI / 2;
    this.deck_glow.scale.set(2.6, 2.9, 1);
    this.deck_glow.position.set(DECK_POS.x, this.table_top_y + 0.006, DECK_POS.z);
    this.deck_glow.renderOrder = -2;
    this.scene.add(this.deck_glow);

    this.deck_count = 0;
    this.deck_bob = 0;
    this.sync_deck(0);
  }

  // ------------------------------------------------------------- sincronizacion
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Camara fija (0, 8.0, 6.5) con FOV 42. Solo se aleja si la mesa quedaria
    // cortada: pantallas estrechas (4:3) o muy bajas (20:9 de movil).
    const hand_h = Math.min(190, Math.max(96, h * 0.30));
    const free = h - hand_h - 78;
    let mul = 1;
    // Encaje horizontal: en vertical el FOV horizontal es estrecho y la mesa
    // se salia por los lados. D0 es la distancia base camara-centro.
    const D0 = Math.hypot(8.0, 6.5);
    const half_v = Math.tan((this.camera.fov * Math.PI / 180) / 2);
    // Basta con que entren los asientos (|x| = 3.0) y su carta: el borde de la
    // mesa puede recortarse un poco antes que dejar la mesa diminuta.
    const fit_w = 3.6 / (half_v * this.camera.aspect * D0);
    if (fit_w > 1) mul = fit_w;
    if (this.camera.aspect < 1.5) mul = Math.max(mul, 1 + (1.5 - this.camera.aspect) * 0.75);
    const band = free / (h * 0.60);
    if (band < 1) mul = Math.max(mul, 1 / Math.max(0.6, band));
    mul = Math.min(mul, 2.8);
    this.camera_home.set(0, 8.0 * mul, 6.5 * mul);
    this.camera.position.copy(this.camera_home);
    this.camera.lookAt(0, 0.2, 0.4);
    // La niebla se mide desde la camara: con distancias fijas, al alejarse en
    // pantallas verticales se tragaba la mesa entera.
    const dist = this.camera_home.distanceTo(new THREE.Vector3(0, 0.2, 0.4));
    this.scene.fog.near = dist * 1.26;
    this.scene.fog.far = dist * 2.33;
    // Centra la mesa en la banda libre entre el banner y la mano.
    const want_center = 78 + free / 2;
    const shift = Math.round(h / 2 - want_center);
    this.camera.clearViewOffset();
    if (Math.abs(shift) > 4) this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  /**
   * `me` es el indice del jugador local, que siempre se sienta abajo; los demas
   * se reparten en el sentido del turno. En local `me` es 0; en linea, el
   * asiento que le toco en la sala.
   */
  set_seats(player_count, me = 0) {
    this.seat_layout = SEAT_LAYOUTS[player_count] || SEAT_LAYOUTS[4];
    this.me = me;
    for (const [, o] of this.opponents) { this.scene.remove(o.group); this.scene.remove(o.shadow); }
    this.opponents.clear();
    for (let i = 0; i < player_count; i++) {
      if (i === me) continue;
      const seat = this.seat_layout[(i - me + player_count) % player_count];
      const group = new THREE.Group();
      const a = SEAT_ANCHOR[seat];
      group.position.copy(a.pos);
      group.rotation.y = a.rot;
      this.scene.add(group);
      const shadow = make_shadow(2.9, 1.5, 0.7);
      shadow.position.set(a.pos.x, this.table_top_y + 0.004, a.pos.z);
      shadow.rotation.z = a.rot;
      shadow.visible = false;
      this.scene.add(shadow);
      this.opponents.set(i, { group, seat, cards: [], shadow });
    }
  }

  /** Grosor proporcional a las cartas restantes. */
  sync_deck(count) {
    this.deck_count = count;
    const loose = Math.min(count, this.deck_top.length);
    const body = Math.max(0, count - loose);
    const thickness = Math.max(0.012, body * CARD_T * 1.5);
    this.deck_body.scale.y = thickness;
    this.deck_body.position.y = thickness / 2;
    this.deck_body.visible = body > 0;
    this.deck_side_map.repeat.set(1, Math.max(1, Math.round(thickness / (CARD_T * 4))));
    this.deck_group.position.y = this.table_top_y;
    this.deck_group.visible = count > 0;
    this.deck_shadow.visible = count > 0;
    this.deck_top.forEach((c, i) => {
      c.visible = i < loose;
      c.position.y = thickness + (i + 1) * CARD_T;
    });
    this.deck_top_y = this.table_top_y + thickness + loose * CARD_T;
  }

  /** Marca el mazo como pulsable: late y se mueve un poco. */
  set_deck_ready(v) { this.deck_ready = !!v; }

  deck_top_position() { return new THREE.Vector3(DECK_POS.x, this.deck_top_y + 0.012, DECK_POS.z); }

  discard_top_position() {
    const n = Math.min(this.discard_entries.length, MAX_DISCARD_SHOWN);
    return new THREE.Vector3(DISCARD_POS.x, this.table_top_y + 0.02 + n * CARD_T * 1.3, DISCARD_POS.z);
  }

  /** Reconstruye solo lo que cambia: reutiliza las cartas que siguen en la pila. */
  sync_discard(cards) {
    const shown = cards.slice(-MAX_DISCARD_SHOWN);
    const prev = new Map(this.discard_entries.map((e) => [e.id, e.mesh]));
    const next = [];
    for (const c of shown) {
      let mesh = prev.get(c.id);
      if (mesh) prev.delete(c.id);
      else {
        mesh = make_card3d(CardData.from_dict(c).get_texture_path());
        this.discard_group.add(mesh);
      }
      next.push({ id: c.id, mesh });
    }
    for (const [, mesh] of prev) this.discard_group.remove(mesh);
    this.discard_entries = next;
    next.forEach((e, i) => this._place_discard(e, i));
    this.discard_shadow.visible = next.length > 0;
  }

  _place_discard(entry, i) {
    const seed = hash_str(entry.id);
    const r1 = ((seed % 1000) / 1000 - 0.5);
    const r2 = (((seed >> 10) % 1000) / 1000 - 0.5);
    const r3 = (((seed >> 20) % 1000) / 1000 - 0.5);
    entry.mesh.rotation.copy(FLAT);
    entry.mesh.rotation.z = r1 * (Math.PI / 6);            // -15..+15 grados
    entry.mesh.position.set(
      DISCARD_POS.x + r2 * 0.075,
      this.table_top_y + 0.02 + i * CARD_T * 1.3,
      DISCARD_POS.z + r3 * 0.075,
    );
  }

  sync_opponent(index, count) {
    const o = this.opponents.get(index);
    if (!o) return;
    const want = Math.min(count, MAX_OPP_CARDS);
    while (o.cards.length > want) o.group.remove(o.cards.pop());
    while (o.cards.length < want) {
      const c = make_card3d(CardData.back_texture_path());
      o.group.add(c);
      o.cards.push(c);
    }
    const n = o.cards.length;
    o.shadow.visible = n > 0;
    if (n > 0) o.shadow.scale.set(Math.min(2.4, 0.7 + n * 0.17), 1.05, 1);
    o.cards.forEach((c, i) => {
      const spread = Math.min(0.30, 2.1 / Math.max(n, 1));
      const x = (i - (n - 1) / 2) * spread;
      const curve = n > 1 ? Math.pow((i - (n - 1) / 2) / ((n - 1) / 2), 2) : 0;
      c.position.set(x, 0.02 + i * CARD_T, curve * 0.08);
      c.rotation.set(-Math.PI / 2 + 0.16, 0, -x * 0.16);
      c.scale.setScalar(OPP_CARD_SCALE);
    });
  }

  seat_world_position(index, y = 0.26) {
    const o = this.opponents.get(index);
    const p = o ? SEAT_ANCHOR[o.seat].pos.clone() : SEAT_ANCHOR.bottom.pos.clone();  // sin asiento = soy yo, abajo
    p.y = y;
    return p;
  }

  seat_screen_position(index) {
    const o = this.opponents.get(index);
    const p = (o ? AVATAR_ANCHOR[o.seat] : AVATAR_ANCHOR.bottom).clone();
    const s = this.to_screen(p);
    const r = this.canvas.getBoundingClientRect();
    s.x = Math.max(66, Math.min(r.width - 66, s.x));
    const hand_h = Math.min(190, Math.max(96, r.height * 0.30));
    s.y = Math.max(96, Math.min(r.height - hand_h - 58, s.y));
    return s;
  }

  set_ring(color_index, direction) {
    this.ring_target.set(COLOR_HEX[color_index] || '#FFFFFF');
    this.ring_mirror_target = direction < 0 ? -1 : 1;
    const c = this.color_glow.material.color;
    c.lerp(new THREE.Color(COLOR_HEX[color_index] || '#FFFFFF'), 1);
  }

  /** Latido del aro al cambiar de turno. */
  pulse_ring() { this.ring_pulse = 0; }

  // ------------------------------------------------------------- proyeccion
  to_screen(v3) {
    const v = v3.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height };
  }

  /** Punto 3D cerca de la camara que coincide en pantalla con (sx, sy). */
  screen_to_world(sx, sy, distance = 3.2) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector3((sx / r.width) * 2 - 1, -(sy / r.height) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const dirv = ndc.sub(this.camera.position).normalize();
    return this.camera.position.clone().add(dirv.multiplyScalar(distance));
  }

  /**
   * Igual que screen_to_world, pero elige la distancia para que la carta se vea
   * de `px_height` pixeles de alto: asi la carta 3D y la carta 2D de la mano
   * tienen el mismo tamano y el relevo no da un salto.
   */
  screen_to_world_sized(sx, sy, px_height) {
    const r = this.canvas.getBoundingClientRect();
    const h = Math.max(1, r.height);
    const px = Math.max(24, Math.min(px_height || 0, h * 0.5));
    const half = Math.tan((this.camera.fov * Math.PI / 180) / 2);
    const distance = (CARD_H * h) / (2 * half * px);
    return this.screen_to_world(sx, sy, Math.max(2.2, Math.min(distance, 14)));
  }

  /** Toque en el mazo: rayo contra el plano de la cara superior, sin fisica. */
  deck_hit(sx, sy) {
    if (!this.deck_group.visible) return false;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector3((sx / r.width) * 2 - 1, -(sy / r.height) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const origin = this.camera.position;
    const dirv = ndc.sub(origin).normalize();
    if (Math.abs(dirv.y) < 1e-6) return false;
    const t = (this.deck_top_y - origin.y) / dirv.y;
    if (t <= 0) return false;
    const hit = origin.clone().add(dirv.multiplyScalar(t));
    const pad = 0.16;
    return Math.abs(hit.x - DECK_POS.x) <= CARD_W / 2 + pad
        && Math.abs(hit.z - DECK_POS.z) <= CARD_H / 2 + pad;
  }

  // ------------------------------------------------------------- animaciones
  _fly({ mesh, from, to, dur, arc, spin, q_from, q_to, shadow = true, fade = false, pop = 0 }) {
    return new Promise((resolve) => {
      mesh.position.copy(from);
      mesh.quaternion.copy(q_from);
      this.flying.add(mesh);
      let shade = null;
      if (shadow) {
        shade = make_shadow(1.5, 1.9, 0.5);
        shade.position.y = this.table_top_y + 0.009;
        this.scene.add(shade);
      }
      this.anims.push({
        t: 0, dur, mesh, from, to, arc, spin, q_from, q_to, shade, fade, pop,
        done: () => {
          this.flying.remove(mesh);
          if (shade) { this.scene.remove(shade); shade.material.dispose(); }
          resolve();
        },
      });
    });
  }

  /**
   * Jugar: la carta nace donde estaba (mano 2D del jugador local, o asiento del
   * rival) y vuela al descarte en arco con giro.
   */
  animate_play(card_dict, from_screen, duration = 0.38, from_world = null) {
    const card = CardData.from_dict(card_dict);
    const mesh = make_card3d(card.get_texture_path());
    const from = from_world
      ? from_world.clone()
      : this.screen_to_world_sized(from_screen.x, from_screen.y, from_screen.h);
    const to = this.discard_top_position();
    const seed = hash_str(card.id);
    const end_z = ((seed % 1000) / 1000 - 0.5) * (Math.PI / 6);
    const q_from = from_world
      ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.3, 0, 0))
      : new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.0, 0, 0));
    const q_to = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, end_z));
    return this._fly({
      mesh, from, to, dur: duration, arc: from_world ? 1.15 : 1.7,
      spin: Math.PI * 1.25, q_from, q_to, pop: 0.1,
    }).then(() => this.impact_discard());
  }

  /** Robar: vuela del mazo al hueco de la mano (o al asiento del rival). */
  animate_draw(to_screen, duration = 0.32, face_path = null, world_target = null) {
    const mesh = make_card3d(face_path || CardData.back_texture_path());
    const from = this.deck_top_position();
    const to = world_target
      ? world_target.clone()
      : this.screen_to_world_sized(to_screen.x, to_screen.y, to_screen.h);
    const q_from = new THREE.Quaternion().setFromEuler(FLAT);
    const q_to = new THREE.Quaternion().setFromEuler(
      world_target ? new THREE.Euler(-Math.PI / 2 + 0.3, 0, 0) : new THREE.Euler(-1.0, 0, 0),
    );
    return this._fly({
      mesh, from, to, dur: duration, arc: world_target ? 0.55 : 0.85,
      spin: Math.PI * 0.55, q_from, q_to, fade: true,
    });
  }

  /** Reparto inicial: las cartas salen del mazo hacia cada asiento, en rondas. */
  async animate_deal(targets, per_player = 7, gap = 0.085) {
    const n = targets.length;
    let remaining = this.deck_count;
    const flights = [];
    // Una espera por vuelta, no por carta: con 4 jugadores son 7 esperas en vez
    // de 28 y el reparto baja de cinco segundos a algo menos de dos.
    for (let round = 0; round < per_player; round++) {
      for (let p = 0; p < n; p++) {
        remaining = Math.max(0, remaining - 1);
        this.sync_deck(remaining);
        flights.push(this._deal_one(targets[p], p * 0.035));
      }
      if (round < per_player - 1) await wait(gap);
    }
    await Promise.all(flights);
  }

  async _deal_one(t, delay) {
    if (delay > 0) await wait(delay);
    return this.animate_draw(t.screen || null, 0.28, null, t.world || null);
  }

  /** La pila acusa el golpe de la carta que acaba de caer. */
  impact_discard() { this.discard_squash = 1; }

  shake(mag = 0.16, time = 0.25) { this.shake_mag = mag; this.shake_t = time; this.shake_total = time; }

  burst(color_index, world_pos, count = 44) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = world_pos.x; pos[i * 3 + 1] = world_pos.y; pos[i * 3 + 2] = world_pos.z;
      const a = Math.random() * Math.PI * 2;
      const s = 1.2 + Math.random() * 2.4;
      vel.push(new THREE.Vector3(Math.cos(a) * s, 1.8 + Math.random() * 2.6, Math.sin(a) * s));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: new THREE.Color(COLOR_HEX[color_index] || '#F7C616'),
      size: 0.11, transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.scene.add(pts);
    this.particles.push({ pts, vel, t: 0, dur: 1.0 });
  }

  /** Chispas del color activo sobre el descarte. */
  color_burst(color_index, count = 40) {
    this.burst(color_index, new THREE.Vector3(DISCARD_POS.x, 0.4, DISCARD_POS.z), count);
  }

  /**
   * Onda que sale del descarte cuando cae algo gordo. Es un anillo plano que
   * crece y se apaga: cuesta un draw call y se nota mas que mas particulas,
   * porque marca el sitio del golpe en vez de llenar el aire de puntos.
   */
  shockwave(color_index = 4, from = null) {
    if (!this._shock) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.92, 48),
        new THREE.MeshBasicMaterial({
          color: 0xffffff, side: THREE.DoubleSide, transparent: true,
          opacity: 0, depthWrite: false, toneMapped: false, fog: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 6;
      mesh.visible = false;
      this.scene.add(mesh);
      this._shock = { mesh, t: 0, dur: 0 };
    }
    const s = this._shock;
    const p = from || DISCARD_POS;
    s.mesh.position.set(p.x, this.table_top_y + 0.012, p.z);
    s.mesh.material.color.set(COLOR_HEX[color_index] || '#F7C616');
    s.mesh.scale.setScalar(0.45);
    s.mesh.material.opacity = 0.85;
    s.mesh.visible = true;
    s.t = 0;
    s.dur = 0.52;
  }

  _tick_shock(dt) {
    const s = this._shock;
    if (!s || !s.mesh.visible) return;
    s.t += dt;
    const k = Math.min(1, s.t / s.dur);
    const e = 1 - Math.pow(1 - k, 3);                 // sale rapido y frena
    s.mesh.scale.setScalar(0.45 + e * 3.1);
    s.mesh.material.opacity = 0.85 * (1 - k);
    if (k >= 1) s.mesh.visible = false;
  }

  /**
   * Marca el descarte como destino mientras se arrastra una carta: un halo que
   * late bajo la pila. Sin esto, arrastrar es adivinar donde hay que soltar.
   */
  set_drop_target(on) {
    if (!this._drop) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.98, 1.2, 56),
        new THREE.MeshBasicMaterial({
          color: 0xF7E3B0, side: THREE.DoubleSide, transparent: true,
          opacity: 0, depthWrite: false, toneMapped: false, fog: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(DISCARD_POS.x, this.table_top_y + 0.008, DISCARD_POS.z);
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this._drop = mesh;
    }
    this._drop_on = !!on;
  }

  _tick_drop(dt) {
    const m = this._drop;
    if (!m) return;
    const want = this._drop_on ? 0.78 + Math.sin(this.clock * 6) * 0.2 : 0;
    m.material.opacity += (want - m.material.opacity) * Math.min(1, dt * 12);
    const sc = this._drop_on ? 1 + Math.sin(this.clock * 6) * 0.05 : 0.9;
    m.scale.setScalar(m.scale.x + (sc - m.scale.x) * Math.min(1, dt * 12));
  }

  get busy() { return this.anims.length > 0; }

  // ------------------------------------------------------------- bucle
  render(dt) {
    this.clock += dt;
    this._tick_flights(dt);
    this._tick_particles(dt);
    this._tick_shock(dt);
    this._tick_drop(dt);
    this._tick_ring(dt);
    this._tick_deck(dt);
    this._tick_discard(dt);
    this._tick_camera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _tick_flights(dt) {
    const q = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt;
      const k = Math.min(a.t / a.dur, 1);
      const e = 1 - Math.pow(1 - k, 3);                     // sale rapido, frena al llegar
      a.mesh.position.lerpVectors(a.from, a.to, e);
      const lift = Math.sin(e * Math.PI) * a.arc;
      a.mesh.position.y += lift;

      // Orientacion por cuaterniones: no depende de los fotogramas por segundo.
      const kr = Math.min(1, k * 1.18);
      q.slerpQuaternions(a.q_from, a.q_to, 1 - Math.pow(1 - kr, 2));
      spin.setFromAxisAngle(AXIS_Z, Math.sin(e * Math.PI) * a.spin);
      a.mesh.quaternion.copy(q).multiply(spin);

      // Pequeno rebote al aterrizar.
      const s = a.pop ? 1 + a.pop * Math.sin(Math.max(0, k - 0.8) / 0.2 * Math.PI) : 1;
      a.mesh.scale.setScalar(s);

      if (a.shade) {
        a.shade.position.x = a.mesh.position.x;
        a.shade.position.z = a.mesh.position.z;
        const f = 1 / (1 + lift * 0.85);
        a.shade.scale.set(1.5 * f, 1.9 * f, 1);
        a.shade.material.opacity = 0.5 * f;
      }
      // Al final del robo la carta se encoge: el relevo por la carta 2D no da un salto.
      if (a.fade && k > 0.78) {
        const o = 1 - (k - 0.78) / 0.22;
        a.mesh.scale.setScalar(s * (0.78 + 0.22 * o));
      }
      if (k >= 1) { a.done(); this.anims.splice(i, 1); }
    }
  }

  _tick_particles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt;
      const arr = p.pts.geometry.attributes.position.array;
      for (let j = 0; j < p.vel.length; j++) {
        p.vel[j].y -= 7.5 * dt;
        arr[j * 3] += p.vel[j].x * dt;
        arr[j * 3 + 1] += p.vel[j].y * dt;
        arr[j * 3 + 2] += p.vel[j].z * dt;
      }
      p.pts.geometry.attributes.position.needsUpdate = true;
      p.pts.material.opacity = Math.max(0, 1 - p.t / p.dur);
      if (p.t >= p.dur) {
        this.scene.remove(p.pts);
        p.pts.geometry.dispose();
        p.pts.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  _tick_ring(dt) {
    this.ring_spin += dt * 0.22 * this.ring_mirror;
    this.ring.rotation.z = this.ring_spin;
    this.ring_color.lerp(this.ring_target, Math.min(1, dt * 4));
    this.ring.material.color.copy(this.ring_color);

    // El reflejo del aro al invertir el sentido se hace con una transicion.
    this.ring_mirror += (this.ring_mirror_target - this.ring_mirror) * Math.min(1, dt * 5);
    this.ring_tex.repeat.x = this.ring_mirror >= 0 ? 1 : -1;
    this.ring_tex.offset.x = this.ring_mirror >= 0 ? 0 : 1;

    if (this.ring_pulse < 1) {
      this.ring_pulse = Math.min(1, this.ring_pulse + dt * 2.6);
      const p = Math.sin(this.ring_pulse * Math.PI);
      this.ring.scale.setScalar(1 + p * 0.05);
      this.ring.material.opacity = 0.6 + p * 0.28;
    }
    this.color_glow.material.color.lerp(this.ring_target, Math.min(1, dt * 4));
    this.color_glow.material.opacity = 0.5 + Math.sin(this.clock * 1.4) * 0.07;
  }

  /** El raton esta encima del mazo: se levanta un poco y se enciende mas. */
  set_deck_hover(on) { this.deck_hover = !!on && this.deck_ready; }

  _tick_deck(dt) {
    const want = this.deck_ready ? 1 : 0;
    this.deck_bob += (want - this.deck_bob) * Math.min(1, dt * 6);
    const bob = this.deck_bob * (0.5 + 0.5 * Math.sin(this.clock * 3.0));
    // El realce del raton se suma al vaiven: asi el mazo contesta al cursor
    // sin dejar de respirar cuando toca robar.
    const h = this.deck_hover ? 1 : 0;
    this.deck_hover_v += (h - this.deck_hover_v) * Math.min(1, dt * 10);
    this.deck_group.position.y = this.table_top_y + bob * 0.035 + this.deck_hover_v * 0.075;
    this.deck_group.scale.setScalar(1 + this.deck_hover_v * 0.05);
    this.deck_glow.material.opacity =
      this.deck_bob * (0.26 + 0.18 * Math.sin(this.clock * 3.0)) + this.deck_hover_v * 0.3;
  }

  _tick_discard(dt) {
    if (this.discard_squash > 0) {
      this.discard_squash = Math.max(0, this.discard_squash - dt * 5.5);
      const p = Math.sin(this.discard_squash * Math.PI);
      this.discard_group.scale.set(1 + p * 0.035, 1, 1 + p * 0.035);
    } else if (this.discard_group.scale.x !== 1) this.discard_group.scale.set(1, 1, 1);
  }

  /**
   * Hacia donde mira la camara, en coordenadas de puntero (-1..1). Lo llama
   * main.js al mover el raton; en tactil no se usa, porque alli el dedo esta
   * casi siempre sobre una carta y la mesa bailaria sin motivo.
   */
  set_pointer(x, y) {
    this.pointer.x = Math.max(-1, Math.min(1, x));
    this.pointer.y = Math.max(-1, Math.min(1, y));
  }

  /** Para quien prefiere menos movimiento, o para medir sin ruido. */
  set_parallax(on) {
    this.parallax_on = !!on;
    if (!on) this.pointer.x = this.pointer.y = 0;
  }

  _tick_camera(dt) {
    // Dos cosas mueven la camara y se suman: el parallax, que es lento y
    // voluntario, y la sacudida, que es brusca y dura un suspiro. Antes la
    // sacudida escribia la posicion entera y al acabar volvia de golpe a casa,
    // asi que no habia donde encajar nada mas.
    const px = this.parallax_on ? this.pointer.x : 0;
    const py = this.parallax_on ? this.pointer.y : 0;
    const k = 1 - Math.pow(0.0001, dt);          // suavizado independiente de fps
    this.parallax.x += (px - this.parallax.x) * k;
    this.parallax.y += (py - this.parallax.y) * k;

    let x = this.camera_home.x + this.parallax.x * PARALLAX_X;
    let y = this.camera_home.y - this.parallax.y * PARALLAX_Y;
    let z = this.camera_home.z - Math.abs(this.parallax.x) * PARALLAX_Z;

    if (this.shake_t > 0) {
      this.shake_t -= dt;
      const f = Math.max(0, this.shake_t / this.shake_total);
      x += (Math.random() - 0.5) * this.shake_mag * f * 2;
      y += (Math.random() - 0.5) * this.shake_mag * f * 2;
      z += (Math.random() - 0.5) * this.shake_mag * f;
    }

    this.camera.position.set(x, y, z);
    // La mirada acompana un poco al puntero: sin esto el giro se nota plano.
    this.look_at.set(this.parallax.x * LOOK_X, 0.2 - this.parallax.y * LOOK_Y, 0.4);
    this.camera.lookAt(this.look_at);
  }
}

function wait(sec) { return new Promise((r) => setTimeout(r, sec * 1000)); }

function hash_str(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
