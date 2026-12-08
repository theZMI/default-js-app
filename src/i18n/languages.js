// Языки интерфейса: список, коды и автоопределение языка при первом запуске.
// Вынесено из index.js: на этот файл ссылается src/config/app.js, и так нет цикличного импорта.
export const LANGUAGES = [
    {code: 'ru', name: 'Русский'},
    {code: 'en', name: 'English'},
    {code: 'de', name: 'Deutsch'},
    {code: 'fr', name: 'Français'},
    {code: 'es', name: 'Español'},
    {code: 'it', name: 'Italiano'},
    {code: 'pt', name: 'Português'},
    {code: 'nl', name: 'Nederlands'},
    {code: 'pl', name: 'Polski'},
    {code: 'tr', name: 'Türkçe'},
    {code: 'uk', name: 'Українська'},
];

export const LANG_CODES = LANGUAGES.map((l) => l.code);

/**
 * Язык интерфейса при первом запуске. Берём первые две языковые настройки браузера
 * (`navigator.languages`): если среди них есть поддерживаемый НЕ английский язык — берём его
 * (русский, украинский, немецкий…), иначе английский. Сохранённый выбор пользователя всегда
 * важнее этого автоопределения (см. settings).
 */
export function detectLang() {
    let list = [];
    try {
        list = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
    } catch (e) { /* нет navigator — остаётся английский */ }
    const codes = Array.from(list).slice(0, 2).map((item) => String(item || '').slice(0, 2).toLowerCase());
    for (const code of codes) {
        if (code !== 'en' && LANG_CODES.includes(code)) return code;
    }
    return 'en';
}
