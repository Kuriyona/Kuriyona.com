<script setup lang="ts">
import type { NuxtError } from '#app';
import { useSearch } from '~/composables/useSearch';
import { fontStyleLinks } from '~/utils/fontLinks';

// 错误页是 Nuxt 的独立入口：它替换 app.vue 渲染，所以字体、<html lang>、noindex、SearchModal
// 都得在这里自己挂一遍，不能用 app.vue 里已有的那些。
const props = defineProps<{ error: NuxtError }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const s = useSearch();

const status = computed(() => props.error.status ?? props.error.statusCode ?? 404);
const isNotFound = computed(() => status.value === 404);
const statusText = computed(() => (isNotFound.value ? 'Not Found' : 'Internal Error'));
const hint = computed(() => t(isNotFound.value ? 'not-found.hint' : 'not-found.error'));

// 只留前四张导航卡：两列栅格正好两行
const nav = useNav();
const navEntries = computed(() => nav.value.slice(0, 4));

// 静态 404.html 与请求路径无关，真实路径只能在客户端读；服务端先渲染占位符
const path = ref('/…');
onMounted(() => {
  path.value = window.location.pathname + window.location.search;
});

// 错误态下 NuxtPage 不再挂载，普通 <NuxtLink> 不会离开错误页，必须走 clearError
const go = (to: string) => clearError({ redirect: localePath(to) });

// 这个页面没有 AppBar，Ctrl+K 得自己接
const onGlobalKeydown = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    s.open();
  }
};
onMounted(() => window.addEventListener('keydown', onGlobalKeydown));
onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown));

useHead(
  computed(() => ({
    htmlAttrs: { lang: locale.value },
    title: `${t('global.not-found')} - Kuriyona' Space`,
    // 404.html 被任意未知路径复用，别让搜索引擎收录
    meta: [{ name: 'robots', content: 'noindex' }],
    link: fontStyleLinks(locale.value),
  })),
);
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
    <AppBackground />
    <div class="relative flex w-full max-w-xl flex-col gap-4">
      <h1 class="sr-only">{{ $t('global.not-found') }}</h1>

      <!-- 终端窗口：标题栏 + 一次失败的请求 -->
      <KSurface :level="2" class="overflow-hidden font-monos">
        <div
          class="flex items-center gap-3 border-b border-(--color-line) px-4 py-2.5 text-xs text-(--color-text-4)">
          <span class="flex shrink-0 gap-1.5" aria-hidden="true">
            <span class="size-2 rounded-full bg-(--color-text-4)/40" />
            <span class="size-2 rounded-full bg-(--color-text-4)/25" />
            <span class="size-2 rounded-full bg-(--color-text-4)/15" />
          </span>
          <span class="truncate">kuriyona.com</span>
          <span
            class="ml-auto shrink-0 rounded-full border border-(--color-line-strong) px-2 text-(--color-text-3)"
            >{{ status }}</span
          >
        </div>

        <div class="space-y-1 px-4 py-5 text-sm leading-6">
          <p class="flex min-w-0 items-center gap-1.5">
            <span class="text-(--color-theme)">$</span>
            <span class="text-(--color-text-3)">GET</span>
            <span class="truncate text-(--color-text-1)">{{ path }}</span>
          </p>
          <p class="flex items-center gap-1.5">
            <span class="text-(--color-theme)">{{ status }}</span>
            <span class="text-(--color-text-2)">{{ statusText }}</span>
          </p>
          <p class="pt-3 text-(--color-text-3)">{{ hint }}</p>
          <p aria-hidden="true"><span class="caret" /></p>
        </div>
      </KSurface>

      <!-- 两个真正的出口：搜索 / 回首页 -->
      <div class="flex gap-2">
        <button
          type="button"
          class="k-interactive flex min-w-0 flex-1 items-center gap-2 rounded-md border border-(--color-line-strong) bg-(--color-surface-inset) px-3 py-2 text-left text-sm text-(--color-text-3)"
          @click="s.open()">
          <KIcon name="material-symbols:search" class="shrink-0 text-lg text-(--color-text-4)" />
          <span class="truncate font-monos">{{ $t('not-found.search') }}</span>
          <span class="ml-auto hidden shrink-0 font-monos text-xs text-(--color-text-4) sm:inline"
            >Ctrl K</span
          >
        </button>
        <KButton class="shrink-0" @click="go('/')">
          <span class="inline-flex items-center gap-2 whitespace-nowrap px-1">
            <KIcon name="material-symbols:home" class="text-lg" />
            {{ $t('not-found.home') }}
          </span>
        </KButton>
      </div>

      <div class="flex flex-col gap-2">
        <p class="font-monos text-xs text-(--color-text-4)">{{ $t('not-found.pages') }}</p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            v-for="entry in navEntries"
            :key="entry.to"
            type="button"
            class="text-left"
            @click="go(entry.to)">
            <KCard class="k-interactive flex h-full items-center justify-between gap-3">
              <span class="truncate">{{ entry.title }}</span>
              <KIcon name="material-symbols:arrow-forward" class="shrink-0 text-(--color-text-4)" />
            </KCard>
          </button>
        </div>
      </div>
    </div>

    <!-- 搜索浮层挂在 body 上；这个页面没有 AppBar，得自己挂一份 -->
    <SearchModal />
  </div>
</template>

<style scoped>
/* 终端光标：跳变闪烁，减少动态偏好下保持常亮 */
.caret {
  display: inline-block;
  width: 0.5rem;
  height: 1em;
  vertical-align: text-bottom;
  background-color: var(--color-theme);
  animation: caret-blink 1.1s steps(1, end) infinite;
}

@keyframes caret-blink {
  50% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .caret {
    animation: none;
  }
}
</style>
