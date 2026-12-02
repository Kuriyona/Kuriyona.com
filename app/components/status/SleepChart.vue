<script setup lang="ts">
import type { SleepStageKey } from '@/types/health';

interface SleepSegment {
  key: string;
  /** 毫秒时间戳 */
  start: number;
  end: number;
  stage: SleepStageKey;
}

interface SleepDay {
  key: string;
  label: string;
  /** 各阶段总时长（秒） */
  totals: Record<SleepStageKey, number>;
  /** 不含清醒的总时长（秒） */
  total: number;
  /** 含清醒的总时长（秒），用于柱高 */
  totalAll: number;
}

const props = withDefaults(
  defineProps<{
    mode: 'day' | 'week';
    /** 日视图：按时间升序的睡眠段 */
    segments?: SleepSegment[];
    /** 周视图：最近 7 天各阶段时长 */
    days?: SleepDay[];
    /** 阶段颜色（清醒 → 深睡） */
    colors: Record<SleepStageKey, string>;
  }>(),
  { segments: () => [], days: () => [] },
);

const { t, locale } = useI18n();

/** 日视图从上到下的阶段行 */
const STAGE_ROWS: SleepStageKey[] = ['awake', 'rem', 'light', 'deep'];
/** 周视图从下到上的堆叠顺序 */
const STACK_ORDER: SleepStageKey[] = ['deep', 'light', 'rem', 'awake'];
const STAGE_LABEL_KEYS: Record<SleepStageKey, string> = {
  awake: 'status.health.stage.awake',
  rem: 'status.health.stage.rem',
  light: 'status.health.stage.light',
  deep: 'status.health.stage.deep',
};

const formatSpan = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} m` : `${minutes} m`;
};

const clockFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
);
const formatClock = (ms: number) => clockFormat.value.format(new Date(ms));

/** 日视图起止时间（毫秒） */
const dayWindow = computed(() => {
  if (props.mode !== 'day' || !props.segments.length) return null;
  let start = Infinity;
  let end = -Infinity;
  for (const segment of props.segments) {
    if (segment.start < start) start = segment.start;
    if (segment.end > end) end = segment.end;
  }
  return { start, end, span: Math.max(1, end - start) };
});

/** 日视图：把时间段换算成相对起止时间的百分比，并落到对应阶段行 */
const daySegments = computed(() => {
  const window = dayWindow.value;
  if (!window) return [];
  return props.segments.map((segment) => ({
    ...segment,
    left: ((segment.start - window.start) / window.span) * 100,
    width: Math.max(((segment.end - segment.start) / window.span) * 100, 0.4),
    top: STAGE_ROWS.indexOf(segment.stage) * 25,
  }));
});

/** 日视图底部时间刻度：起止时间之间均分四段 */
const dayTicks = computed(() => {
  const window = dayWindow.value;
  if (!window) return [];
  return Array.from({ length: 5 }, (_, index) => ({
    key: String(index),
    pos: index * 25,
    label: formatClock(window.start + (window.span * index) / 4),
  }));
});

const maxTotal = computed(() => Math.max(1, ...props.days.map((day) => day.totalAll)));

const formatHours = (seconds: number) => {
  const hours = seconds / 3600;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
};

/** 周视图右侧时间轴：顶部为 7 天最大总时长，中点与 0 */
const weekTicks = computed(() => [
  { key: 'max', pos: 0, label: formatHours(maxTotal.value) },
  { key: 'mid', pos: 50, label: formatHours(maxTotal.value / 2) },
  { key: 'zero', pos: 100, label: '0' },
]);

/** 周视图：按最大总时长归一化的堆叠柱 */
const weekBars = computed(() =>
  props.days.map((day) => {
    let offset = 0;
    const parts = STACK_ORDER.flatMap((stage) => {
      const height = (day.totals[stage] / maxTotal.value) * 100;
      if (height <= 0) return [];
      const part = { stage, height, bottom: offset };
      offset += height;
      return [part];
    });
    return { ...day, parts, height: (day.totalAll / maxTotal.value) * 100 };
  }),
);

const chartEl = ref<HTMLElement | null>(null);
const tip = ref<{ key: string; x: number; y: number } | null>(null);

const updateTip = (key: string, event: PointerEvent) => {
  const el = chartEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  tip.value = { key, x: event.clientX - rect.left, y: event.clientY - rect.top };
};

const clearTip = () => {
  tip.value = null;
};

const active = computed(() => {
  const current = tip.value;
  if (!current) return null;

  if (props.mode === 'day') {
    const segment = daySegments.value.find((entry) => entry.key === current.key);
    if (!segment) return null;
    return {
      title: `${formatClock(segment.start)}–${formatClock(segment.end)}`,
      value: `${t(STAGE_LABEL_KEYS[segment.stage])} · ${formatSpan(
        (segment.end - segment.start) / 1000,
      )}`,
    };
  }

  const day = props.days.find((entry) => entry.key === current.key);
  if (!day) return null;
  return { title: day.label, value: formatSpan(day.total) };
});

/** 靠近容器右 / 下边缘时翻转到指针另一侧，避免溢出卡片 */
const tipStyle = computed(() => {
  const current = tip.value;
  const el = chartEl.value;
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
  <div ref="chartEl" class="relative" @pointerleave="clearTip">
    <div v-if="mode === 'day'" class="flex flex-col gap-1">
      <div class="flex gap-2">
        <div class="relative h-40 w-14 shrink-0">
          <span
            v-for="(stage, index) in STAGE_ROWS"
            :key="stage"
            class="absolute right-0 -translate-y-1/2 text-[10px] leading-none text-(--color-text-3)"
            :style="{ top: `${index * 25 + 12.5}%` }">
            {{ $t(STAGE_LABEL_KEYS[stage]) }}
          </span>
        </div>

        <div class="relative h-40 min-w-0 flex-1">
          <span
            v-for="index in 3"
            :key="`line-${index}`"
            class="absolute inset-x-0 h-px bg-(--color-line)"
            :style="{ top: `${index * 25}%` }" />

          <span
            v-for="segment in daySegments"
            :key="segment.key"
            class="absolute rounded-[2px]"
            :style="{
              left: `${segment.left}%`,
              width: `${segment.width}%`,
              top: `calc(${segment.top}% + 1px)`,
              height: 'calc(25% - 2px)',
              backgroundColor: colors[segment.stage],
            }"
            @pointerenter="updateTip(segment.key, $event)"
            @pointermove="updateTip(segment.key, $event)" />
        </div>
      </div>

      <div class="flex gap-2">
        <div class="w-14 shrink-0" />
        <div class="relative h-3 min-w-0 flex-1">
          <span
            v-for="tick in dayTicks"
            :key="tick.key"
            class="absolute font-monos text-[10px] leading-none text-(--color-text-3)"
            :style="{
              left: `${tick.pos}%`,
              transform:
                tick.pos === 0
                  ? 'none'
                  : tick.pos === 100
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)',
            }">
            {{ tick.label }}
          </span>
        </div>
      </div>
    </div>

    <div v-else class="flex flex-col gap-1">
      <div class="flex gap-2">
        <div class="relative h-40 min-w-0 flex-1">
          <div class="absolute inset-0 flex items-end gap-1">
            <div
              v-for="bar in weekBars"
              :key="bar.key"
              class="flex h-full flex-1 items-end justify-center">
              <div
                v-if="bar.height > 0"
                class="relative w-2/5 max-w-6"
                :style="{ height: `${bar.height}%` }"
                @pointerenter="updateTip(bar.key, $event)"
                @pointermove="updateTip(bar.key, $event)">
                <span
                  v-for="part in bar.parts"
                  :key="part.stage"
                  class="absolute inset-x-0 rounded-[1px]"
                  :style="{
                    bottom: `${part.bottom}%`,
                    height: `${part.height}%`,
                    backgroundColor: colors[part.stage],
                  }" />
              </div>
            </div>
          </div>
        </div>

        <div class="relative h-40 w-8 shrink-0">
          <span
            v-for="tick in weekTicks"
            :key="tick.key"
            class="absolute right-0 -translate-y-1/2 font-monos text-[10px] leading-none text-(--color-text-3)"
            :style="{ top: `${tick.pos}%` }">
            {{ tick.label }}
          </span>
        </div>
      </div>

      <div class="flex gap-2">
        <div class="flex min-w-0 flex-1 gap-1">
          <span
            v-for="bar in weekBars"
            :key="bar.key"
            class="min-w-0 flex-1 text-center font-monos text-[10px] leading-none text-(--color-text-3)">
            {{ bar.label }}
          </span>
        </div>
        <div class="w-8 shrink-0" />
      </div>
    </div>

    <KSurface
      v-if="active"
      :level="3"
      class="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg px-2 py-1"
      :style="tipStyle">
      <p class="font-monos text-[10px] leading-tight text-(--color-text-3)">
        {{ active.title }}
      </p>
      <p class="font-monos text-sm leading-tight font-bold">{{ active.value }}</p>
    </KSurface>
  </div>
</template>
