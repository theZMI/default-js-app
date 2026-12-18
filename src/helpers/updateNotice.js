// Пометка «Новая версия» в меню: красная точка на кнопке «☰» и метка у пункта «Обновление»
// (как в zmi-music-player). Сама игра не обновляется — новую сборку включает только страница
// «Обновление», — но человек должен узнать о ней, не заходя туда наугад. Проверка тихая: вскоре
// после запуска, при возвращении в игру и раз в час; нет сети — просто попробуем позже.
import {reactive} from 'vue';
import {fetchVersion, isNewBuild, isOnline} from '@/helpers/swUpdate';

const FIRST_CHECK_MS = 5000;
const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const RESUME_CHECK_MS = 30 * 60 * 1000;

export const updateNotice = reactive({available: false});

let lastCheckAt = 0;
let started = false;

export async function checkUpdateNotice() {
    if (!isOnline()) {
        return;
    }
    lastCheckAt = Date.now();
    try {
        const remote = await fetchVersion();
        updateNotice.available = isNewBuild(remote.id, null);
    } catch (e) {
        // сайт не ответил — оставляем как было
    }
}

// Вызывается один раз при старте (main.js), только на сайте и в PWA: в APK этой страницы в меню нет
export function initUpdateNotice() {
    if (started) {
        return;
    }
    started = true;
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheckAt > RESUME_CHECK_MS) {
            checkUpdateNotice();
        }
    });
    setInterval(() => {
        if (document.visibilityState === 'visible') {
            checkUpdateNotice();
        }
    }, CHECK_INTERVAL_MS);
    // Не сразу: сначала пусть загрузится игра
    setTimeout(checkUpdateNotice, FIRST_CHECK_MS);
}
