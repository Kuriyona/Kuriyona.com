<script setup lang="ts">
import { adminNav } from '~/data/adminNav';
import { useSearch } from '~/composables/useSearch';
const menuOpen = ref(false);

// 顶栏左侧只渲染面包屑：站名 / 一级 / 二级…（页面正文里不放返回按钮，见 AGENTS.md）。
// 层级来自路径段（去掉语言前缀），每级文案按 `<各段以 . 连接>.title` 查 i18n：
// `/blog` → `blog.title`、`/ask-box/ask` → `ask-box.ask.title`。
// 文章详情页末级用文章标题（页面异步写进 useAppBar）；查不到的路径（404）只显示站名。
const route = useRoute();
const { t, te } = useI18n();
const localePath = useLocalePath();
const { article } = useAppBar();
const isArticleRoute = computed(() => String(route.name ?? '').startsWith('blog-slug'));

/** 去掉语言前缀后的路径段（`prefix_except_default`：默认语言无前缀，其余是 `/en/...`） */
const segments = computed(() => {
  const home = localePath('/');
  const rest =
    home !== '/' && route.path.startsWith(home) ? route.path.slice(home.length) : route.path;
  return rest.split('/').filter(Boolean);
});

interface Crumb {
  to: string;
  label: string;
}

const crumbs = computed<Crumb[]>(() =>
  segments.value.flatMap((_, index) => {
    const segs = segments.value.slice(0, index + 1);
    const path = `/${segs.join('/')}`;
    const isLast = index === segments.value.length - 1;
    const key = `${segs.join('.')}.title`;
    // 文章标题来自异步数据（SSR 拿不到），先用不换行空格占位避免布局跳动；其余页面按路径约定查 i18n
    const label =
      isLast && isArticleRoute.value ? article.value?.title || '\u00A0' : te(key) ? t(key) : '';
    // 管理端没有 i18n key，文案与侧栏共用 adminNav；管理端只有 /admin 一个路由（tab 在 query 里），取首项标题
    const text = label || (segs[0] === 'admin' ? adminNav[0]?.label : '') || '';
    return text ? [{ to: path, label: text }] : [];
  }),
);
/** 面包屑行只放祖先级，末级（当前页）单独作为大字标题 */
const ancestors = computed(() => crumbs.value.slice(0, -1));
const currentCrumb = computed(() => crumbs.value.at(-1));
const hydrated = ref(false);
// 顶栏目录按钮（边栏隐藏时；宽屏的目录在右侧边栏）与展开的面板
const tocOpen = ref(false);
const tocMenuEl = useTemplateRef<HTMLElement>('tocMenuEl');

function onPointerdown(e: PointerEvent) {
  if (!tocMenuEl.value?.contains(e.target as Node)) tocOpen.value = false;
}

// 换文章 / 离开文章页时收起面板
watch(
  () => route.fullPath,
  () => (tocOpen.value = false),
);

const search = useSearch();

onMounted(() => {
  hydrated.value = true;
  function globalKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      search.toggle();
    }
  }
  document.addEventListener('keydown', globalKeydown);
  document.addEventListener('pointerdown', onPointerdown);
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', globalKeydown);
    document.removeEventListener('pointerdown', onPointerdown);
  });
});
</script>

<template>
  <div class="k-surface k-glass-bar fixed w-screen top-0 z-100 flex justify-center">
    <!-- 与 AppPage 相同的版式：左压缩区 + 内容列 + 虚拟边栏。
         虚拟边栏只占位不渲染，让顶栏的 800px 内容列与正文列在任意视口下左右对齐。 -->
    <div class="hidden min-w-0 flex-1 sidebar:block" aria-hidden="true" />
    <div class="w-(--content-width) max-w-screen *:font-monos">
      <div class="relative min-h-12 py-2 px-4 flex justify-between items-center gap-3 rounded-xl">
        <!-- 左侧：非首页「面包屑（祖先级） + 大字标题」两行；首页只显示站名 -->
        <div v-if="currentCrumb" class="flex min-w-0 flex-1 flex-col justify-center">
          <nav
            class="flex min-w-0 items-center gap-1.5 text-xs leading-tight text-(--color-text-2)"
            :aria-label="$t('global.breadcrumb')">
            <NuxtLinkLocale to="/" class="shrink-0 hover:text-(--color-text-1) hover:underline">
              Kuriyona's Space
            </NuxtLinkLocale>
            <template v-for="crumb in ancestors" :key="crumb.to">
              <span class="shrink-0 text-(--color-text-3)" aria-hidden="true">/</span>
              <NuxtLinkLocale
                :to="crumb.to"
                class="shrink-0 hover:text-(--color-text-1) hover:underline">
                {{ crumb.label }}
              </NuxtLinkLocale>
            </template>
          </nav>
          <span class="truncate text-lg leading-tight font-bold">{{ currentCrumb.label }}</span>
        </div>
        <NuxtLinkLocale v-else to="/">
          <span class="hover:underline">Kuriyona's Space</span>
        </NuxtLinkLocale>
        <div id="actions" class="flex items-center gap-2">
          <!-- 文章页：目录按钮（边栏隐藏时才出现，宽屏目录在右侧边栏里），与右侧操作组用竖线分隔 -->
          <template v-if="hydrated && isArticleRoute && article?.toc?.length">
            <div ref="tocMenuEl" class="relative sidebar:hidden">
              <KIconButton
                icon="material-symbols:toc"
                :label="$t('blog.toc')"
                @click="tocOpen = !tocOpen" />
              <Transition name="toc-panel">
                <KSurface
                  v-if="tocOpen"
                  level="3"
                  class="absolute top-full right-0 z-10 mt-2 max-h-[60vh] w-64 overflow-y-auto rounded-xl p-3">
                  <BlogToc
                    :items="article.toc"
                    :active="article.active"
                    @navigate="tocOpen = false" />
                </KSurface>
              </Transition>
            </div>
            <KDivider vertical class="sidebar:hidden" />
          </template>
          <!-- 搜索在 <md 收进 AppMenu（同一个「更多」按钮），见 AppMenu.vue 的 narrow 区块。
               插槽/页面级按钮（文章目录）不合并，窄屏照旧单独显示。 -->
          <KIconButton
            icon="material-symbols:search"
            class="max-md:hidden"
            @click="search.toggle()" />
          <!-- 「更多」按钮只画菜单图标：语言切换在抽屉里（进抽屉后再选），不在按钮上预告 -->
          <KButton round :aria-label="$t('global.more')" @click="menuOpen = true">
            <KIcon name="material-symbols:menu" class="text-lg" />
          </KButton>
        </div>
      </div>
    </div>
    <div class="app-bar-sidebar-mirror hidden sidebar:block" aria-hidden="true" />
  </div>
  <AppMenu v-model="menuOpen" />
  <SearchModal />
</template>

<style scoped>
/* 虚拟边栏：宽度规则必须与 AppPage 的 .sidebar 保持一致（flex 分区 + 同一下限），
   否则顶栏内容列会和正文列错位。 */
.app-bar-sidebar-mirror {
  flex: 1 1 0;
  min-width: calc(var(--sidebar-width) + 32px);
}

.toc-panel-enter-active,
.toc-panel-leave-active {
  transition: opacity 0.25s ease;
}

.toc-panel-enter-from,
.toc-panel-leave-to {
  opacity: 0;
}
</style>
