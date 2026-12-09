<script setup lang="ts">
import { defineAsyncComponent } from 'vue';

definePageMeta({ layout: 'admin' });

// 六个管理功能合并到单路由 /admin，用 `?tab=` 切换；各 tab 仍按需加载（与原来路由级分包等价）
const tabs = {
  home: defineAsyncComponent(() => import('~/components/admin/AdminHome.vue')),
  r2: defineAsyncComponent(() => import('~/components/admin/AdminR2.vue')),
  'ask-box': defineAsyncComponent(() => import('~/components/admin/AdminAskBox.vue')),
  city: defineAsyncComponent(() => import('~/components/admin/AdminCity.vue')),
  cache: defineAsyncComponent(() => import('~/components/admin/AdminCache.vue')),
  music: defineAsyncComponent(() => import('~/components/admin/AdminMusic.vue')),
  'status-neko': defineAsyncComponent(() => import('~/components/admin/AdminStatusNeko.vue')),
};

const route = useRoute();

// query 只在客户端读到（预渲染时没有 query），因此内容包在 ClientOnly 里避免水合不匹配
const tab = computed((): keyof typeof tabs => {
  const value = route.query.tab;
  return typeof value === 'string' && value in tabs ? (value as keyof typeof tabs) : 'home';
});
</script>

<template>
  <ClientOnly>
    <KeepAlive>
      <component :is="tabs[tab]" />
    </KeepAlive>
  </ClientOnly>
</template>
