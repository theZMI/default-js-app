// Безопасная зона iOS: часы и «Динамический остров» сверху, полоска «домой» снизу.
//
// Отступы живут в CSS-функции env(safe-area-inset-*), но в standalone-PWA (приложение
// с домашнего экрана) WebKit иногда не пересчитывает её после поворота: страница
// остаётся с отступами прошлой ориентации, и контент уезжает под часы — пока
// пользователь не коснётся экрана. То же самое после поворота «залипает» раскладка:
// интерфейс висит в старой геометрии и не реагирует на нажатия.
//
// Поэтому отступы меряем сами, держим в CSS-переменных --safe-top/right/bottom/left и
// обновляем на поворот, изменение окна и возврат в приложение. Стили берут значения
// через var(--safe-top, env(safe-area-inset-top, 0px)) — без JS работает прежняя
// CSS-функция, и приложение остаётся работоспособным даже если этот модуль не запустился.
//
// Значения для каждой ориентации у устройства постоянны, поэтому запоминаем их и
// используем, когда система после поворота отдаёт прежние (это и есть баг). Если свою
// ориентацию ещё не видели — выводим отступы из противоположной: вырез всегда на
// длинной стороне экрана (проверено на iPhone 17, iOS 27: см. tests/safeArea.test.js).

const SIDES = ['top', 'right', 'bottom', 'left'];

// Отступ до полоски «домой» в портрете и в альбоме. Нужен только для вывода значений
// одной ориентации из другой — когда свою ещё ни разу не измеряли.
const BOTTOM_PORTRAIT = 34;
const BOTTOM_LANDSCAPE = 21;
// Верхнего отступа меньше — значит, выреза нет (iPhone SE и подобные). В альбоме
// боковых отступов у них тоже нет, выводить их нельзя.
const NOTCH_TOP = 44;

// Типичный шаг обновления отступов после смены ориентации: iOS отдаёт окончательные
// размеры не сразу, а промежуточные значения бывают неполными.
const RETRY_DELAYS = [80, 250, 700, 1500];

export function orientationOf(width, height) {
    return width > height ? 'landscape' : 'portrait';
}

export function sameInsets(a, b) {
    if (!a || !b) return false;
    return SIDES.every((side) => Math.round(a[side] || 0) === Math.round(b[side] || 0));
}

/**
 * Отступы противоположной ориентации: вырез всегда на длинной стороне экрана, поэтому
 * верхний отступ портрета становится боковым в альбоме, и наоборот.
 * Возвращает null, если выреза нет — тогда выводить нечего.
 */
export function deriveInsets(from, orientation) {
    if (!from) return null;
    const hasBottom = (from.bottom || 0) > 0;
    if (orientation === 'landscape') {
        const notch = from.top || 0;
        if (notch < NOTCH_TOP) return null;
        return {top: 0, right: notch, bottom: hasBottom ? BOTTOM_LANDSCAPE : 0, left: notch};
    }
    const notch = Math.max(from.left || 0, from.right || 0);
    if (notch < NOTCH_TOP) return null;
    return {top: notch, right: 0, bottom: hasBottom ? BOTTOM_PORTRAIT : 0, left: 0};
}

/**
 * Какие отступы применить.
 * fresh — только что измеренные; known — запомненные для текущей ориентации;
 * previous — запомненные для противоположной.
 * Если система отдала отступы прошлой ориентации, это тот самый баг: берём запомненные
 * для текущей, а на самом первом повороте — выведенные из прошлой.
 */
export function pickInsets(fresh, {known, previous, orientation, standalone}) {
    if (!standalone || !fresh) return fresh;
    if (sameInsets(fresh, previous) && !sameInsets(fresh, known)) {
        return known || deriveInsets(previous, orientation) || fresh;
    }
    return fresh;
}

// Отступ меряем пробным блоком, а не getComputedStyle: у WebKit есть баг, когда
// значение env() через getComputedStyle приходит устаревшим. offsetHeight/offsetWidth
// заодно форсируют раскладку, и значение приходит уже настоящее.
function measureSide(side) {
    const vertical = side === 'top' || side === 'bottom';
    const size = vertical ? 'width:0;height:' : 'height:0;width:';
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;'
        + size + 'env(safe-area-inset-' + side + ', 0px)';
    document.body.appendChild(probe);
    const value = vertical ? probe.offsetHeight : probe.offsetWidth;
    probe.remove();
    return value || 0;
}

function measureInsets() {
    // Модуль запускается из main.js — body к этому моменту уже есть; страховка на случай,
    // если вызов перенесут выше по документу.
    if (!document.body) return {top: 0, right: 0, bottom: 0, left: 0};
    const insets = {};
    for (const side of SIDES) insets[side] = measureSide(side);
    return insets;
}

// iOS/iPadOS: только здесь после поворота с раскладкой бывают такие приключения.
function isTouchIOS() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    // iPadOS представляется настольным Mac — отличается от него сенсорным экраном
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

// Установленное приложение (домашний экран или Cordova): отступы там постоянны,
// поэтому запомненные значения можно считать надёжнее свежих.
function isStandalone() {
    if (navigator.standalone === true || window.cordova) return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

/**
 * Держит --safe-* на <html> в актуальном состоянии.
 * options.scroller — селектор скролл-контейнера приложения (#app): его позицию
 * сохраняем при пересборке раскладки после поворота.
 */
export function setupSafeArea(options = {}) {
    const root = document.documentElement;
    const scrollerSelector = options.scroller || '#app';
    const memory = {portrait: null, landscape: null};
    const timers = [];
    let applied = null;
    let lastOrientation = null;
    let resizeTimer = null;
    let rebuildTimer = null;

    // Применяет отступы. true — значения изменились и раскладку нужно пересобрать.
    const apply = (insets) => {
        if (!insets || sameInsets(applied, insets)) return false;
        applied = insets;
        for (const side of SIDES) {
            root.style.setProperty('--safe-' + side, Math.round(insets[side] || 0) + 'px');
        }
        // Чтение размеров сразу после записи заставляет WebKit пересчитать раскладку,
        // не дожидаясь следующего кадра.
        void root.offsetHeight;
        return true;
    };

    // Пересобираем раскладку: WebKit после поворота не всегда делает это сам, и до
    // первого касания всё остаётся в геометрии прошлой ориентации — в том числе
    // обработка нажатий. Выключение и включение display за один кадр пересоздаёт
    // раскладку целиком; позицию скролла возвращаем на место.
    const rebuildLayout = () => {
        if (!document.body || document.hidden) return;
        if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
        const scroller = document.querySelector(scrollerSelector);
        const scrollTop = scroller ? scroller.scrollTop : 0;
        const display = document.body.style.display;
        document.body.style.display = 'none';
        void document.body.offsetHeight;
        document.body.style.display = display;
        void document.body.offsetHeight;
        if (scroller) scroller.scrollTop = scrollTop;
    };

    // Пересборка раскладки после смены отступов. Нужна и на старте: iOS первые
    // ~300 мс отдаёт env() = 0, страница успевает разметиться без отступа, а когда
    // значения приходят, WebKit пересчитывает стили, но не саму раскладку — контент
    // остаётся под часами до первого касания. Откладываем на кадр, чтобы не дёргать
    // раскладку посреди обработки события.
    const scheduleRebuild = () => {
        if (rebuildTimer || !isTouchIOS()) return;
        rebuildTimer = setTimeout(() => {
            rebuildTimer = null;
            rebuildLayout();
        }, 16);
    };

    const refresh = () => {
        const orientation = orientationOf(window.innerWidth, window.innerHeight);
        const fresh = measureInsets();
        const insets = pickInsets(fresh, {
            known: memory[orientation],
            previous: memory[orientation === 'portrait' ? 'landscape' : 'portrait'],
            orientation,
            standalone: isStandalone(),
        });
        if (sameInsets(insets, fresh)) memory[orientation] = fresh;
        if (apply(insets)) scheduleRebuild();
    };

    const refreshLater = () => {
        for (const ms of RETRY_DELAYS) timers.push(setTimeout(refresh, ms));
    };

    const onViewportChange = () => {
        const orientation = orientationOf(window.innerWidth, window.innerHeight);
        const rotated = lastOrientation !== null && orientation !== lastOrientation;
        lastOrientation = orientation;
        if (!rotated) {
            // Обычное изменение окна (клавиатура, скрытие панели браузера) — без спешки
            if (resizeTimer) return;
            resizeTimer = setTimeout(() => {
                resizeTimer = null;
                refresh();
            }, 100);
            return;
        }
        refresh();
        refreshLater();
        if (isTouchIOS()) {
            rebuildLayout();
            setTimeout(rebuildLayout, 300);
        }
    };

    // Отступы при старте: на холодном запуске env() на iOS первые ~300 мс равна нулю
    lastOrientation = orientationOf(window.innerWidth, window.innerHeight);
    refresh();
    refreshLater();

    window.addEventListener('orientationchange', onViewportChange);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('pageshow', () => {
        refresh();
        refreshLater();
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refresh();
    });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
}
