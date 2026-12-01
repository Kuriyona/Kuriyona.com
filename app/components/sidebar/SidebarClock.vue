<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs';

// 语言参与依赖：切换语言后星期名要跟着变（dayjs 的 locale 由 app.vue 的 setDayjsLocale 维护）
const { locale } = useI18n();

// 时间只可能在客户端推进：SSR / 预渲染先渲染占位符，onMounted 后再赋值，
// 服务端产物与客户端首帧一致，不会触发 hydration 不匹配。
const now = ref<Dayjs | null>(null);
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  now.value = dayjs();
  timer = setInterval(() => {
    now.value = dayjs();
  }, 1000);
});

onUnmounted(() => clearInterval(timer));

const clock = computed(() => {
  void locale.value;
  if (!now.value) return null;
  return {
    time: now.value.format('HH:mm:ss'),
    date: now.value.format('YYYY-MM-DD dddd'),
  };
});

// 日 / 周 / 月 / 年 已过比例；无数据时保留四条空槽，避免水合后卡片高度跳动
const progress = computed(() => {
  const entries = [
    ['day', 'sidebar.clock.day'],
    ['week', 'sidebar.clock.week'],
    ['month', 'sidebar.clock.month'],
    ['year', 'sidebar.clock.year'],
  ] as const;
  return entries.map(([unit, label]) => {
    if (!now.value) return { key: unit, label, percent: 0 };
    const start = now.value.startOf(unit);
    const elapsed = now.value.diff(start) / start.add(1, unit).diff(start);
    return { key: unit, label, percent: Math.min(100, Math.max(0, elapsed * 100)) };
  });
});
</script>

<template>
  <KCard>
    <div class="flex items-center gap-3 py-1">
      <ClockDial class="size-16 shrink-0 text-(--color-text-1)" />
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <div class="flex flex-col">
          <p class="font-mono text-lg leading-tight tabular-nums">
            {{ clock?.time ?? '--:--:--' }}
          </p>
          <p class="truncate text-xs text-(--color-text-3)">{{ clock?.date || '----------' }}</p>
        </div>
        <div class="flex flex-col gap-1.5">
          <div v-for="item in progress" :key="item.key" class="flex items-center gap-1.5">
            <span class="w-3 shrink-0 text-[10px] leading-none text-(--color-text-3)">
              {{ $t(item.label) }}
            </span>
            <span
              class="relative h-0.5 flex-1 overflow-hidden rounded-full bg-(--color-line-strong)">
              <span
                class="absolute inset-y-0 left-0 rounded-full bg-(--color-theme)"
                :style="{ width: `${item.percent}%` }" />
            </span>
          </div>
        </div>
      </div>
    </div>
  </KCard>
</template>
