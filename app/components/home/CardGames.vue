<script setup lang="ts">
const config = useAppConfig();
const { t } = useI18n();
const open = ref(false);
const panelId = useId();

const nameOf = (game: { name?: string; i18nKey?: string }) =>
  game.name ?? (game.i18nKey ? t(game.i18nKey) : '');
</script>

<template>
  <div>
    <h2 class="text-lg font-bold">
      <button
        type="button"
        class="inline-flex items-center gap-1"
        :aria-expanded="open"
        :aria-controls="panelId"
        @click="open = !open">
        <span>{{ $t('global.more') }}</span>
        <KIcon
          :name="
            open ? 'material-symbols:keyboard-arrow-up' : 'material-symbols:keyboard-arrow-down'
          "
          class="text-xl text-(--color-text-3)" />
      </button>
    </h2>
    <div v-show="open" :id="panelId" class="mt-4">
      <h3 class="mb-3 text-base font-bold">{{ $t('about.games.title') }}</h3>
      <div class="flex flex-wrap items-center gap-2">
        <a
          v-for="game in config.games"
          :key="game.img"
          :href="game.link"
          target="_blank"
          rel="noopener noreferrer"
          class="k-interactive flex flex-col items-center gap-1 rounded-md">
          <img :src="game.img" :alt="nameOf(game)" class="h-12 w-auto rounded-md" loading="lazy" />
          <span class="text-xs text-(--color-text-3)">{{ nameOf(game) }}</span>
        </a>
      </div>
    </div>
  </div>
</template>
