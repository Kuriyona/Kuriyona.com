<script setup lang="ts">
import { adminNav } from '~/data/adminNav';

const route = useRoute();

// 与顶栏标题共用同一份条目，改文案只改 app/data/adminNav.ts
// 管理端收口为单路由 /admin，侧栏与顶部菜单切换的是 `?tab=`
const items = adminNav;

const active = computed(() => {
  const value = route.query.tab;
  return typeof value === 'string' && items.some((item) => item.tab === value) ? value : 'home';
});

const selected = ref(active.value);
watch(active, (value) => (selected.value = value));
watch(selected, (value) => {
  if (value !== active.value) navigateTo({ path: '/admin', query: { tab: value } });
});
</script>

<template>
  <AppPage :footer="false">
    <div class="flex flex-col gap-4 lg:flex-row lg:gap-6">
      <!-- 窄屏：顶部菜单切换 tab -->
      <KSelect
        v-model="selected"
        :options="items.map((item) => ({ value: item.tab, label: item.label }))"
        class="lg:hidden"
        aria-label="切换页面" />

      <!-- 宽屏：内容左侧的竖向导航（仍在内容容器内，不额外占宽） -->
      <nav class="hidden shrink-0 flex-col gap-2 self-start lg:sticky lg:top-28 lg:flex lg:w-36">
        <NuxtLink
          v-for="item in items"
          :key="item.tab"
          :to="{ path: '/admin', query: { tab: item.tab } }">
          <KButton
            block
            class="flex! items-center justify-start! gap-2 whitespace-nowrap"
            :class="active === item.tab ? 'text-(--color-theme)! border-(--color-theme)!' : ''">
            <KIcon :name="item.icon" class="text-base" />
            {{ item.label }}
          </KButton>
        </NuxtLink>
      </nav>

      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <slot />
      </div>
    </div>
  </AppPage>
</template>
