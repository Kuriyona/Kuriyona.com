<script setup lang="ts">
// `hero`：页面首个块是 hero（最低 --hero-height）时打开。
// 右侧边栏据此整体下移到 hero 底部之后一个列间距——不动 sticky，只改它在流里的起点：
// hero 在屏时栏内首卡跟在 hero 下方并与下一块内容齐平，滚过之后照常在顶栏下吸顶，无需滚动监听。
// `footer`：默认在正文列底部渲染 AppFooter；管理端等页面可关闭。
withDefaults(defineProps<{ hero?: boolean; footer?: boolean }>(), {
  footer: true,
});
</script>

<template>
  <div class="flex justify-center mt-(--app-bar-height)">
    <!-- 左侧压缩区：只在边栏出现时参与布局。视口够宽时与右侧边栏等分剩余空间，正文绝对居中；
         不够宽时被边栏最小宽度挤到 0，正文整体右移。 -->
    <div class="hidden min-w-0 flex-1 sidebar:block" aria-hidden="true" />
    <div class="w-(--content-width) max-w-full px-4 pb-16 mt-16">
      <div class="flex flex-col gap-4">
        <slot />
      </div>
      <AppFooter v-if="footer" class="mt-16" />
    </div>
    <!-- 右侧边栏：视口放得下「正文 + 间距 + 边栏」才出现。
         页面用 `sidebar` 插槽放目录等内容，默认时钟 / 站点导航跟在后面。
         Pagefind 不渲染 CSS：aside 只是视觉隐藏，SSR 里始终在 data-pagefind-body 内。 -->
    <aside
      class="sidebar hidden sidebar:block"
      :class="hero ? 'mt-(--sidebar-hero-offset)' : ''"
      data-pagefind-ignore="all">
      <div class="flex w-(--sidebar-width) flex-col gap-4">
        <slot name="sidebar" />
        <SidebarClock />
        <SidebarNav />
      </div>
    </aside>
  </div>
</template>

<style scoped>
/* 右侧边栏：贴住顶栏的固定栏位（sticky，所以不随页面滚动），宽度按内容收缩（flex-grow 只吃留白，
   不撑开栏内卡片）。最大高度 = 视口高度 - 菜单栏高度，内容超长时在栏内滚动。
   padding-top 与正文列首个子元素的起点对齐（正文列 mt-16 = 4rem），
   这样栏内卡片与正文首卡齐平；hero 页再用 mt-(--sidebar-hero-offset) 下移到 hero 之后。
   最小宽度 = 边栏 + 左右各 16px（右侧留白防止边栏贴住视口边缘），保证边栏始终占住正文右侧。
   正文绝对居中的条件：左右两个 flex 分区都至少能分到「边栏 + 左右留白」（见 base.css 注释）。 */
.sidebar {
  position: sticky;
  top: var(--app-bar-height);
  align-self: flex-start;
  flex: 1 1 0;
  min-width: calc(var(--sidebar-width) + 32px);
  height: auto;
  max-height: calc(100dvh - var(--app-bar-height));
  overflow-y: auto;
  padding: 4rem 0 0 16px;
}
</style>
