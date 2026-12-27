// Instalacion y uso sin conexion.
//
// El juego es una pagina, asi que no hace falta tienda: con el manifiesto y un
// service worker, Android, Windows, macOS y Linux lo instalan desde el propio
// navegador y queda con su icono, a pantalla completa y sin barra. El
// empaquetado nativo (Capacitor, Electron) esta en packaging/ y parte de estos
// mismos archivos.
//
// Nada de esto es obligatorio para jugar: si el navegador no lo admite, o la
// pagina se sirve en un contexto donde no se permite registrar un service
// worker (dentro de un artefacto, por ejemplo), el juego funciona igual y
// simplemente no se ofrece instalar.

let deferred = null;          // el evento que Chrome guarda para instalar
let sw_reg = null;
const listeners = new Set();

function notify() { for (const fn of listeners) { try { fn(state()); } catch (e) { /* ignora */ } } }

/** Como esta la instalacion ahora mismo. */
export function state() {
  return {
    installable: !!deferred,
    installed: is_installed(),
    offline_ready: !!(sw_reg && navigator.serviceWorker && navigator.serviceWorker.controller),
  };
}

export function on_change(fn) { listeners.add(fn); fn(state()); return () => listeners.delete(fn); }

/** True si ya se abre como aplicacion y no como pestana. */
export function is_installed() {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(display-mode: standalone)').matches
    || matchMedia('(display-mode: fullscreen)').matches
    || navigator.standalone === true;          // iOS
}

/**
 * Lanza el dialogo de instalacion. Solo funciona dentro del gesto del usuario
 * y una sola vez por evento: el navegador descarta el aviso al usarlo.
 */
export async function install() {
  if (!deferred) return 'no-disponible';
  const e = deferred;
  deferred = null;
  notify();
  try {
    e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted' ? 'instalada' : 'cancelada';
  } catch (err) {
    return 'error';
  }
}

/** Arranca todo. Se llama una vez, al cargar. */
export function start() {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();                        // el boton lo pone el juego
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });

  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  // Solo en la web. Dentro de Electron la pagina se abre con file://, donde no
  // existen los service workers, y en el APK los archivos ya son locales: en
  // ambos casos registrarlo solo deja un error en la consola. La marca la pone
  // tools/build_dist.mjs al copiar la web para un empaquetado nativo.
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  if (document.querySelector('meta[name="cartas-locas-nativa"]')) return;

  // El registro va despues de la carga: durante el arranque compite por la red
  // con las texturas, y la primera partida importa mas que la segunda visita.
  const go = async () => {
    try {
      // Ya registrado de una visita anterior: nada que pedir a la red. Es el
      // caso de abrir el juego sin conexion, que es justo para lo que esta.
      const prev = await navigator.serviceWorker.getRegistration('./');
      if (prev) { sw_reg = prev; notify(); return; }
      if (navigator.onLine === false) return;        // ya se hara con red
      // Si no se publico sw.js (empaquetado nativo), no se intenta siquiera:
      // registrar un script que no existe imprime un error que no dice nada.
      const head = await fetch('sw.js', { method: 'HEAD' });
      if (!head.ok) return;
      sw_reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
      notify();
    } catch (e) { /* contexto que no lo permite: se juega igual */ }
  };
  if (document.readyState === 'complete') setTimeout(go, 1200);
  else window.addEventListener('load', () => setTimeout(go, 1200), { once: true });
}

/**
 * Aplica la orientacion pedida por el jugador ('auto' | 'portrait' | 'landscape').
 * En movil con pantalla completa o app instalada el navegador bloquea el giro
 * de verdad; si el navegador lo impide (iOS, ventana normal o iframe), devuelve
 * 'no-disponible' sin lanzar errores para que la interfaz muestre una nota util.
 */
export async function apply_orientation(mode = 'auto', { fullscreen = false } = {}) {
  if (fullscreen && mode !== 'auto') {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (e) { /* lo rechazo el navegador */ }
  }
  const ori = typeof screen !== 'undefined' ? screen.orientation : null;
  if (!ori) return mode === 'auto' ? 'ok' : 'no-disponible';
  if (mode === 'auto') {
    try { if (typeof ori.unlock === 'function') ori.unlock(); } catch (e) { /* ignora */ }
    return 'ok';
  }
  if (typeof ori.lock !== 'function') return 'no-disponible';
  try {
    await ori.lock(mode);
    return 'ok';
  } catch (e) {
    return 'no-disponible';
  }
}

/**
 * Pide pantalla completa y aplica la orientacion elegida en ajustes. En movil
 * el navegador solo lo concede dentro de un gesto del usuario, y en escritorio
 * la orientacion no existe: los fallos se ignoran a proposito.
 */
export async function go_fullscreen(el = document.documentElement, mode = 'auto') {
  try {
    if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
  } catch (e) { /* lo rechazo el navegador */ }
  if (mode === 'portrait' || mode === 'landscape') await apply_orientation(mode);
}
