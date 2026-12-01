<script setup lang="ts">
// `hero`：页面首个块是 hero（最低 --hero-height）时打开。
// 两侧保留区据此整体下移到 hero 底部之后一个列间距——不动 sticky，只改它在流里的起点：
// hero 在屏时栏内首卡跟在 hero 下方并与下一块内容齐平，滚过之后照常在顶栏下吸顶，无需滚动监听。
// `footer`：默认在正文列底部渲染 AppFooter；管理端等页面可关闭。
withDefaults(defineProps<{ hero?: boolean; footer?: boolean }>(), {
  footer: true,
});
</script>

<template>
  <div class="flex justify-center mt-(--app-bar-height)">
    <!-- 两侧保留区：视口够宽（reserve: 断点）才出现的独立栏位，内容由命名插槽填充。
         右侧即使没内容也保留同等宽度，正文列才始终居中；左侧只放页面自己的内容（目前只有文章页目录，
         音乐播放器不再放这里，音乐入口统一在顶栏胶囊 / 窄屏抽屉里）。
         两栏的 hero 偏移写法必须一致（见上），否则一栏会压在 hero 上。 -->
    <!-- Pagefind 不渲染 CSS：aside 只是视觉隐藏，SSR 里始终在 data-pagefind-body 内。
         保留区（时钟 / 导航 / 最近文章 / reserve-* 插槽）全部不参与索引。 -->
    <aside
      class="reserve hidden reserve:block pr-4"
      :class="hero ? 'mt-(--reserve-hero-offset)' : ''"
      data-pagefind-ignore="all">
      <div class="flex flex-col gap-4">
        <slot name="reserve-left" />
      </div>
    </aside>
    <div class="w-(--content-width) max-w-full mt-16 px-4 pb-16">
      <div class="flex flex-col gap-4">
        <slot />
      </div>
      <AppFooter v-if="footer" class="mt-16" />
    </div>
    <aside
      class="reserve hidden reserve:block pl-4"
      :class="hero ? 'mt-(--reserve-hero-offset)' : ''"
      data-pagefind-ignore="all">
      <div class="flex flex-col gap-4">
        <!-- 默认小组件（时钟 / 站点导航 / 当前语言最近文章），页面可用 reserve-right 追加内容 -->
        <ReserveClock />
        <ReserveNav />
        <ReserveArticles />
        <slot name="reserve-right" />
      </div>
    </aside>
  </div>
</template>

<style scoped>
/* 保留区：贴住顶栏的固定栏位（sticky，所以不随页面滚动）。
   最大高度 = 视口高度 - 菜单栏高度，内容超长时在栏内滚动；平时按内容高度收缩，不撑高页面。
   padding-top 与正文列首个子元素的起点对齐（正文列 mt-16 = 4rem），
   这样栏内卡片与正文首卡齐平；hero 页再用 mt-(--reserve-hero-offset) 下移到 hero 之后。 */
.reserve {
  flex: none;
  position: sticky;
  top: var(--app-bar-height);
  align-self: flex-start;
  width: var(--reserve-width);
  height: auto;
  max-height: calc(100dvh - var(--app-bar-height));
  overflow-y: auto;
  padding-top: 4rem;
}
</style>
