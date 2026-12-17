<template>
  <!-- «Сказать спасибо» (меню «Дополнительно», FEATURES.thanks): добровольная поддержка автора,
       ничего в приложении не открывает. Чем платить — по типу сборки (support/distribution.js):
         'store'    — Google Play / App Store / Mac App Store: три карточки с ценами (support/thanksStore.js);
         'transfer' — веб, APK с сайта, Windows/Linux/macOS: кружка чая и две кнопки одной ширины —
                      ссылка Сбера и номер телефона для СБП (нажатие копирует). -->
  <div class="default-page default-page-center text-center thanks-page">
    <h1 class="page-title">{{ $t('menu.thanks') }}</h1>
    <p class="thanks-hint">{{ $t(mode === 'transfer' ? 'thanks.hintTransfer' : 'thanks.hint') }}</p>

    <ul v-if="mode === 'store'" class="thanks-packs">
      <li v-for="pack in packs" :key="pack.id" class="thanks-pack">
        <span class="thanks-pack-art"><img :src="art[pack.name]" alt="" draggable="false"></span>
        <b class="thanks-pack-name">{{ $t('thanks.' + pack.name) }}</b>
        <button type="button" class="btn btn-primary rounded-pill thanks-buy" :disabled="!!purchases.busy || !purchases.prices[pack.id]" @click="buy(pack.id)">
          <span v-if="purchases.busy === pack.id" class="spinner-border spinner-border-sm" aria-hidden="true"></span>
          <span v-else>{{ priceOf(pack.id) }}</span>
        </button>
      </li>
    </ul>

    <template v-else>
      <img :src="art.tea" alt="" class="thanks-tea" draggable="false">
      <button type="button" class="btn btn-success rounded-pill btn-min-width thanks-btn" @click="openTransfer">
        <!-- Упрощённый знак Сбера: кольцо с галочкой (свой рисунок, без внешних файлов) -->
        <svg class="thanks-logo" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21.2 7.6A10 10 0 1 1 18.4 4.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
          <path d="M7 11.2l4 3.6 9.6-8.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>{{ $t('thanks.sber') }}</span>
      </button>
      <div class="thanks-or">{{ $t('thanks.orPhone') }}</div>
      <button type="button" class="btn btn-outline-primary rounded-pill btn-min-width thanks-btn" :aria-label="copied ? $t('thanks.copied') : phone" @click="copy">
        <span class="thanks-phone">{{ phone }}</span>
        <i class="bi" :class="copied ? 'bi-check-lg' : 'bi-copy'" aria-hidden="true"></i>
      </button>
    </template>

    <p v-if="notice" class="thanks-notice" :class="'is-' + notice" role="status">{{ $t('thanks.' + notice) }}</p>
  </div>
</template>

<script>
import {thanksMode, openTransfer, copyTransferPhone, TRANSFER_PHONE} from '@/support/distribution';
import {THANKS_PACKS, purchases, initPurchases, buyThanks, priceOf} from '@/support/thanksStore';
import tea from '@/assets/images/thanks/thanks-tea.webp';
import pie from '@/assets/images/thanks/thanks-pie.webp';
import feast from '@/assets/images/thanks/thanks-feast.webp';

export default {
  name: 'ThanksPage',
  data() {
    return {
      mode: thanksMode(),
      packs: THANKS_PACKS,
      art: {tea, pie, feast},
      purchases,
      phone: TRANSFER_PHONE,
      copied: false,
    };
  },
  computed: {
    notice() {
      if (this.mode === 'transfer') return '';
      // Магазин опрошен, а цен нет (браузер, товары ещё не заведены) — «скоро появится»
      return purchases.notice || (purchases.ready && !Object.values(purchases.prices).some(Boolean) ? 'soon' : '');
    },
  },
  mounted() {
    purchases.notice = '';
    if (this.mode === 'store') initPurchases();
  },
  beforeUnmount() {
    clearTimeout(this.copiedTimer);
  },
  methods: {
    priceOf,
    buy(id) {
      return buyThanks(id);
    },
    openTransfer,
    async copy() {
      this.copied = await copyTransferPhone();
      clearTimeout(this.copiedTimer);
      if (this.copied) this.copiedTimer = setTimeout(() => { this.copied = false; }, 2500);
    },
  },
};
</script>

<style lang="scss" scoped>
@import "@/styles/scss/my-vars.scss";

.thanks-page {
  max-width: 480px;
  margin: 0 auto;
}

// Текст — в стеклянной плашке, как описание на «О приложении»; перенос строки — из перевода (\n)
.thanks-hint {
  margin: 0 0 1.5rem;
  padding: 12px 16px;
  border-radius: 12px;
  background-color: $site-glass-bg;
  border: $site-glass-border;
  box-shadow: $site-glass-shadow;
  line-height: 1.5;
  white-space: pre-line;
}

.thanks-packs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.thanks-pack {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 8px 12px;
  border-radius: 12px;
  background: rgba(var(--app-fg-rgb), 0.05);
  border: 1px solid rgba(var(--app-fg-rgb), 0.05);
}

.thanks-pack-art {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 80px;

  img {
    display: block;
    max-width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: center bottom;
    user-select: none;
    pointer-events: none;
  }
}

.thanks-pack-name {
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.2;
  min-height: 2.4em; // две строки — кнопки в ряду на одной высоте
  display: flex;
  align-items: center;
}

.thanks-buy {
  align-self: stretch;
  min-height: 40px;
  margin-top: 8px;
  padding-left: 6px;
  padding-right: 6px;
  font-variant-numeric: tabular-nums;
}

.thanks-tea {
  display: block;
  width: 120px;
  height: 120px;
  object-fit: contain;
  margin: 0 auto 1.5rem;
  user-select: none;
  pointer-events: none;
}

// Две кнопки одной ширины, содержимое по центру
.thanks-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 280px;
  max-width: 100%;

  .bi {
    font-size: 18px;
    opacity: 0.7;
  }
}

// Контурная кнопка номера: синие текст и рамка, прозрачный фон — и при наведении
// (#app — перебить общий #app .btn, который красит текст в цвет темы)
#app .thanks-btn.btn-outline-primary {
  color: var(--bs-primary);
  border-color: var(--bs-primary);
  background-color: transparent;
  text-shadow: none;

  &:hover, &:focus-visible, &:active {
    background-color: rgba(var(--bs-primary-rgb), 0.12);
  }
}

.thanks-logo {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
}

// одинаковые отступы до кнопок сверху и снизу
.thanks-or {
  margin: 0.75rem 0;
  font-size: 14px;
  color: rgba(var(--app-fg-rgb), 0.55);
}

.thanks-phone {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.thanks-notice {
  margin: 1rem 0 0;
  font-weight: 700;

  &.is-done {
    color: #4CD964;
  }

  &.is-error {
    color: #FF6B6B;
  }
}
</style>
