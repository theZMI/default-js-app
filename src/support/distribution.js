// «Сказать спасибо»: откуда человек получил игру и чем ему можно платить.
// Общий файл для всех игр ZMI (одинаковый в каждой игре в src/support/) и для плеера.
//
// Тип сборки (распространение) задаётся при сборке переменной VUE_APP_DISTRIBUTION
// (в Makefile: `make build-android-release DISTRIBUTION=apk`; в играх без префикса VUE_APP_ — VITE_DISTRIBUTION):
//
//   web           — веб-версия / PWA                                  → перевод
//   apk           — APK для самостоятельной установки (с сайта)       → перевод
//   windows       — установщик для Windows (самостоятельная установка) → перевод
//   linux         — сборка для Linux (самостоятельная установка)      → перевод
//   mac           — сборка для macOS (самостоятельная установка, dmg)  → перевод
//   google-play   — AAB/APK для Google Play                           → покупки магазина
//   app-store     — iOS из App Store                                  → покупки магазина
//   mac-app-store — macOS из Mac App Store                            → покупки магазина
//   rustore       — Android для RuStore                               → покупки магазина
//
// Магазины по своим правилам требуют, чтобы поддержка автора внутри приложения шла только через
// их оплату, поэтому ссылку на перевод в магазинных сборках не показываем вовсе.
// Без переменной — по платформе сборки: веб → web, iOS → app-store, Android → google-play
// (rustore при VUE_APP_STORE=rustore).

const env = import.meta.env || {};

export const DISTRIBUTIONS = {
    'web': 'transfer',
    'apk': 'transfer',
    'windows': 'transfer',
    'linux': 'transfer',
    'mac': 'transfer',
    'google-play': 'store',
    'app-store': 'store',
    'mac-app-store': 'store',
    'rustore': 'store',
};

function platformOfBuild() {
    const platform = env.VUE_APP_PLATFORM || env.VITE_PLATFORM;
    if (platform) return platform;
    // Игры, которые не передают платформу в сборку: смотрим, под Cordova ли запущены
    return typeof window !== 'undefined' && window.cordova ? window.cordova.platformId : 'web';
}

function defaultDistribution() {
    const platform = platformOfBuild();
    if (platform === 'ios') return 'app-store';
    if (platform === 'android') return (env.VUE_APP_STORE || env.VITE_STORE) === 'rustore' ? 'rustore' : 'google-play';
    return 'web';
}

const fromBuild = env.VUE_APP_DISTRIBUTION || env.VITE_DISTRIBUTION;
export const DISTRIBUTION = DISTRIBUTIONS[fromBuild] ? fromBuild : defaultDistribution();

/**
 * Чем благодарить: 'store' — покупки магазина, 'transfer' — перевод автору (Сбер / СБП).
 * На dev-сервере можно переключить адресом: ?thanks=store или ?thanks=transfer.
 */
export function thanksMode() {
    if (env.DEV && typeof location !== 'undefined') {
        const forced = new URLSearchParams(location.search).get('thanks');
        if (forced === 'store' || forced === 'transfer') return forced;
    }
    return DISTRIBUTIONS[DISTRIBUTION];
}

// Пункт «Сказать спасибо» есть во всех сборках: в магазинных — покупки, в остальных — перевод
export const SHOW_THANKS = true;

// ---- Перевод автору (физлицо) ----
// Ссылка СберБанк Онлайн на перевод по номеру телефона и сам номер (СБП из любого банка).
// Сумму в такую ссылку вписать нельзя — человек выбирает её в приложении банка.
// Перейдёт автор на ИП с другими реквизитами — поменять только эти две строки (во всех копиях файла).
export const TRANSFER_URL = 'https://www.sberbank.ru/ru/choise_bank?requisiteNumber=79992553777&bankCode=100000000111';
export const TRANSFER_PHONE = '+7 999 255 37 77';

// Сайт автора — ссылка «Сделано theZMI» на странице «О приложении»
export const DEVELOPER_SITE_URL = 'https://thezmi.pro/';

/**
 * Открыть внешнюю ссылку вне приложения.
 * Cordova: с InAppBrowser — системным браузером; без него — переходом по адресу: Cordova перехватывает
 * переход на внешний https (allow-intent в config.xml) и отдаёт его системе. Веб и десктоп — новым окном
 * (обёртка для Windows/Linux/macOS должна открывать новые окна во внешнем браузере).
 */
export function openExternalLink(url) {
    if (typeof window === 'undefined') return;
    if (window.cordova) {
        if (window.cordova.InAppBrowser) window.cordova.InAppBrowser.open(url, '_system');
        else window.location.href = url;
        return;
    }
    window.open(url, '_blank', 'noopener');
}

/** Открыть ссылку на перевод (Сбер) вне приложения. */
export function openTransfer() {
    openExternalLink(TRANSFER_URL);
}

/** Скопировать номер (без пробелов). Clipboard API есть не везде — запасной путь через textarea. */
export async function copyTransferPhone() {
    const text = TRANSFER_PHONE.replace(/\s/g, '');
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;opacity:0;';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
    }
}
