// Service worker-«контроллер» офлайн-сборки (как в zmi-music-player).
//
// Зачем: игра всегда запускается из своей сохранённой сборки, а не с сайта. Если на сайт
// выложили сломанную версию, у людей продолжает работать прежняя — новая включается только
// по кнопке «Обновить» на странице «Обновление» (src/components/UpdatesPage.vue).
//
// ВАЖНО: этот файл НЕ должен меняться от сборки к сборке — иначе браузер сам обновит
// service worker и включит его без спроса. Поэтому здесь нет ни списка файлов, ни метки
// сборки: их приносит страница (precache.json и version.json пишет при сборке
// scripts/offline-build.mjs). Меняется файл только при правке самой логики кэша.
//
// Схема:
//  1. Страница просит «подготовить сборку» (PREPARE_BUILD): SW скачивает файлы из
//     precache.json в кэш <APP_ID>-build-<id сборки>.
//  2. Страница просит «включить сборку» (ACTIVATE_BUILD): SW запоминает активную сборку
//     в IndexedDB и удаляет кэши других сборок.
//  3. Навигация и файлы отдаются из кэша активной сборки — мгновенно и без сети.
//  4. Первую сборку кладёт в кэш сама страница при первом запуске (ensureCurrentBuildCached),
//     следующие — только по кнопке пользователя.

// Своё имя у каждого приложения: на одном домене их может быть несколько
// __APP_ID__ — имя из package.json, подставляет vite.config.mjs (swCacheName) в готовый файл
const APP_ID = '__APP_ID__';
const CACHE_PREFIX = APP_ID + '-build-';
// Кэш прежнего service worker'а (до офлайн-сборок): нужен, пока новая сборка не скачана, —
// без сети игра откроется из него; удаляется, когда включится первая сборка
const LEGACY_CACHE_PREFIX = '__APP_ID__-';
const META_DB = APP_ID + '-sw';
const META_STORE = 'kv';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    // Неполную активную сборку (скачалась не вся, браузер вытеснил часть кэша) забываем —
    // страница скачает текущую заново
    event.waitUntil((async () => {
        const active = await activeCache().catch(() => null);
        if (active && !(await buildIsComplete(active.cache))) {
            await kvSet('activeBuild', null);
            await caches.delete(buildCacheName(active.buildId));
        }
        await self.clients.claim();
    })());
});

// ---- IndexedDB: какая сборка активна

function openDb() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(META_DB, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(META_STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function kvGet(key) {
    return openDb().then((db) => new Promise((resolve, reject) => {
        const request = db.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    }));
}

function kvSet(key, value) {
    return openDb().then((db) => new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readwrite');
        tx.objectStore(META_STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    }));
}

function buildCacheName(buildId) {
    return CACHE_PREFIX + buildId;
}

function isLegacyCache(key) {
    return key.startsWith(LEGACY_CACHE_PREFIX) && !key.startsWith(CACHE_PREFIX);
}

async function activeCache() {
    const buildId = await kvGet('activeBuild');
    if (!buildId) {
        return null;
    }
    return {buildId, cache: await caches.open(buildCacheName(buildId))};
}

// ---- Подготовка и включение сборки

// Тот же файл из кэша прошлой сборки, если он не изменился на сервере: условный запрос
// по ETag (ответ 304 — без тела). Обновление не перекачивает картинки, звуки и шрифты.
async function reuseFromOldBuild(file, buildId) {
    const url = new URL(file, self.registration.scope).href;
    for (const key of await caches.keys()) {
        if (!key.startsWith(CACHE_PREFIX) || key === buildCacheName(buildId)) continue;
        const old = await (await caches.open(key)).match(url);
        const etag = old && old.headers.get('ETag');
        if (!etag) continue;
        try {
            const check = await fetch(url, {cache: 'no-store', headers: {'If-None-Match': etag}});
            if (check.status === 304) {
                return old;
            }
            if (check.ok) {
                return check;
            }
        } catch (e) {
            // нет сети — ниже обычная загрузка сообщит об ошибке
        }
        return null;
    }
    return null;
}

async function prepareBuild(buildId, files) {
    const cache = await caches.open(buildCacheName(buildId));
    let saved = 0;
    await Promise.allSettled(files.map(async (file) => {
        if (await cache.match(file)) {
            saved += 1;
            return;
        }
        let response = (await reuseFromOldBuild(file, buildId))
            || await fetch(new Request(file, {cache: 'reload'}));
        if (response && response.ok) {
            // Ответ после перенаправления (сервер отдаёт /index.html через 301 на /) браузер
            // откажется показать как страницу — кладём в кэш его чистую копию
            if (response.redirected) {
                response = new Response(await response.blob(), {status: response.status, statusText: response.statusText, headers: response.headers});
            }
            await cache.put(file, response);
            saved += 1;
        }
    }));
    return saved;
}

// Сборка пригодна, только если в кэше есть index.html и все JS/CSS, на которые он
// ссылается. Иначе кэшированный index.html просит файлы, которых уже нет, — пустой экран.
async function buildIsComplete(cache) {
    const index = await cache.match('./index.html');
    if (!index) {
        return false;
    }
    const html = await index.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
        .map((m) => m[1])
        .filter((url) => !/^(?:[a-z]+:)?\/\//i.test(url));
    for (const asset of assets) {
        if (!(await cache.match(new URL(asset, self.registration.scope).href))) {
            return false;
        }
    }
    return true;
}

async function activateBuild(buildId) {
    if (!(await buildIsComplete(await caches.open(buildCacheName(buildId))))) {
        throw new Error('сборка скачалась не полностью');
    }
    await kvSet('activeBuild', buildId);
    const keep = buildCacheName(buildId);
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => (key.startsWith(CACHE_PREFIX) && key !== keep) || isLegacyCache(key))
        .map((key) => caches.delete(key)));
}

async function clearAll() {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) || isLegacyCache(key))
        .map((key) => caches.delete(key)));
    await kvSet('activeBuild', null);
}

// ---- Сообщения страницы (src/helpers/swUpdate.js)

self.addEventListener('message', (event) => {
    const data = event.data || {};
    const reply = (payload) => {
        if (event.ports && event.ports[0]) {
            event.ports[0].postMessage(payload);
        } else if (event.source) {
            event.source.postMessage(payload);
        }
    };
    const handle = (work) => event.waitUntil((async () => {
        try {
            reply(await work());
        } catch (e) {
            reply({ok: false, error: String((e && e.message) || e)});
        }
    })());

    if (data.type === 'PREPARE_BUILD') {
        handle(async () => {
            const total = (data.files || []).length;
            const saved = await prepareBuild(data.buildId, data.files || []);
            return saved < total
                ? {ok: false, saved, total, error: `скачано ${saved} файлов из ${total}`}
                : {ok: true, saved, total};
        });
    }
    if (data.type === 'ACTIVATE_BUILD') {
        handle(async () => {
            await activateBuild(data.buildId);
            return {ok: true};
        });
    }
    if (data.type === 'GET_STATE') {
        handle(async () => {
            const activeBuild = await kvGet('activeBuild');
            const hasIndex = activeBuild ? await buildIsComplete(await caches.open(buildCacheName(activeBuild))) : false;
            return {ok: true, activeBuild: activeBuild || null, hasIndex};
        });
    }
    if (data.type === 'CLEAR_ALL') {
        handle(async () => {
            await clearAll();
            return {ok: true};
        });
    }
});

// ---- Отдача файлов

function isCacheable(request) {
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return false; // чужие домены не трогаем
    if (url.pathname.includes('/api/')) return false;      // динамика с сервера
    if (url.pathname.includes('/app/get')) return false;   // скачивание APK
    if (url.pathname.endsWith('/version.json')) return false;
    if (url.pathname.endsWith('/precache.json')) return false;
    return true;
}

function offlinePage() {
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + '<title>Нет сети</title><body style="margin:0;display:flex;align-items:center;justify-content:center;'
        + 'height:100vh;background:#1b0b3a;color:#fff;font:16px/1.5 system-ui,sans-serif;text-align:center">'
        + '<div><p>Нет соединения</p><p style="opacity:.7;font-size:14px">Откройте приложение ещё раз, когда появится сеть.</p></div>';
    return new Response(html, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});
}

// Файл из кэшей прежнего service worker'а — пока не включена первая офлайн-сборка
async function legacyMatch(request) {
    for (const key of await caches.keys()) {
        if (!isLegacyCache(key)) continue;
        const cached = await (await caches.open(key)).match(request, {ignoreSearch: request.mode === 'navigate'});
        if (cached) return cached;
    }
    return null;
}

async function navigationResponse(request) {
    // Сбой IndexedDB не должен мешать открыть игру — тогда берём с сайта
    const active = await activeCache().catch(() => null);
    if (active) {
        if (await buildIsComplete(active.cache)) {
            return active.cache.match('./index.html');
        }
        // Неполная сборка: забываем её, страница скачает текущую заново
        await kvSet('activeBuild', null);
        await caches.delete(buildCacheName(active.buildId));
    }
    // Офлайн-сборки ещё нет (первый запуск или только что сменился service worker) — сайт.
    // no-cache — спросить сервер: иначе браузер отдаёт из своего кэша старую страницу. Запрос —
    // по адресу, а не самим request: для первого перехода после запуска Chrome настройку cache
    // не учитывает. redirect: 'manual' — перенаправление выполнит сам браузер
    try {
        return await fetch(request.url, {cache: 'no-cache', redirect: 'manual'});
    } catch (e) {
        return (await legacyMatch(new Request('./index.html'))) || offlinePage();
    }
}

async function fileResponse(request) {
    const active = await activeCache().catch(() => null);
    if (active) {
        // Весь файл и на запрос части (звуки, видео): браузер принимает полный ответ 200
        const cached = await active.cache.match(request, {ignoreVary: true});
        if (cached) {
            return cached;
        }
    }
    try {
        return await fetch(request);
    } catch (e) {
        const legacy = await legacyMatch(request);
        if (legacy) return legacy;
        throw e;
    }
}

self.addEventListener('fetch', (event) => {
    const {request} = event;
    if (request.method !== 'GET') return;

    if (request.mode === 'navigate') {
        event.respondWith(navigationResponse(request));
        return;
    }
    if (isCacheable(request)) {
        event.respondWith(fileResponse(request));
    }
});
