<template>
  <div class="default-page default-page-center text-center">
    <img src="@/assets/images/logo.png" alt="" class="about-logo">
    <h3>{{ $t('app.name') }}</h3>
    <div class="about-text">{{ $t('app.description') }}</div>

    <!-- Только версия: в приложениях из заготовки она поднимается сама при каждой сборке APK/iOS и выкладке
         (их scripts/bump-version.mjs) и однозначно определяет сборку. Время сборки — только в отчётах об ошибках
         (native/device.js) -->
    <p class="mt-4">
      <span class="text-secondary">{{ $t('about.version') }}:</span> {{ version }}
    </p>
    <!-- Сайт автора — во внешнем браузере (support/distribution.js) -->
    <p class="about-made">{{ madeBy[0] }}<a :href="siteUrl" target="_blank" rel="noopener" @click.prevent="openDeveloperSite">theZMI</a>{{ madeBy[1] }}</p>

    <div v-if="showUpdateCheck" class="mt-4">
      <check-updates-page hide-version />
    </div>
  </div>
</template>

<script>
import {DEVELOPER_SITE_URL, openExternalLink} from '@/support/distribution';
import {FEATURES} from '@/config/features';
import {CURRENT_VERSION} from '@/native/appUpdates';
import CheckUpdatesPage from '@/components/CheckUpdatesPage.vue';

export default {
  name: 'AboutPage',
  components: {CheckUpdatesPage},
  data() {
    return {
      version: CURRENT_VERSION,
      siteUrl: DEVELOPER_SITE_URL,
      showUpdateCheck: FEATURES.appUpdates,
    }
  },
  computed: {
    // Имя — ссылка, поэтому строка нужна по частям: до имени и после (порядок слов зависит от языка)
    madeBy() {
      return this.$t('about.madeBy', {name: '|'}).split('|');
    },
  },
  methods: {
    openDeveloperSite() {
      openExternalLink(DEVELOPER_SITE_URL);
    },
  },
};
</script>

<style lang="scss" scoped>
@import "@/styles/scss/my-vars.scss";

.about-logo {
  width: 96px;
  height: 96px;
  object-fit: contain;
  margin-top: 3rem;
  margin-bottom: 1.5rem;
  border: 1px solid rgba(var(--app-fg-rgb), 0.1);
  border-radius: 23px;
  box-shadow: 0 0 50px rgba(var(--app-fg-rgb), 0.2);
  background: var(--app-bg);
}

h3 {
  font-size: 24px;
}

.about-text {
  max-width: 420px;
  margin: 0.75rem auto 1rem auto;
  padding: 6px 12px;
  border-radius: 12px;
  background-color: $site-glass-bg;
  border: $site-glass-border;
  box-shadow: $site-glass-shadow;
  backdrop-filter: $site-glass-blur;
  line-height: 1.5;
  opacity: 0.9;
}

// «Сделано theZMI»: серый текст, само имя — цвета темы и ссылка на сайт автора (thezmi.pro)
#app .about-made {
  margin: 12px 0 0;
  font-size: 17px;
  color: rgba(var(--app-fg-rgb, 255, 255, 255), 0.6);

  a {
    padding: 6px 2px; // удобнее попасть пальцем
    color: var(--app-fg, #FFF);
    text-decoration: none;

    &:hover, &:focus-visible {
      text-decoration: underline;
    }
  }
}
</style>
