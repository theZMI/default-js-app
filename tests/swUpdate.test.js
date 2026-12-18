import {describe, expect, it} from 'vitest';
import {isNewBuild} from '@/helpers/swUpdate';

describe('есть ли новая сборка', () => {
    it('без service worker\'а сравнивает с открытой сборкой', () => {
        expect(isNewBuild('B', null, 'A')).toBe(true);
        expect(isNewBuild('A', null, 'A')).toBe(false);
    });
    it('первый запуск: офлайн-сборка ещё не сохранена', () => {
        expect(isNewBuild('A', {activeBuild: null}, 'A')).toBe(false);
    });
    it('сохранённая или открытая сборка отстала', () => {
        expect(isNewBuild('B', {activeBuild: 'A'}, 'A')).toBe(true);
        expect(isNewBuild('B', {activeBuild: 'B'}, 'A')).toBe(true);
        expect(isNewBuild('B', {activeBuild: 'B'}, 'B')).toBe(false);
    });
    it('сервер не назвал сборку — не новая', () => {
        expect(isNewBuild(undefined, {activeBuild: 'A'}, 'A')).toBe(false);
    });
});
