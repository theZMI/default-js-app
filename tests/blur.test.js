import {describe, expect, it} from 'vitest';
import {lostBlurRules} from '../scripts/check-blur.mjs';

describe('размытие в собранном CSS', () => {
    it('находит правило, где остался только вариант с приставкой', () => {
        expect(lostBlurRules('.a{color:red}.game-dim{z-index:1;-webkit-backdrop-filter:blur(3px)}')).toEqual(['.game-dim']);
    });
    it('не ругается на полную пару и на одну строку без приставки', () => {
        expect(lostBlurRules('.a{-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}')).toEqual([]);
        expect(lostBlurRules('.a{backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}.b{backdrop-filter:blur(1px)}')).toEqual([]);
    });
});
