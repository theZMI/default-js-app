// Vite-плагин офлайн-сборки (см. public/service-worker.js и src/helpers/swUpdate.js).
//
// После сборки пишет в dist/:
//   precache.json — {id, version, files}: все файлы сборки, которые service worker кладёт
//                   в кэш (страница передаёт ему список — сам SW от сборки к сборке не меняется);
//   version.json  — {id, version, build}: страница «Обновление» сравнивает id с активной
//                   у пользователя сборкой и предлагает обновиться.
// И задаёт константу __APP_BUILD_ID__ — id этой сборки в коде страницы.
import fs from 'node:fs';
import path from 'node:path';
import {assertBlur} from './check-blur.mjs';

// В кэш не идут: сам SW и служебные файлы офлайн-сборки (их всегда берут с сервера)
const SKIP = new Set(['service-worker.js', 'precache.json', 'version.json']);

function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else out.push(full);
    }
    return out;
}

export function offlineBuild({version = '', buildTime = ''} = {}) {
    const buildId = new Date().toISOString();
    let outDir = 'dist';

    return {
        name: 'offline-build',
        apply: 'build',
        config() {
            return {define: {__APP_BUILD_ID__: JSON.stringify(buildId)}};
        },
        configResolved(config) {
            outDir = path.resolve(config.root, config.build.outDir);
        },
        closeBundle() {
            if (!fs.existsSync(path.join(outDir, 'index.html'))) return;
            assertBlur(outDir);
            const files = new Set(['./']);
            for (const file of walk(outDir)) {
                const rel = path.relative(outDir, file).split(path.sep).join('/');
                if (SKIP.has(rel) || rel.endsWith('.map') || rel.startsWith('.')) continue;
                files.add('./' + rel);
            }
            const list = [...files].sort();
            fs.writeFileSync(path.join(outDir, 'precache.json'), JSON.stringify({id: buildId, version, files: list}, null, 2));
            fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({id: buildId, version, build: buildTime}, null, 2));
            console.log(`[offline-build] precache.json: ${list.length} файлов, сборка ${buildId}`);
        },
    };
}
