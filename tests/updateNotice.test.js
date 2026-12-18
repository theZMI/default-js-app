import {beforeEach, describe, expect, it, vi} from 'vitest';

const server = vi.hoisted(() => ({id: 'A', online: true, fail: false}));
vi.mock('@/helpers/swUpdate', () => ({
    isOnline: () => server.online,
    isNewBuild: (remoteId) => remoteId !== 'A',
    fetchVersion: async () => {
        if (server.fail) throw new Error('нет сети');
        return {id: server.id};
    },
}));

import {checkUpdateNotice, updateNotice} from '@/helpers/updateNotice';

describe('пометка о новой версии в меню', () => {
    beforeEach(() => {
        Object.assign(server, {id: 'A', online: true, fail: false});
        updateNotice.available = false;
    });
    it('появляется, когда на сайте другая сборка, и гаснет, когда она та же', async () => {
        server.id = 'B';
        await checkUpdateNotice();
        expect(updateNotice.available).toBe(true);
        server.id = 'A';
        await checkUpdateNotice();
        expect(updateNotice.available).toBe(false);
    });
    it('без сети и при ошибке сервера остаётся как была', async () => {
        updateNotice.available = true;
        server.online = false;
        await checkUpdateNotice();
        Object.assign(server, {online: true, fail: true});
        await checkUpdateNotice();
        expect(updateNotice.available).toBe(true);
    });
});
