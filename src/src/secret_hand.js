// Manos privadas en una sala sin servidor.
//
// La seccion 10.3 exige que cada jugador reciba solo su mano. En el artefacto
// el canal es una emision a todos los presentes: no hay envio dirigido. Para
// cumplirlo de verdad, el anfitrion cifra la mano de cada jugador con una clave
// que solo comparte con el: ECDH P-256 para acordarla y AES-GCM para cerrarla.
// Los demas ven el sobre, no el contenido.
//
// El anfitrion conoce todas las manos por fuerza: es quien aplica las reglas.
// Eso es inevitable sin servidor dedicado, y esta dicho en docs/decisions.md.

const subtle = () => (globalThis.crypto && globalThis.crypto.subtle) || null;

const b64 = {
  from(buf) {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  },
  to(str) {
    const s = atob(str);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  },
};

/** Par de claves efimero para esta sesion. Null si no hay WebCrypto. */
export async function make_keys() {
  const sc = subtle();
  if (!sc) return null;
  try {
    const pair = await sc.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
    const raw = await sc.exportKey('raw', pair.publicKey);
    return { priv: pair.privateKey, pub: b64.from(raw) };
  } catch (e) {
    return null;
  }
}

// La cache va por par (mis claves, clave ajena). Indexarla solo por la clave
// ajena deja que dos pares distintos compartan la clave AES: un tercero podria
// abrir un sobre que no es suyo.
const shared = new WeakMap();             // mis claves -> (clave ajena -> AES)

async function aes_for(keys, their_pub) {
  if (!keys || !their_pub) return null;
  let mine = shared.get(keys);
  if (!mine) { mine = new Map(); shared.set(keys, mine); }
  const cached = mine.get(their_pub);
  if (cached) return cached;
  const sc = subtle();
  if (!sc) return null;
  try {
    const pub = await sc.importKey('raw', b64.to(their_pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const key = await sc.deriveKey(
      { name: 'ECDH', public: pub }, keys.priv,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
    mine.set(their_pub, key);
    return key;
  } catch (e) {
    return null;
  }
}

/** Cierra `value` para quien tenga la privada de `their_pub`. */
export async function seal(keys, their_pub, value) {
  const key = await aes_for(keys, their_pub);
  if (!key) return null;
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const out = await subtle().encrypt({ name: 'AES-GCM', iv }, key, data);
  return { iv: b64.from(iv), box: b64.from(out) };
}

/** Abre un sobre cerrado por quien tenga la privada de `their_pub`. */
export async function unseal(keys, their_pub, sealed) {
  if (!sealed || typeof sealed.iv !== 'string' || typeof sealed.box !== 'string') return null;
  const key = await aes_for(keys, their_pub);
  if (!key) return null;
  try {
    const out = await subtle().decrypt(
      { name: 'AES-GCM', iv: b64.to(sealed.iv) }, key, b64.to(sealed.box),
    );
    return JSON.parse(new TextDecoder().decode(out));
  } catch (e) {
    return null;                          // sobre que no es para mi
  }
}

/** Hay cifrado disponible. Sin el, la sala avisa de que las manos van en claro. */
export function can_seal() { return !!subtle(); }
