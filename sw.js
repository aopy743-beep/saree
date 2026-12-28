// غيّر رقم الإصدار عند كل تحديث للملفات ليحصل الكباتن على النسخة الجديدة
const V = 'captain-v52';
const SHELL = ['./', './index.html', './manifest.json', './captain-192.png', './captain-512.png',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];

const OFFLINE = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>غير متصل</title>
<body style="margin:0;display:grid;place-items:center;height:100vh;font-family:system-ui;background:#111827;color:#fff;text-align:center">
<div><div style="font-size:48px">📡</div><h2>أنت غير متصل بالإنترنت</h2><p>تحقق من الاتصال ثم حاول مرة أخرى</p>
<button onclick="location.reload()" style="font:inherit;padding:12px 24px;border:0;border-radius:12px;background:#FF7A1A;color:#fff">إعادة المحاولة</button></div>`;

self.addEventListener('install', e => {
  // كل ملف يُحفظ وحده، فلو نقص ملف (أيقونة مثلاً) لا يفشل التثبيت كله
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'saree-map-v1' && k !== 'saree-lib-v1').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// الخارطة والمكتبات من ذاكرة الهاتف أولاً، ليعمل التطبيق على الإنترنت الضعيف
const MAP_CACHE = 'saree-map-v1', LIB_CACHE = 'saree-lib-v1';
const MAP_HOSTS = ['maps.geoapify.com', 'tiles.openfreemap.org'];
const LIB_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.gstatic.com', 'fonts.googleapis.com'];
let mapPuts = 0;
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  const isMap = MAP_HOSTS.includes(u.hostname), isLib = LIB_HOSTS.includes(u.hostname);
  if (r.method !== 'GET' || (!isMap && !isLib)) return;
  e.stopImmediatePropagation();
  // بلاطات OpenFreeMap تتغير عناوينها أسبوعياً، فنحفظها برقمها دون تاريخ الإصدار
  const key = u.hostname === 'tiles.openfreemap.org' ? r.url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)/, '/planet/_/$1') : r.url;
  const fixed = isLib ? u.hostname !== 'fonts.googleapis.com' : /\.(png|pbf)$/.test(u.pathname);
  e.respondWith(caches.open(isMap ? MAP_CACHE : LIB_CACHE).then(c => c.match(key).then(hit => {
    const update = () => fetch(r).then(res => {
      if (res.ok || (isLib && res.type === 'opaque')) {
        c.put(key, res.clone()).catch(() => {});
        if (isMap && ++mapPuts % 100 === 0) c.keys().then(k => k.slice(0, Math.max(0, k.length - 2500)).forEach(x => c.delete(x)));
      }
      return res;
    });
    if (!hit) return update();
    if (!fixed || (hit.url && hit.url !== r.url && /\.pbf$/.test(u.pathname))) e.waitUntil(update().catch(() => {}));
    return hit;
  })));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // صفحة الأدمن (captain-admin.html) وأي صفحة أخرى تمر مباشرة دون حفظ
  const isApp = url.origin === location.origin && (url.pathname === new URL('./', self.registration.scope).pathname || url.pathname.endsWith('/index.html'));
  if (req.mode === 'navigate' && !isApp) return;
  if (url.pathname.endsWith('captain-admin.html')) return;

  // فتح التطبيق: الشبكة أولاً، وعند انقطاعها النسخة المحفوظة
  if (req.mode === 'navigate') {
    const saved = () => caches.match('./index.html');
    const net = fetch(req).then(res => {
      if (res.ok && !url.pathname.includes('admin')) { const copy = res.clone(); caches.open(V).then(c => c.put('./index.html', copy)); }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    const slow = new Promise(ok => setTimeout(ok, 2500)).then(saved).then(r => r || net);
    e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r ||
      new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }

  // ملفات التطبيق و Leaflet: من الذاكرة فوراً مع تحديثها في الخلفية
  if (url.origin === location.origin || url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
  // Firebase والخرائط والخطوط تمر مباشرة دون تدخل
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
