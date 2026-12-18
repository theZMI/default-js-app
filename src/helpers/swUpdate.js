// Связь страницы с service worker'ом офлайн-сборки (public/service-worker.js).
// SW неизменяемый, поэтому «обновление» — это скачивание новой сборки в отдельный кэш
// и явное включение её по кнопке пользователя (страница «Обновление», UpdatesPage.vue).
export const BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
const PREPARE_TIMEOUT_MS = 300000;
const READY_TIMEOUT_MS = 5000;
const FETCH_TIMEOUT_MS = 10000;

export function swSupported() {
    return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !window.cordova;
}

// Регистрация не удалась (запрещена настройками браузера, встроенный браузер, сбой загрузки) —
// service worker уже не появится, ждать его на каждой проверке незачем
let swFailed = false;

export function markSwFailed() {
    swFailed = true;
}

export function isOnline() {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
}

// navigator.serviceWorker.ready может не разрешиться никогда (SW не установился, первый
// запуск без сети, iOS «забыл» регистрацию) — ожидание обязательно ограничиваем
async function registration() {
    if (!swSupported() || swFailed) {
        return null;
    }
    try {
        return await Promise.race([
            navigator.serviceWorker.ready,
            new Promise((resolve) => setTimeout(() => resolve(null), READY_TIMEOUT_MS)),
        ]);
    } catch (e) {
        return null;
    }
}

// Отправляет сообщение активному SW и ждёт ответ (MessageChannel)
async function sendToSw(message, timeoutMs) {
    const reg = await registration();
    const worker = (reg && reg.active) || (swSupported() && navigator.serviceWorker.controller);
    if (!worker) {
        throw new Error('service worker недоступен');
    }
    return new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => reject(new Error('service worker не ответил')), timeoutMs);
        channel.port1.onmessage = (event) => {
            clearTimeout(timer);
            resolve(event.data);
        };
        worker.postMessage(message, [channel.port2]);
    });
}

export async function getState() {
    try {
        const state = await sendToSw({type: 'GET_STATE'}, 10000);
        return state && state.ok ? state : null;
    } catch (e) {
        return null;
    }
}

async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(url + '?t=' + Date.now(), {cache: 'no-store', signal: controller.signal});
        if (!response.ok) {
            throw new Error('HTTP ' + response.status);
        }
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}

export function fetchVersion() {
    return fetchJson('./version.json');
}

export function fetchPrecache() {
    return fetchJson('./precache.json');
}

// Скачивает сборку в отдельный кэш (без переключения)
export async function prepareBuild(buildId, files) {
    const result = await sendToSw({type: 'PREPARE_BUILD', buildId, files}, PREPARE_TIMEOUT_MS);
    if (!result || !result.ok) {
        throw new Error((result && result.error) || 'не удалось скачать сборку');
    }
    return result;
}

export async function activateBuild(buildId) {
    const result = await sendToSw({type: 'ACTIVATE_BUILD', buildId}, 30000);
    if (!result || !result.ok) {
        throw new Error((result && result.error) || 'не удалось включить сборку');
    }
}

// Есть ли на сервере сборка новее. state — ответ service worker'а или null, если его нет:
// тогда сравниваем с открытой сборкой. Открытую сверяем и при живом service worker'е —
// её могла обогнать соседняя вкладка или подсунуть старую кэш браузера
export function isNewBuild(remoteId, state, buildId = BUILD_ID) {
    if (!remoteId) {
        return false;
    }
    const activeBuild = state && state.activeBuild;
    return Boolean((buildId && remoteId !== buildId) || (activeBuild && remoteId !== activeBuild));
}

// Перезагрузка мимо кэша браузера: свежая страница кладётся в него до перезагрузки
export async function reloadFresh() {
    try {
        await fetch('./', {cache: 'reload'});
    } catch (e) {
        // нет сети — откроется то, что сохранено
    }
    location.reload();
}

export async function clearEverything() {
    try {
        await sendToSw({type: 'CLEAR_ALL'}, 30000);
    } catch (e) {
        // SW мог не запуститься — чистим кэши хотя бы со страницы
        if (window.caches) {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
        }
    }
}

// Первый запуск (или кэш вычистила система): кладём в кэш ЭТУ сборку — ту, что сейчас
// открыта. Новые сборки так не подхватываются — только по кнопке на странице «Обновление».
export async function ensureCurrentBuildCached() {
    if (!swSupported() || !BUILD_ID || !isOnline()) {
        return;
    }
    const state = await getState();
    if (!state || (state.activeBuild === BUILD_ID && state.hasIndex)) {
        return;
    }
    try {
        const precache = await fetchPrecache();
        if (precache.id !== BUILD_ID) {
            // На сервере уже другая сборка — класть её под нашим id нельзя
            return;
        }
        await prepareBuild(precache.id, precache.files || []);
        await activateBuild(precache.id);
    } catch (e) {
        // Нет сети при первом запуске — попробуем в следующий раз
    }
}
