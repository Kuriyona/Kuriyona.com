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
        <span>{{ $t('about.games.title') }}</span>
        <KIcon
          name="material-symbols:keyboard-arrow-down"
          class="text-xl text-(--color-text-3) transition-transform duration-300 motion-reduce:transition-none"
          :class="open && 'rotate-180'" />
      </button>
    </h2>
    <div
      :id="panelId"
      :inert="!open"
      class="grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none"
      :class="open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
      <div class="overflow-hidden">
        <div class="flex flex-wrap items-center gap-2 pt-4">
          <a
            v-for="game in config.games"
            :key="game.img"
            :href="game.link"
            target="_blank"
            rel="noopener noreferrer"
            class="k-interactive flex flex-col items-center gap-1 rounded-md">
            <img
              :src="game.img"
              :alt="nameOf(game)"
              class="h-12 w-auto rounded-md"
              loading="lazy" />
            <span class="text-xs text-(--color-text-3)">{{ nameOf(game) }}</span>
          </a>
        </div>
      </div>
    </div>
  </div>
</template>
