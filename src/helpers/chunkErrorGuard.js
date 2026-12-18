// Аварийная страховка: если часть приложения (ленивый чанк) не загрузилась — оборвалась
// связь, кэш побился, — приложение обычно показывает пустой экран и молчит. Показываем
// панель с кнопками «Обновить» (сброс кэша и перезагрузка) и «Перезагрузить».
import {t} from '@/i18n';

const CHUNK_ERROR_RE = /Loading chunk \d+ failed|Loading CSS chunk|ChunkLoadError|dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

let overlayShown = false;

export function isChunkError(error) {
    const message = typeof error === 'string' ? error : (error && (error.message || error.name)) || '';
    return CHUNK_ERROR_RE.test(String(message));
}

async function resetAndReload() {
    try {
        if (window.caches) {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
        }
        if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((reg) => reg.unregister()));
        }
    } finally {
        location.reload();
    }
}

function showOverlay() {
    if (overlayShown || !document.body) {
        return;
    }
    overlayShown = true;
    const box = document.createElement('div');
    box.setAttribute('role', 'alertdialog');
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + var(--safe-bottom, 0px));'
        + 'z-index:2147483000;max-width:440px;margin:0 auto;background:#1b1b1f;color:#fff;border-radius:16px;'
        + 'padding:16px;box-shadow:0 8px 30px rgba(0,0,0,.45);font-family:inherit;';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:16px;margin-bottom:6px;';
    title.textContent = t('updates.chunkTitle');
    const text = document.createElement('div');
    text.style.cssText = 'font-size:14px;opacity:.75;margin-bottom:12px;';
    text.textContent = t('updates.chunkText');
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
    const button = (label, primary, onClick) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = label;
        el.style.cssText = 'flex:1;min-width:120px;border-radius:999px;padding:10px 14px;font-size:15px;color:#fff;'
            + (primary ? 'border:0;background:#0d6efd;' : 'border:1px solid rgba(255,255,255,.3);background:transparent;');
        el.addEventListener('click', onClick);
        return el;
    };
    row.append(
        button(t('updates.chunkReset'), true, resetAndReload),
        button(t('updates.chunkReload'), false, () => location.reload()),
    );
    box.append(title, text, row);
    document.body.appendChild(box);
}

export function initChunkErrorGuard(router) {
    window.addEventListener('error', (event) => {
        if (isChunkError(event.message) || isChunkError(event.error)) {
            showOverlay();
        }
    }, true);
    window.addEventListener('unhandledrejection', (event) => {
        if (isChunkError(event.reason)) {
            showOverlay();
        }
    });
    // Vite не смог подгрузить модуль/стили страницы
    window.addEventListener('vite:preloadError', () => showOverlay());
    if (router && typeof router.onError === 'function') {
        router.onError((error) => {
            if (isChunkError(error)) {
                showOverlay();
            }
        });
    }
}
