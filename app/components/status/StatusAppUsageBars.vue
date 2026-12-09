<script setup lang="ts">
import type { StatusAppUsage } from '@/types/status-neko';

const props = defineProps<{ apps: StatusAppUsage[] }>();
const { t } = useI18n();

const max = computed(() => Math.max(1, ...props.apps.map((app) => app.sec7d)));
const width = (value: number) => `${(value / max.value) * 100}%`;

const formatSpan = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m` : '<1m';
};
</script>

<template>
  <ul class="flex flex-col gap-3">
    <li v-for="app in apps" :key="app.raw" class="flex flex-col gap-1.5">
      <div class="flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="truncate text-sm">{{ app.name }}</span>
          <KBadge v-if="app.current">{{ t('status.device.usage.current') }}</KBadge>
        </div>
        <span class="shrink-0 font-monos text-xs text-(--color-text-2)">
          {{ formatSpan(app.sec7d) }}
        </span>
      </div>
      <div class="relative h-2 overflow-hidden rounded-full bg-(--color-line)">
        <div
          class="absolute inset-y-0 left-0 rounded-full bg-[var(--color-theme)]/30"
          :style="{ width: width(app.sec7d) }" />
        <div
          class="absolute inset-y-0 left-0 rounded-full bg-(--color-theme)"
          :style="{ width: width(app.sec24h) }" />
      </div>
    </li>
  </ul>
</template>
