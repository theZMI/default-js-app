# Журнал default-js-app

## Статус

Заготовка используется для приложений: bottle-app, magic-ball-app, movie-advisor-app, gift-app, match3-app («Самоцветы»),
zuma-app («Квакша»). 27.11 догнала их по оболочке (настройки, меню, 11 языков, автоверсия, `make deploy`) — не закоммичено.
Незакоммичено в шаблоне: правки другой сессии и сплэш (`scripts/generate-icons.py`, `public/img/cordova-screen/android/logo.png`).

## Хронология

### 2026-12-06 — правило строки состояния iOS
- В CLAUDE.md — раздел «Строка состояния iOS»: почему Safari 26+ красит её по прилипшему к краю
  элементу или по фону body и как не повторить ошибки tile-over-tile, step-by-step и unblock-exit.

### 2026-12-04 — размытие (backdrop-filter) в Chrome и Android

- Найдено в «Утёнке»: рядом с `backdrop-filter` вручную стоял `-webkit-backdrop-filter` с тем же
  значением, и сборка (минификатор CSS, цель safari14) оставляла из пары только `-webkit-` — Chrome
  его не понимает, вместо размытия был только тон. Где написано одно `backdrop-filter`, сборка сама
  добавляет `-webkit-` и оставляет оба.
- Убраны ручные `-webkit-backdrop-filter`: `.btn-reset` (`SettingsPage.vue`), кнопка меню `.menu-burger` (`MainMenu.vue`). Правило: писать только `backdrop-filter`.
- Проверено: в `dist/css` у всех правил обе записи (до правки без обычного свойства было 2);
  `npm run lint`, `npm test` (65) — чисто. Не закоммичено, не выложено.

### 2026-12-01 — безопасная зона iOS после поворота
- Перенесена схема из игр (zuma/match3/step-by-step/tile-over-tile): новый
  `src/helpers/safeArea.js` — меряет отступы пробным блоком, держит `--safe-top/right/bottom/left`,
  запоминает их по ориентациям и после поворота пересобирает раскладку (`display` у `body`).
  Все стили переведены на `var(--safe-*, env(...))`, `tests/safeArea.test.js` — 9 тестов.
- Причина бага: `#app` был высотой `100dvh` при `padding-top` safe-area у `body` — контейнер
  вылезал за `body` на высоту статус-бара, iOS «подтягивала» страницу вверх, и отступ под
  часы визуально пропадал после поворота. Теперь `#app`, `.wrapper` и `.default-page` считают
  высоту как `100dvh*fix − --safe-top`.
- Проверки: iOS-симулятор (iPhone 17, iOS 27) — отступ 62 px на старте и после поворотов
  туда-обратно; `npm run lint`, `npm test` (65), `npm run build`. Не закоммичено.

### 2026-11-27 — заготовка догнала приложения
- По итогам сравнения с magic-ball, bottle, movie-advisor, gift, match3, zuma, «Шаг за шагом» (из чата step-by-step-app)
  перенесено то, что во всех приложениях уже одинаковое:
  - `scripts/bump-version.mjs` и его вызов в `build-android`, `build-android-release`, `build-ios`; цель `make deploy`
    (переменная `DEPLOY_KEY` — имя приложения в `../hosting/deploy_static_apps.py`).
  - Имя кэша service worker — `<name>-<version>` из `package.json`, подставляется при сборке (плагин `swCacheName`
    в `vite.config.mjs`, метка `__APP_CACHE_NAME__`); `CACHE_VERSION` руками больше не поднимается.
  - «Настройки» единого вида, блоки — `APP.SETTINGS` (`APPEARANCE`, `SOUND`, `HAPTICS`, `LANGUAGE`, `PROGRESS_KEYS`);
    `settings.sound`, `resetProgress()` / `onProgressReset()`; без «Оформления» тема и размер текста фиксированы.
  - Меню: `APP.MENU_STYLE` — `'bottom'` (как было) или `'burger'` (кнопка «☰», без нижнего меню); отступы под меню —
    CSS-переменные. Пункт «Установить приложение» (PWA) — `native/pwaInstall.js` из movie-advisor/gift.
  - «О приложении» и главная — имя/описание из словарей (`app.name`, `app.description`); заголовок вкладки — по языку.
  - Словари оболочки на 11 языках (ru, en, de, fr, es, it, pt, nl, pl, tr, uk), `tests/i18n.test.js`.
- Проверки: `npm run lint`, `npm test` (56), `npm run build`; headless Chrome 390×844 — оба вида меню, все блоки настроек,
  сброс прогресса с подтверждением, смена языка, «О приложении». Не закоммичено.
- Дальше (обсуждали): режим веб-обновления `auto` / `manual` (как в zmi-music-player), защита от «битых» чанков
  (`chunkErrorGuard` из плеера); игровой слой (шапка, «желейные» кнопки, праздничный экран, звуки) — отдельно.

### 2026-11-25
- Из этого чата сделана игра zuma-app/zuma-app-cordova («Квакша», стрелялка шариками на canvas) — журнал в её `DIALOG.md`.

### 2026-11-26 — «О приложении»: только версия; закоммичены отложенные правки
- Убрана строка «Сборка» (время сборки и платформа) и ключ `about.build` в ru/en — как во всех приложениях из заготовки, где версия поднимается сама (`scripts/bump-version.mjs`). Время сборки осталось в отчётах об ошибках (`src/native/device.js`).
- Отдельным коммитом закоммичены лежавшие незакоммиченными правки других сессий: масштаб узких экранов через CSS `zoom` вместо viewport-extra (`helpers/viewportMinWidth.js`, `App.vue`, `tests/viewport.test.js`) и сплэш Android 12+ (`scripts/generate-icons.py`, `logo.png`).

### 2026-11-27
- Главная: блок «С чего начать» перенесён наверх (под описание) и сделан простым текстом без рамки; под ним — три плитки-ссылки.
- Меню: «Установить приложение» перенесён в «Дополнительно», значок — цвета текста; то же перенесено в 8 приложений. В заготовке включены тема и размер текста (APP.SETTINGS.APPEARANCE: true); страница «О заготовке» и README сверены с кодом (меню-бургер, 11 языков, PWA, deploy, icons, отчёты об ошибках, «Назад»).
- Настройки: кнопки «Тема» и «Размер текста» одной высоты (min-height 80px, значок и «Аа» в блоке 24px — подписи на одной линии).

## 08.12.2026 — язык при первом запуске и начало дорожки на карте

- `src/i18n/languages.js` — новый `detectLang()`: берутся первые две языковые настройки
  браузера; если среди них есть поддерживаемый не английский — берётся он, иначе
  английский (сохранённый выбор пользователя важнее). Список языков переехал сюда из
  `i18n/index.js` (index реэкспортирует), на файл ссылается `src/config/app.js` —
  `DEFAULT_SETTINGS.lang = detectLang()`. Циклического импорта нет.
- Карта: вместо девяти кустов внахлёст у начала тропинки — одно дерево и два куста
  (`startScene`): дорожка видна, но слегка закрыта зеленью; это осознанное исключение
  из `clearOfTrail`.
- Проверено: `npm run lint`, `npm test`, `npm run build`.

### 08.12.2026 — офлайн-кэш и мгновенный старт установленного приложения

- `public/service-worker.js` переписан: при установке кэширует `index.html` и все файлы, на которые
  он ссылается; навигация — cache-first с обновлением в фоне; старые чанки вычищаются.
  Раньше навигация была network-first: белый экран на медленной сети и ошибка Safari без сети.
- Кэш: префикс приложения + версия, старые версии удаляются при активации.
- Проверено на собранном сайте: в кэше 15 файлов, после `Network → Offline` приложение открылось.
- 2026-12-17: «Сказать спасибо» (/thanks, ThanksPage.vue, FEATURES.thanks, пункт «Дополнительно»): тип сборки — src/support/distribution.js (общий с играми и плеером): web, apk, windows, linux, mac — перевод автору (Сбер + номер для СБП); google-play, app-store, mac-app-store, rustore — покупки магазина (src/support/thanksStore.js, cordova-plugin-purchase добавлен в cordova-проект). Makefile DISTRIBUTION=…; ключи menu.thanks и thanks.* в 11 языках; синий контурный btn-outline-primary в bootstrap-overwrite.scss.
- 2026-12-17: на «О приложении» кнопка «Сайт разработчика» (https://thezmi.pro/, во внешнем браузере — openExternalLink из src/support/distribution.js), перевод about.developerSite.
