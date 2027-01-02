// 離線快取。只存公開的遊戲檔案：不碰資料庫的請求、後台和別的網站，所以帳號、信件和對戰資料不會留在快取裡。
// 網頁每次都先向網路要最新版（離線才用存好的），檔案網址帶有版本號，所以更新後不會卡在舊版。
const V = new URL(location.href).searchParams.get('v') || '0', NAME = 'word-puzzle-' + V, v = f => `${f}?v=${V}`;
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'vendor/supabase-2.120.1.js', ...['config', 'questions', 'community', 'effects', 'conquest', 'flora', 'templates', 'quotes', 'letters', 'guess', 'piko', 'world', 'campus', 'guardians', 'fire', 'cheer', 'music', 'spook', 'prize', 'friends', 'shop', 'case', 'sneak', 'arcade', 'bag', 'wander', 'memory', 'tiles', 'magic', 'pwa', 'push'].map(f => v(f + '.js')), v('letters.css'), v('case.css'), v('cover.css'), v('piko.css'), v('world.css'), v('game.css'), v('cheer.css'), v('guess.css'), v('pages.css'), v('guardians.css'), v('bag.css'), v('wander.css'), v('shop.css'), v('arcade.css'), v('friends.css'), v('prize.css'), v('sneak.css'), v('memory.css'), v('campus.css')];
const HOME = new URL('./', location.href).href;
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(a => Promise.all(a.filter(k => k.startsWith('word-puzzle-') && k !== NAME).map(k => caches.delete(k)))).then(() => clients.claim())));
const keep = (req, r) => { if (r.ok && r.type === 'basic') { const c = r.clone(); return caches.open(NAME).then(x => x.put(req, c)).catch(() => {}) } };
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || !u.href.startsWith(HOME) || q.headers.has('range')) return;
  const f = u.href.slice(HOME.length).split(/[?#]/)[0];
  if (q.mode === 'navigate') {
    if (f && f !== 'index.html') return;
    const net = fetch(HOME, { cache: 'no-cache' }).then(r => { e.waitUntil(Promise.resolve(keep(HOME, r))); return r });
    return e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 5000)).then(() => caches.match(HOME)).then(r => r || net)]).catch(() => caches.match(HOME).then(r => r || Response.error())));
  }
  if (!/^(vendor\/[\w.-]+\.js|(world|ui|piko|guardians)\/[\w-]+\.webp|[\w-]+\.(js|css|jpg|png|webmanifest))$/.test(f) || f === 'sw.js') return;
  e.respondWith(caches.match(q).then(r => r || fetch(q).then(n => { e.waitUntil(Promise.resolve(keep(q, n))); return n })));
});
// 手機通知：顯示後點一下打開遊戲。通知內容不寫進快取
addEventListener('push', e => { let m = {}; try { m = e.data.json() } catch {} const k = String(m.kind || 'news'); e.waitUntil(registration.showNotification(m.title || 'Word Puzzle', { body: m.body || '', icon: 'icon-192.png', badge: 'badge-96.png', lang: 'en', tag: k === 'daily' ? 'daily' : undefined, data: k }).then(() => registration.getNotifications()).then(a => self.navigator.setAppBadge?.(Math.max(1, a.length))).catch(() => {})) });
addEventListener('notificationclick', e => { e.notification.close(); const k = e.notification.data, go = /^(letter|like|comment|help)$/.test(k); e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async a => { const c = a.find(c => c.url.startsWith(HOME) && !/admin|privacy/.test(c.url)); if (c) { await c.focus(); if (go) c.postMessage({ push: k }); return } return clients.openWindow(HOME + (go ? '#n-' + k : '')) })) });
