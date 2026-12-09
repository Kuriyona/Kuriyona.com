<script setup lang="ts">
import type { StatusScreenUsage } from '@/types/status-neko';

const props = defineProps<{ items: StatusScreenUsage[] }>();

const max = computed(() => Math.max(1, ...props.items.map((item) => item.screenOnSec)));
const height = (value: number) => `${Math.max(2, (value / max.value) * 100)}%`;
const hours = (value: number) =>
  value < 3600 ? `${Math.round(value / 60)}m` : `${Math.round(value / 3600)}h`;
</script>

<template>
  <div class="flex items-end gap-2">
    <div
      v-for="item in items"
      :key="item.date"
      class="flex min-w-0 flex-1 flex-col items-center gap-1"
      :title="`${item.date} · ${hours(item.screenOnSec)}`">
      <span class="font-monos text-[10px] text-(--color-text-3)">{{
        hours(item.screenOnSec)
      }}</span>
      <div class="flex h-24 w-full items-end rounded-sm bg-(--color-line)">
        <div
          class="w-full rounded-t-sm bg-(--color-theme)"
          :style="{ height: item.screenOnSec > 0 ? height(item.screenOnSec) : '0' }" />
      </div>
      <span class="text-[10px] text-(--color-text-3)">{{ item.date.slice(8) }}</span>
    </div>
  </div>
</template>
