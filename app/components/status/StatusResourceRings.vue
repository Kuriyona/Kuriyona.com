<script setup lang="ts">
import type { StatusResource } from '@/types/status-neko';

const props = defineProps<{ resource: StatusResource }>();
const { t } = useI18n();

/** 单个小圆环：viewBox 与描边按 64px 设计，实际尺寸由外层 size 决定 */
const RADIUS = 26;
const STROKE = 6;

const rings = computed(() =>
  [
    { key: 'cpu', label: t('status.device.cpu'), value: props.resource.cpuPct },
    { key: 'memory', label: 'RAM', value: props.resource.memPct },
    { key: 'gpu', label: t('status.device.gpu'), value: props.resource.gpuPct },
  ].map((ring) => ({
    ...ring,
    progress: Math.min(1, Math.max(0, ring.value / 100)),
    display: `${Math.round(ring.value * 10) / 10}%`,
  })),
);

const circumference = 2 * Math.PI * RADIUS;
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-for="ring in rings" :key="ring.key" class="flex flex-col items-center gap-1">
      <div class="relative size-10 shrink-0">
        <svg viewBox="0 0 64 64" class="size-full" aria-hidden="true">
          <g transform="rotate(-90 32 32)">
            <circle
              cx="32"
              cy="32"
              :r="RADIUS"
              fill="none"
              stroke="var(--color-line-strong)"
              :stroke-width="STROKE" />
            <circle
              v-if="ring.progress > 0"
              cx="32"
              cy="32"
              :r="RADIUS"
              fill="none"
              stroke="var(--color-theme)"
              stroke-linecap="round"
              :stroke-width="STROKE"
              :stroke-dasharray="circumference"
              :stroke-dashoffset="circumference * (1 - ring.progress)" />
          </g>
        </svg>
      </div>
      <span class="whitespace-nowrap font-monos text-[0.625rem] text-(--color-text-2)">
        {{ ring.label }} {{ ring.display }}
      </span>
    </div>
  </div>
</template>
