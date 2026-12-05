import {describe, it, expect} from 'vitest';
import {deriveInsets, orientationOf, pickInsets, sameInsets} from '@/helpers/safeArea';

// Отступы iPhone 17 (Dynamic Island) в установленном приложении
const PORTRAIT = {top: 62, right: 0, bottom: 34, left: 0};
const LANDSCAPE = {top: 0, right: 62, bottom: 21, left: 62};

describe('безопасная зона iOS', () => {
    it('ориентация определяется по размерам окна', () => {
        expect(orientationOf(402, 874)).toBe('portrait');
        expect(orientationOf(874, 402)).toBe('landscape');
        expect(orientationOf(402, 402)).toBe('portrait');
    });

    it('отступы сравниваются с точностью до пикселя', () => {
        expect(sameInsets(PORTRAIT, {...PORTRAIT})).toBe(true);
        expect(sameInsets(PORTRAIT, LANDSCAPE)).toBe(false);
        expect(sameInsets(PORTRAIT, null)).toBe(false);
    });

    it('после поворота система отдала отступы прошлой ориентации — берём запомненные', () => {
        const picked = pickInsets(LANDSCAPE, {
            known: PORTRAIT,
            previous: LANDSCAPE,
            orientation: 'portrait',
            standalone: true,
        });
        expect(picked).toEqual(PORTRAIT);
    });

    it('первый поворот в альбом: своей памяти нет — выводим из портрета', () => {
        expect(deriveInsets(PORTRAIT, 'landscape')).toEqual(LANDSCAPE);
    });

    it('первый поворот обратно в портрет: выводим из альбома', () => {
        expect(deriveInsets(LANDSCAPE, 'portrait')).toEqual(PORTRAIT);
    });

    it('без выреза боковых отступов не выдумываем (iPhone SE)', () => {
        expect(deriveInsets({top: 20, right: 0, bottom: 0, left: 0}, 'landscape')).toBeNull();
        expect(deriveInsets({top: 0, right: 0, bottom: 0, left: 0}, 'portrait')).toBeNull();
    });

    it('свежие правильные отступы принимаем как есть', () => {
        const fresh = {top: 59, right: 0, bottom: 34, left: 0};
        expect(pickInsets(fresh, {
            known: PORTRAIT,
            previous: LANDSCAPE,
            orientation: 'portrait',
            standalone: true,
        })).toEqual(fresh);
    });

    it('в обычном браузере доверяем системе: там отступы не залипают', () => {
        expect(pickInsets(LANDSCAPE, {
            known: PORTRAIT,
            previous: LANDSCAPE,
            orientation: 'portrait',
            standalone: false,
        })).toEqual(LANDSCAPE);
    });

    it('нечего вспоминать — остаются свежие значения', () => {
        expect(pickInsets(LANDSCAPE, {
            known: null,
            previous: null,
            orientation: 'portrait',
            standalone: true,
        })).toEqual(LANDSCAPE);
    });
});
