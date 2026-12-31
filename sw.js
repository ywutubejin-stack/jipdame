const CACHE_NAME = 'jipdame-v7';
const APP_SHELL = ['./', './index.html', './manifest.json'];
const OPTIONAL_ASSETS = ['./icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL)
        .then(() => Promise.all(OPTIONAL_ASSETS.map(url => cache.add(url).catch(() => {})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // API 요청은 캐시 안 함
  if (e.request.url.includes('supabase') ||
      e.request.url.includes('apis.data') ||
      e.request.url.includes('kakao') ||
      e.request.url.includes('dapi.kakao')) {
    return;
  }
  // 같은 출처 정적 파일은 네트워크 우선, 성공 시 캐시 갱신, 실패 시 캐시 사용
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === self.location.origin) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(e.request, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(() => caches.match(e.request)
        .then(hit => hit || (e.request.mode === 'navigate'
          ? caches.match('./index.html')
          : Response.error())))
  );
});
