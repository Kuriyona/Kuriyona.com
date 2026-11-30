<script setup lang="ts">
const config = useAppConfig();
const { t } = useI18n();
const open = ref(false);
const panelId = useId();

const nameOf = (game: { name?: string; i18nKey?: string }) =>
  game.name ?? (game.i18nKey ? t(game.i18nKey) : '');
</script>

<template>
  <div class="relative">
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
    <div v-show="open" :id="panelId" class="games-overlay">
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

<style scoped>
/* 展开区无缝续接所在卡片：绝对定位脱离文档流，沿用当前表面的底色与描边，
   左右外扩抵消卡片内边距，只补左右下三边，看起来就是原卡片向下延长。 */
.games-overlay {
  position: absolute;
  inset-inline: calc(-1rem - 1px);
  top: 100%;
  z-index: 20;
  padding: 0.75rem 1rem 1rem;
  border-radius: 0 0 0.75rem 0.75rem;
  background-color: var(--card-bg, var(--color-card-1-bg));
  border: 1px solid var(--card-border, var(--color-card-1-border));
  border-top: 0;
  box-shadow: var(--shadow-floating);
  /* 顶部阴影会把接缝画出来，裁掉上边、只留下左右下三面的投影 */
  clip-path: inset(0 -100px -100px -100px);
}

/* 竖屏/单列布局（与首页左右分栏的断点一致）：不浮层，按普通块正常延长卡片 */
@media (width < 64rem) {
  .games-overlay {
    position: static;
    margin-top: 1rem;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    clip-path: none;
  }
}
</style>
