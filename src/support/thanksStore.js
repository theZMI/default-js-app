// «Сказать спасибо» через магазин (сборки google-play, app-store, mac-app-store — support/distribution.js):
// расходуемые покупки THANKS_PACKS через cordova-plugin-purchase. Сервер не нужен: покупка ничего
// не выдаёт, после «оплачено» сразу finish(). Товары с этими id надо завести в Play Console
// и App Store Connect. Без плагина или без цен в магазине страница показывает «Скоро появится».
import {reactive} from 'vue';
import {thanksMode, DISTRIBUTION} from './distribution';

export const THANKS_PACKS = ['tea', 'pie', 'feast'].map(name => ({id: 'thanks_' + name, name}));
export const purchases = reactive({prices: {}, busy: '', notice: '', ready: false});
export const priceOf = id => purchases.prices[id] || '—';

let platform;
let store;
let starting;

function refresh() {
    const prices = {};
    for (const {id} of THANKS_PACKS) {
        const product = store.get(id, platform);
        if (product?.canPurchase && product.getOffer()) prices[id] = product.pricing?.price;
    }
    purchases.prices = prices;
}

async function start() {
    if (thanksMode() !== 'store') return;
    const plugin = window.CdvPurchase;
    if (!plugin?.store) return;
    store = plugin.store;
    // iOS и Mac App Store — магазин Apple, Android — Google Play
    const apple = window.cordova?.platformId === 'ios' || DISTRIBUTION === 'mac-app-store';
    platform = apple ? plugin.Platform.APPLE_APPSTORE : plugin.Platform.GOOGLE_PLAY;
    store.register(THANKS_PACKS.map(({id}) => ({id, platform, type: plugin.ProductType.CONSUMABLE})));
    // Оплата, прерванная закрытием приложения, тоже придёт сюда при следующем запуске
    store.when().productUpdated(refresh).approved(async tx => {
        const id = tx.products?.[0]?.id;
        if (!THANKS_PACKS.some(pack => pack.id === id)) return;
        try {
            await tx.finish();
            purchases.notice = 'done';
        } catch {
            purchases.notice = 'error';
        } finally {
            if (purchases.busy === id) purchases.busy = '';
            refresh();
        }
    });
    await store.initialize([platform]);
    refresh();
}

export function initPurchases() {
    if (!starting) {
        starting = start().catch(() => { purchases.notice = 'error'; })
            .finally(() => { purchases.ready = true; });
    }
    return starting;
}

export async function buyThanks(id) {
    if (purchases.busy || !purchases.prices[id]) return;
    const offer = store.get(id, platform)?.getOffer();
    if (!offer) return refresh();
    purchases.busy = id;
    purchases.notice = '';
    try {
        const error = await offer.order();
        if (!error) return; // завершение обрабатывает approved
        if (error.code !== window.CdvPurchase.ErrorCode.PAYMENT_CANCELLED) purchases.notice = 'error';
    } catch {
        purchases.notice = 'error';
    }
    purchases.busy = '';
}

// Магазинные сборки: подключаемся сразу при запуске, чтобы довести незакрытые покупки
if (typeof window !== 'undefined' && window.cordova) document.addEventListener('deviceready', initPurchases, {once: true});
