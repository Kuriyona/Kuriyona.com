<script setup lang="ts">
import type { StatusAppUsage } from '@/types/status-neko';

const props = defineProps<{ apps: StatusAppUsage[]; now: number }>();
const { t } = useI18n();
</script>

<template>
  <ul class="flex max-h-48 flex-col gap-3 overflow-y-auto pr-1">
    <li
      v-for="app in props.apps"
      :key="app.raw"
      class="flex items-center justify-between gap-3 text-sm">
      <div class="flex min-w-0 items-center gap-2">
        <span class="truncate">{{ app.name }}</span>
      </div>
      <span
        class="shrink-0 font-monos text-xs"
        :class="app.current ? 'font-bold text-(--color-theme)' : 'text-(--color-text-2)'">
        {{
          app.current
            ? t('status.device.usage.current')
            : formatRelativeTime(app.lastUsedAt, props.now)
        }}
      </span>
    </li>
  </ul>
</template>
