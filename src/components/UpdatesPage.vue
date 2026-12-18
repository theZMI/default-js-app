<template>
  <div class="default-page updates-page text-center">

    <!-- APK: скачать и поставить новый файл приложения -->
    <div v-if="isApk" class="updates-body">
      <check-updates-page />
    </div>

    <!-- Сайт и PWA: игра работает из своей сохранённой сборки, новая включается только по кнопке
         (public/service-worker.js, helpers/swUpdate.js) — сломанная выкладка до людей не доходит -->
    <div v-else class="updates-body">
      <div class="updates-inner">
        <!-- Состояние — на карточке: текст цвета темы, цветной только значок -->
        <div class="updates-card" role="status" aria-live="polite">
          <span class="updates-icon" :class="`is-${status.kind}`" aria-hidden="true">
            <span v-if="busy" class="spinner-border"></span>
            <i v-else class="bi" :class="status.icon"></i>
          </span>
          <div class="updates-label">{{ status.label }}</div>
          <p class="updates-version"><span>{{ $t('about.version') }}:</span> {{ version }}</p>
        </div>

        <!-- Пока идёт проверка или скачивание, кнопка остаётся на месте, но не нажимается -->
        <button type="button" class="btn btn-primary btn-lg btn-min-width rounded-pill updates-btn" :disabled="busy" @click="hasUpdates ? applyUpdate() : check()">
          {{ hasUpdates ? $t('updates.apply') : $t('updates.checkAgain') }}
        </button>
      </div>

      <p class="updates-hint">
        {{ $t('updates.troubleHint') }}
        <button type="button" class="updates-reset-link" :disabled="busy" @click="askReset">{{ $t('updates.resetLink') }}</button>
      </p>
    </div>

    <popup-message :visible="confirmVisible" :close="() => confirmVisible = false">
      <h3>{{ $t('updates.resetTitle') }}</h3>
      <p class="updates-confirm-text">{{ $t('updates.resetConfirm') }}</p>
      <button type="button" class="btn btn-danger btn-lg btn-min-width rounded-pill updates-confirm-btn" @click="resetCache">{{ $t('updates.resetYes') }}</button>
    </popup-message>
  </div>
</template>

<script>
import {FEATURES} from '@/config/features';
import {CURRENT_VERSION} from '@/native/appUpdates';
import {BUILD_ID, activateBuild, clearEverything, fetchPrecache, fetchVersion, getState, isOnline, prepareBuild, swSupported} from '@/helpers/swUpdate';
import CheckUpdatesPage from '@/components/CheckUpdatesPage.vue';

export default {
  name: 'UpdatesPage',
  components: {CheckUpdatesPage},
  data() {
    return {
      isApk: FEATURES.appUpdates,
      version: CURRENT_VERSION,
      busy: false,
      busyLabel: '',
      hasUpdates: false,
      error: '',
      confirmVisible: false,
    };
  },
  computed: {
    status() {
      if (this.busy) return {kind: 'busy', label: this.busyLabel};
      if (this.error) return {kind: 'error', icon: 'bi-x-lg', label: this.error};
      if (this.hasUpdates) return {kind: 'new', icon: 'bi-cloud-arrow-down-fill', label: this.$t('updates.available')};
      return {kind: 'ok', icon: 'bi-check-lg', label: this.$t('updates.latest')};
    },
  },
  mounted() {
    if (!this.isApk) this.check();
  },
  methods: {
    async check() {
      this.hasUpdates = false;
      this.error = '';
      if (!swSupported()) {
        this.error = this.$t('updates.errNoSw');
        return;
      }
      if (!isOnline()) {
        this.error = this.$t('updates.errOffline');
        return;
      }
      this.busy = true;
      this.busyLabel = this.$t('updates.checking');
      try {
        const [remote, state] = await Promise.all([fetchVersion(), getState()]);
        if (!state) {
          this.error = this.$t('updates.errState');
        } else if (remote.id && remote.id !== (state.activeBuild || BUILD_ID)) {
          // Первый запуск: сборка ещё сохраняется и activeBuild пуст — сравнили с открытой,
          // иначе последняя версия выглядела бы как новая
          this.hasUpdates = true;
        }
      } catch (e) {
        this.error = this.$t('updates.errCheck');
      } finally {
        this.busy = false;
      }
    },
    async applyUpdate() {
      if (!isOnline()) {
        this.error = this.$t('updates.errOffline');
        return;
      }
      this.busy = true;
      this.busyLabel = this.$t('updates.downloading');
      this.error = '';
      try {
        const [remote, precache] = await Promise.all([fetchVersion(), fetchPrecache()]);
        if (precache.id !== remote.id) {
          this.error = this.$t('updates.errNotReady');
          return;
        }
        await prepareBuild(precache.id, precache.files || []);
        await activateBuild(precache.id);
        location.reload();
      } catch (e) {
        this.error = this.$t('updates.errDownload');
      } finally {
        this.busy = false;
      }
    },
    // Без сети сбрасывать нельзя: файлы удалятся, а скачать их заново будет неоткуда
    askReset() {
      if (!isOnline()) {
        this.error = this.$t('updates.errOffline');
        return;
      }
      this.confirmVisible = true;
    },
    async resetCache() {
      this.confirmVisible = false;
      if (!isOnline()) {
        this.error = this.$t('updates.errOffline');
        return;
      }
      this.busy = true;
      this.busyLabel = this.$t('updates.resetting');
      await clearEverything();
      location.reload();
    },
  },
};
</script>

<style lang="scss" scoped>
@import "@/styles/scss/my-vars.scss";

// Состояние с кнопкой — по центру, подсказка про кэш — у нижнего края страницы.
// Цвета — из темы (theme.scss): страница читается и в светлой, и в тёмной
.updates-page {
  display: flex;
  flex-direction: column;
}

.updates-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 10px;
}

.updates-inner {
  width: 100%;
  max-width: 360px;
  margin: auto;
}

.updates-card {
  padding: 24px 18px 20px;
  border-radius: 12px;
  background-color: $site-glass-bg;
  border: $site-glass-border;
  box-shadow: $site-glass-shadow;
  backdrop-filter: $site-glass-blur;
}

.updates-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  color: #FFF;
  font-size: 34px;
  line-height: 1;

  &.is-busy {
    color: var(--app-fg);
  }

  &.is-ok {
    background: var(--bs-success);
  }

  &.is-new {
    background: var(--bs-primary);
  }

  &.is-error {
    background: var(--bs-danger);
  }
}

.updates-label {
  // Две строки: высота карточки не прыгает, когда короткий текст сменяется длинным
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5em;
  margin-top: 16px;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.25;
}

.updates-version {
  margin: 6px 0 0;
  font-size: 17px;

  span {
    color: rgba(var(--app-fg-rgb), 0.7);
  }
}

.updates-btn {
  max-width: 100%;
  margin-top: 20px;
}

.updates-hint {
  margin: 20px 0 0;
  font-size: 15px;
  line-height: 1.35;
  color: rgba(var(--app-fg-rgb), 0.75);
}

.updates-reset-link {
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
}

.updates-confirm-text {
  max-width: 360px;
  margin: 16px auto 20px;
  font-size: 17px;
  line-height: 1.4;
}

.updates-confirm-btn {
  max-width: 100%;
}
</style>
