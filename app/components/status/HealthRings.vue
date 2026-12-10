<script setup lang="ts">
const props = defineProps<{
  /** 当天步数 */
  steps: number | null;
  /** 当天活动消耗（千卡） */
  calories: number | null;
  /** 当天睡眠时长（秒） */
  sleep: number | null;
}>();

const { t, locale } = useI18n();

const STEPS_GOAL = 3000;
const CALORIES_GOAL = 300;
const SLEEP_GOAL_HOURS = 8;
/** 由内到外的半径，stroke-width 12 时环间留 6px 间隙 */
const RADII = { inner: 48, middle: 66, outer: 84 } as const;
const STROKE_WIDTH = 12;

const formatNumber = (value: number) => Math.round(value).toLocaleString(locale.value);

interface Ring {
  key: string;
  labelKey: string;
  nameKey: string;
  radius: number;
  /** 0–1，超额目标时封顶 */
  progress: number;
  display: string;
  goalLabel: string;
}

const rings = computed<Ring[]>(() => {
  const sleepHours = props.sleep === null ? null : props.sleep / 3600;
  const entries = [
    {
      key: 'inner',
      labelKey: 'status.health.ring.inner',
      nameKey: 'status.health.sleep',
      radius: RADII.inner,
      value: sleepHours,
      goal: SLEEP_GOAL_HOURS,
      display: sleepHours === null ? '--' : sleepHours.toFixed(1),
      goalLabel: `${SLEEP_GOAL_HOURS} ${t('status.health.unit.hour')}`,
    },
    {
      key: 'middle',
      labelKey: 'status.health.ring.middle',
      nameKey: 'status.health.calories',
      radius: RADII.middle,
      value: props.calories,
      goal: CALORIES_GOAL,
      display: props.calories === null ? '--' : formatNumber(props.calories),
      goalLabel: `${CALORIES_GOAL} ${t('status.health.unit.kcal')}`,
    },
    {
      key: 'outer',
      labelKey: 'status.health.ring.outer',
      nameKey: 'status.health.steps',
      radius: RADII.outer,
      value: props.steps,
      goal: STEPS_GOAL,
      display: props.steps === null ? '--' : formatNumber(props.steps),
      goalLabel: `${STEPS_GOAL} ${t('status.health.unit.steps')}`,
    },
  ];

  return entries.map((entry) => ({
    key: entry.key,
    labelKey: entry.labelKey,
    nameKey: entry.nameKey,
    radius: entry.radius,
    progress: entry.value === null ? 0 : Math.min(1, Math.max(0, entry.value / entry.goal)),
    display: entry.display,
    goalLabel: entry.goalLabel,
  }));
});

const circumference = (radius: number) => 2 * Math.PI * radius;

const wrapperEl = ref<HTMLElement | null>(null);
const tip = ref<{ key: string; x: number; y: number } | null>(null);

const activeRing = computed(() => {
  const key = tip.value?.key;
  return key ? (rings.value.find((ring) => ring.key === key) ?? null) : null;
});

const updateTip = (ring: Ring, event: PointerEvent) => {
  const el = wrapperEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  tip.value = { key: ring.key, x: event.clientX - rect.left, y: event.clientY - rect.top };
};

const clearTip = () => {
  tip.value = null;
};

/** 靠近容器右 / 下边缘时翻转到指针另一侧，避免溢出卡片 */
const tipStyle = computed(() => {
  const current = tip.value;
  const el = wrapperEl.value;
  if (!current) return {};
  const flipX = el !== null && current.x > el.clientWidth * 0.55;
  const flipY = el !== null && current.y > el.clientHeight * 0.55;
  return {
    left: `${current.x}px`,
    top: `${current.y}px`,
    transform: `translate(${flipX ? 'calc(-100% - 10px)' : '10px'}, ${
      flipY ? 'calc(-100% - 10px)' : '10px'
    })`,
  };
});
</script>

<template>
  <div class="flex w-full items-center gap-4">
    <div ref="wrapperEl" class="relative size-40 shrink-0" @pointerleave="clearTip">
      <svg viewBox="0 0 200 200" class="size-full" aria-hidden="true">
        <g transform="rotate(-90 100 100)">
          <g
            v-for="ring in rings"
            :key="ring.key"
            @pointerenter="updateTip(ring, $event)"
            @pointermove="updateTip(ring, $event)">
            <circle
              cx="100"
              cy="100"
              :r="ring.radius"
              fill="none"
              stroke="var(--color-line-strong)"
              :stroke-width="STROKE_WIDTH" />
            <circle
              v-if="ring.progress > 0"
              cx="100"
              cy="100"
              :r="ring.radius"
              fill="none"
              stroke="var(--color-theme)"
              stroke-linecap="round"
              :stroke-width="STROKE_WIDTH"
              :stroke-dasharray="circumference(ring.radius)"
              :stroke-dashoffset="circumference(ring.radius) * (1 - ring.progress)" />
          </g>
        </g>
      </svg>

      <KSurface
        v-if="activeRing"
        :level="3"
        class="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg px-2 py-1"
        :style="tipStyle">
        <p class="font-monos text-[10px] leading-tight text-(--color-text-3)">
          {{ t(activeRing.labelKey) }} · {{ t(activeRing.nameKey) }}
        </p>
        <p class="font-monos text-sm leading-tight font-bold">
          {{ activeRing.display }}
          <span class="text-(--color-text-3)">/ {{ activeRing.goalLabel }}</span>
        </p>
      </KSurface>
    </div>

    <ul class="flex min-w-0 flex-1 flex-col gap-2">
      <li v-for="ring in rings" :key="ring.key" class="flex flex-col gap-0.5">
        <div class="flex items-baseline gap-2">
          <span class="font-monos text-xs text-(--color-text-3)">{{ t(ring.labelKey) }}</span>
          <span class="text-sm text-(--color-text-2)">{{ t(ring.nameKey) }}</span>
        </div>
        <div class="text-right whitespace-nowrap">
          <span class="font-monos text-base font-bold tabular-nums text-(--color-theme)">
            {{ ring.display }}
          </span>
          <span class="font-monos text-xs text-(--color-text-3)">/ {{ ring.goalLabel }}</span>
        </div>
      </li>
    </ul>
  </div>
</template>
