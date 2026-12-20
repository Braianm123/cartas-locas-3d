// GENERADO POR tools/build_sw.mjs — no editar a mano.
// 104 entradas, 1.8 MB.
const VERSION = '4ccbef36c07b';
const CACHE = 'cartas-locas-' + VERSION;
const FILES = ["./","assets/cards/classic/blue_0.svg","assets/cards/classic/blue_1.svg","assets/cards/classic/blue_2.svg","assets/cards/classic/blue_3.svg","assets/cards/classic/blue_4.svg","assets/cards/classic/blue_5.svg","assets/cards/classic/blue_6.svg","assets/cards/classic/blue_7.svg","assets/cards/classic/blue_8.svg","assets/cards/classic/blue_9.svg","assets/cards/classic/blue_draw_2.svg","assets/cards/classic/blue_reverse.svg","assets/cards/classic/blue_skip.svg","assets/cards/classic/card_back.svg","assets/cards/classic/green_0.svg","assets/cards/classic/green_1.svg","assets/cards/classic/green_2.svg","assets/cards/classic/green_3.svg","assets/cards/classic/green_4.svg","assets/cards/classic/green_5.svg","assets/cards/classic/green_6.svg","assets/cards/classic/green_7.svg","assets/cards/classic/green_8.svg","assets/cards/classic/green_9.svg","assets/cards/classic/green_draw_2.svg","assets/cards/classic/green_reverse.svg","assets/cards/classic/green_skip.svg","assets/cards/classic/red_0.svg","assets/cards/classic/red_1.svg","assets/cards/classic/red_2.svg","assets/cards/classic/red_3.svg","assets/cards/classic/red_4.svg","assets/cards/classic/red_5.svg","assets/cards/classic/red_6.svg","assets/cards/classic/red_7.svg","assets/cards/classic/red_8.svg","assets/cards/classic/red_9.svg","assets/cards/classic/red_draw_2.svg","assets/cards/classic/red_reverse.svg","assets/cards/classic/red_skip.svg","assets/cards/classic/wild_draw_4.svg","assets/cards/classic/wild.svg","assets/cards/classic/yellow_0.svg","assets/cards/classic/yellow_1.svg","assets/cards/classic/yellow_2.svg","assets/cards/classic/yellow_3.svg","assets/cards/classic/yellow_4.svg","assets/cards/classic/yellow_5.svg","assets/cards/classic/yellow_6.svg","assets/cards/classic/yellow_7.svg","assets/cards/classic/yellow_8.svg","assets/cards/classic/yellow_9.svg","assets/cards/classic/yellow_draw_2.svg","assets/cards/classic/yellow_reverse.svg","assets/cards/classic/yellow_skip.svg","assets/cards/no_mercy/blue_discard_all.svg","assets/cards/no_mercy/blue_skip_everyone.svg","assets/cards/no_mercy/green_discard_all.svg","assets/cards/no_mercy/green_skip_everyone.svg","assets/cards/no_mercy/red_discard_all.svg","assets/cards/no_mercy/red_skip_everyone.svg","assets/cards/no_mercy/wild_color_roulette.svg","assets/cards/no_mercy/wild_draw_10.svg","assets/cards/no_mercy/wild_draw_6.svg","assets/cards/no_mercy/wild_reverse_draw_4.svg","assets/cards/no_mercy/yellow_discard_all.svg","assets/cards/no_mercy/yellow_skip_everyone.svg","assets/environment/table_surface_albedo.svg","assets/environment/turn_ring_arrows.svg","assets/icons/apple-touch-icon.png","assets/icons/favicon-64.png","assets/icons/icon-192.png","assets/icons/icon-512.png","assets/icons/icon-maskable-512.png","assets/ui/avatar_frame.svg","assets/ui/card_glow_border.svg","assets/ui/color_wheel_selector.svg","assets/ui/turn_banner.svg","assets/ui/uno_button.svg","index.html","manifest.webmanifest","src/audio_manager.js","src/bot_ai.js","src/card_data.js","src/config.js","src/deck_builder.js","src/game_session.js","src/game_state.js","src/hud.js","src/main.js","src/net_room.js","src/network_manager.js","src/public_view.js","src/pwa.js","src/rng.js","src/rule_settings.js","src/rules_engine.js","src/secret_hand.js","src/server_room.js","src/table3d.js","styles.css","vendor/three.core.min.js","vendor/three.module.js"];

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

  // Lo demas: cache primero. Son cartas y codigo, no cambian dentro de una version.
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
