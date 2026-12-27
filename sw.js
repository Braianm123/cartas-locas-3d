// GENERADO POR tools/build_sw.mjs — no editar a mano.
// 110 entradas, 7.4 MB.
const VERSION = 'e0e0ec03c12d';
const CACHE = 'cartas-locas-' + VERSION;
const FILES = ["./","assets/cards/classic/blue_0.svg","assets/cards/classic/blue_1.svg","assets/cards/classic/blue_2.svg","assets/cards/classic/blue_3.svg","assets/cards/classic/blue_4.svg","assets/cards/classic/blue_5.svg","assets/cards/classic/blue_6.svg","assets/cards/classic/blue_7.svg","assets/cards/classic/blue_8.svg","assets/cards/classic/blue_9.svg","assets/cards/classic/blue_draw_2.svg","assets/cards/classic/blue_reverse.svg","assets/cards/classic/blue_skip.svg","assets/cards/classic/card_back.svg","assets/cards/classic/green_0.svg","assets/cards/classic/green_1.svg","assets/cards/classic/green_2.svg","assets/cards/classic/green_3.svg","assets/cards/classic/green_4.svg","assets/cards/classic/green_5.svg","assets/cards/classic/green_6.svg","assets/cards/classic/green_7.svg","assets/cards/classic/green_8.svg","assets/cards/classic/green_9.svg","assets/cards/classic/green_draw_2.svg","assets/cards/classic/green_reverse.svg","assets/cards/classic/green_skip.svg","assets/cards/classic/red_0.svg","assets/cards/classic/red_1.svg","assets/cards/classic/red_2.svg","assets/cards/classic/red_3.svg","assets/cards/classic/red_4.svg","assets/cards/classic/red_5.svg","assets/cards/classic/red_6.svg","assets/cards/classic/red_7.svg","assets/cards/classic/red_8.svg","assets/cards/classic/red_9.svg","assets/cards/classic/red_draw_2.svg","assets/cards/classic/red_reverse.svg","assets/cards/classic/red_skip.svg","assets/cards/classic/wild_draw_4.svg","assets/cards/classic/wild.svg","assets/cards/classic/yellow_0.svg","assets/cards/classic/yellow_1.svg","assets/cards/classic/yellow_2.svg","assets/cards/classic/yellow_3.svg","assets/cards/classic/yellow_4.svg","assets/cards/classic/yellow_5.svg","assets/cards/classic/yellow_6.svg","assets/cards/classic/yellow_7.svg","assets/cards/classic/yellow_8.svg","assets/cards/classic/yellow_9.svg","assets/cards/classic/yellow_draw_2.svg","assets/cards/classic/yellow_reverse.svg","assets/cards/classic/yellow_skip.svg","assets/cards/no_mercy/blue_discard_all.svg","assets/cards/no_mercy/blue_skip_everyone.svg","assets/cards/no_mercy/green_discard_all.svg","assets/cards/no_mercy/green_skip_everyone.svg","assets/cards/no_mercy/red_discard_all.svg","assets/cards/no_mercy/red_skip_everyone.svg","assets/cards/no_mercy/wild_color_roulette.svg","assets/cards/no_mercy/wild_draw_10.svg","assets/cards/no_mercy/wild_draw_6.svg","assets/cards/no_mercy/wild_reverse_draw_4.svg","assets/cards/no_mercy/yellow_discard_all.svg","assets/cards/no_mercy/yellow_skip_everyone.svg","assets/icons/apple-touch-icon.png","assets/icons/favicon-64.png","assets/icons/icon-192.png","assets/icons/icon-512.png","assets/icons/icon-maskable-512.png","bun.lock","index.html","manifest.webmanifest","public/assets/aistudio/image_1c971d66.png","public/assets/aistudio/image_95261270.png","public/assets/aistudio/IMG-20261227-WA0006_dca6b191.jpg","public/assets/aistudio/IMG-20261227-WA0007_c9a04dee.jpg","public/assets/aistudio/Screenshot_20261227-044835_aab6db2f.jpg","public/assets/aistudio/Screenshot_20261227-045408_b42e27d6.jpg","public/assets/aistudio/Screenshot_20261227-045844_be233e8a.jpg","public/assets/aistudio/Screenshot_20261227-045947_89c06821.jpg","public/assets/aistudio/Screenshot_20261227-050446_05dc1993.png","public/assets/aistudio/Screenshot_20261227-050517_a2917e76.jpg","src/audio_manager.js","src/bot_ai.js","src/card_data.js","src/card_tex.js","src/config.js","src/deck_builder.js","src/game_session.js","src/game_state.js","src/hud.js","src/main.js","src/net_room.js","src/network_manager.js","src/public_view.js","src/pwa.js","src/rng.js","src/rule_settings.js","src/rules_engine.js","src/scenarios.js","src/secret_hand.js","src/server_room.js","src/world3d.js","styles.css","vendor/three.core.min.js","vendor/three.module.js"];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // De una en una: si falla una sola, addAll tira todo el precargado abajo.
    await Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('cartas-locas-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo lo propio: la sala online y cualquier otra llamada salen sin tocar.
  if (url.origin !== self.location.origin) return;

  // Navegacion: red primero para coger la version nueva, cache si no hay red.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return await fetch(req); }
      catch { return (await caches.match('./')) || (await caches.match('index.html')) || Response.error(); }
    })());
    return;
  }

  // El codigo de la aplicacion va por red primero. Es la unica forma de que no
  // se mezclen versiones: la navegacion ya traia el index.html nuevo, pero si
  // sus modulos salian de una cache vieja, el HTML nuevo acababa ejecutando el
  // codigo anterior y reventaba buscando elementos que ya no existen. Pesa poco
  // y la cache sigue detras para cuando no haya red.
  const codigo = /\.(?:js|css)$/.test(url.pathname) && !url.pathname.includes('/vendor/');
  if (codigo) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch (err) {
        return (await caches.match(req, { ignoreSearch: true }))
          || new Response('', { status: 504, statusText: 'sin conexion' });
      }
    })());
    return;
  }

  // Lo demas: cache primero. Son cartas, iconos y three.js, que no cambian
  // dentro de una version y pesan lo que pesan.
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'sin conexion' });
    }
  })());
});
