// Предохранитель: размытие под окнами не должно пропадать при сборке.
//
// Минификатор CSS (Lightning CSS) из пары «backdrop-filter + -webkit-backdrop-filter» в таком порядке
// оставляет только вариант с приставкой, а Chrome и Android его не понимают: на dev-сервере фон под
// окном размыт, а на сайте — нет. Поэтому в исходниках пишем одну строку backdrop-filter (приставку
// для Safari сборка добавит сама), а здесь проверяем готовый CSS — со сломанным размытием сборка падает.
import fs from 'node:fs';
import path from 'node:path';

export function lostBlurRules(css) {
    return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
        .filter(([, , body]) => /-webkit-backdrop-filter\s*:/.test(body) && !/(?:^|[;\s])backdrop-filter\s*:/.test(body))
        .map(([, selector]) => selector.trim());
}

export function assertBlur(outDir) {
    const lost = fs.readdirSync(outDir, {recursive: true})
        .filter((file) => String(file).endsWith('.css'))
        .flatMap((file) => lostBlurRules(fs.readFileSync(path.join(outDir, String(file)), 'utf8')));
    if (lost.length) {
        throw new Error('В собранном CSS потеряно размытие (остался только -webkit-backdrop-filter): '
            + lost.join(', ') + '. Уберите -webkit-backdrop-filter из исходников — см. scripts/check-blur.mjs');
    }
}
