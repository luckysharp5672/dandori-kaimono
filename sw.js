// 店で電波が弱くても開けるように。つながるときは新しい版を取りにいく
const CACHE = 'kaimono-v13';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'shopping.js', 'cloud.js', 'cook.js', 'timer.js', 'plan.js', 'icon-192.png', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // 共有に使う Firebase の SDK も控えて、電波がないときも開けるようにする
  const ours = url.origin === location.origin || url.href.startsWith('https://www.gstatic.com/firebasejs/');
  if (e.request.method !== 'GET' || !ours) return;
  // 配信元は10分ぶんの控えを許すので、自分のファイルは毎回、新しい版がないか確かめる
  e.respondWith(fetch(e.request, url.origin === location.origin ? { cache: 'no-cache' } : undefined).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
