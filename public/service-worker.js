// Офлайн-кэш оболочки приложения (нужен для запуска установленной PWA без сети,
// в первую очередь на iOS). Кэшируем только статику: HTML, JS/CSS-чанки, шрифты,
// картинки. НЕ трогаем API (/api/), скачивание APK и медиа (audio/video, range-запросы).
//
// Стратегии:
//  - установка: кладём в кэш index.html И все файлы, на которые он ссылается
//    (JS/CSS с хэшем в имени, иконки), а старые хэшированные чанки вычищаем;
//  - навигация — cache-first: кэш отдаётся сразу, свежая версия подтягивается в фоне
//    (network-first давал белый экран на медленной сети и «Safari не удалось
//    открыть страницу» без сети);
//  - остальная статика — cache-first: нет в кэше — идём в сеть и кладём;
//  - нехэшированные файлы из public/ (иконки, манифест) обновляются в фоне.
//
// Регистрируется только в настоящем браузере в production (см. main.js).
// Имя кэша — «<name>-<version>» из package.json: метку подставляет vite.config.mjs
const CACHE_NAME = '__APP_CACHE_NAME__';
// Чужие кэши на этом домене не нужны: каждое приложение живёт на своём поддомене
const CACHE_KEEP_PREFIX = '';

const SHELL_URL = './index.html';
const PRECACHE_URLS = ['./', SHELL_URL, './manifest.webmanifest', './favicon.ico'];

// Хэшированные чанки сборки: только их имеет смысл вычищать при обновлении версии
const HASHED_ASSET = /\/(js|css|assets)\/[^/]*[.-][0-9a-f]{8,}\.(js|css)$/i;

// Все ссылки на файлы сборки из index.html — их имена хэшированы, заранее SW их не знает.
function assetUrlsFromHtml(html) {
    const urls = new Set();
    const re = /(?:src|href)="([^"]+)"/g;
    let match;
    while ((match = re.exec(html))) {
        const raw = match[1];
        if (!raw || raw.startsWith('#') || raw.startsWith('data:') || raw.startsWith('mailto:')) continue;
        if (!/\.(js|css|woff2?|ttf|otf|png|jpe?g|svg|webp|avif|ico|json|webmanifest)$/i.test(raw)) continue;
        try {
            urls.add(new URL(raw, self.location.href).href);
        } catch (e) { /* кривой URL — пропускаем */ }
    }
    return urls;
}

// Убираем из кэша старые чанки прошлых сборок: иначе кэш растёт с каждым релизом.
async function pruneStaleAssets(cache, freshUrls) {
    const keys = await cache.keys();
    await Promise.all(keys.map((request) => {
        if (freshUrls.has(request.url)) return null;
        if (!HASHED_ASSET.test(new URL(request.url).pathname)) return null;
        return cache.delete(request);
    }));
}

async function precacheShell() {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE_URLS.map((url) => cache.add(new Request(url, {cache: 'reload'})).catch(() => {})));

    let html = '';
    try {
        const response = await fetch(new Request(SHELL_URL, {cache: 'reload'}));
        if (response.ok) html = await response.text();
    } catch (e) {
        return; // нет сети при установке — догрузим при первом обращении
    }

    const urls = assetUrlsFromHtml(html);
    await Promise.all([...urls].map((url) => cache.add(new Request(url, {cache: 'reload'})).catch(() => {})));
    await pruneStaleAssets(cache, urls);
}

self.addEventListener('install', (event) => {
    event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME && key.startsWith(CACHE_KEEP_PREFIX))
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

function isCacheableStatic(request) {
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return false; // чужие домены не кэшируем
    if (url.pathname.includes('/api/')) return false;      // динамика с сервера
    if (url.pathname.includes('/app/get')) return false;   // скачивание APK
    if (request.destination === 'audio' || request.destination === 'video') return false;
    if (request.headers.has('range')) return false;        // partial-ответы класть в кэш нельзя
    return true;
}

async function cachedShell(cache) {
    return (await cache.match(SHELL_URL)) || (await cache.match('./'));
}

function offlinePage() {
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + '<title>Нет сети</title><body style="margin:0;display:flex;align-items:center;justify-content:center;'
        + 'height:100vh;background:#1b0b3a;color:#fff;font:16px/1.5 system-ui,sans-serif;text-align:center">'
        + '<div><p>Нет соединения</p><p style="opacity:.7;font-size:14px">Откройте приложение ещё раз, когда появится сеть.</p></div>';
    return new Response(html, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});
}

// Навигация: сначала кэш (мгновенный старт), сеть — в фоне для следующего запуска.
async function handleNavigation(event) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cachedShell(cache);

    const fresh = fetch(event.request, {cache: 'no-cache'})
        .then((response) => {
            if (response && response.ok) cache.put(SHELL_URL, response.clone());
            return response;
        })
        .catch(() => null);

    if (cached) {
        event.waitUntil(fresh);
        return cached;
    }
    const response = await fresh;
    return response || offlinePage();
}

async function cacheFirst(request, event) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) {
        // Нехэшированные файлы (иконки, манифест) обновляем в фоне; чанки с хэшем не трогаем.
        if (!HASHED_ASSET.test(new URL(request.url).pathname)) {
            event.waitUntil(
                fetch(request)
                    .then((response) => { if (response && response.ok) cache.put(request, response.clone()); })
                    .catch(() => {})
            );
        }
        return cached;
    }
    const response = await fetch(request);
    // 206 и ошибки в кэш не кладём — иначе офлайн будет отдавать мусор
    if (response.ok && response.status !== 206) {
        cache.put(request, response.clone());
    }
    return response;
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    if (request.mode === 'navigate') {
        event.respondWith(handleNavigation(event));
        return;
    }

    if (isCacheableStatic(request)) {
        event.respondWith(cacheFirst(request, event));
    }
    // Всё остальное (API, медиа, range-запросы) уходит в сеть напрямую.
});
