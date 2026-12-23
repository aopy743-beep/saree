// غيّر رقم الإصدار عند كل تحديث للملفات ليحصل الكباتن على النسخة الجديدة
const V = 'captain-v34';
const SHELL = ['./', './index.html', './manifest.json', './taxi-fast-icon-192.png', './taxi-fast-icon-512.png',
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
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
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
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(V).then(c => c.put('./index.html', copy)); return res;
    }).catch(() => caches.match('./index.html').then(r => r ||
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

