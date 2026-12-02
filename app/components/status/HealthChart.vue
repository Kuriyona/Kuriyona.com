<script setup lang="ts">
interface ChartPoint {
  /** 毫秒时间戳 */
  time: number;
  value: number;
}

interface ChartBar {
  key: string;
  label: string;
  /** tooltip 标题，缺省用 label */
  title?: string;
  /** tooltip 数值文本，缺省用 min–max */
  value?: string;
  min: number | null;
  max: number | null;
}

interface ChartTick {
  key: string;
  /** 0–100 的横向百分比 */
  pos: number;
  label: string;
}

interface Axis {
  min: number;
  max: number;
  mid: number;
  span: number;
  flat: boolean;
}

const props = withDefaults(
  defineProps<{
    /** line：折线展示具体数值；bar：柱状展示每列的数值区间 */
    mode?: 'line' | 'bar';
    /** mode="line" 时使用，需按时间升序 */
    points?: ChartPoint[];
    /** mode="bar" 时使用，每列一项 */
    bars?: ChartBar[];
    /** mode="bar" 时覆盖横轴刻度（缺省用每列 label） */
    xTicks?: ChartTick[];
    /** tooltip 数值单位 */
    unit?: string;
  }>(),
  { mode: 'line', points: () => [], bars: () => [], xTicks: () => [], unit: '' },
);

const { locale } = useI18n();

/** 绘图区上下留白（百分比），避免描边在边界被裁掉 */
const CHART_PADDING = 6;

const axis = computed<Axis | null>(() => {
  let min = Infinity;
  let max = -Infinity;
  const include = (value: number) => {
    if (value < min) min = value;
    if (value > max) max = value;
  };

  if (props.mode === 'bar') {
    for (const bar of props.bars) {
      if (bar.min !== null) include(bar.min);
      if (bar.max !== null) include(bar.max);
    }
  } else {
    for (const point of props.points) include(point.value);
  }

  if (min === Infinity) return null;
  const span = max - min;
  return { min, max, mid: Math.round((min + max) / 2), span: span || 1, flat: span === 0 };
});

/** 数值 → 绘图区高度百分比 */
const yPos = (value: number, current: Axis) => {
  if (current.flat) return 50;
  return CHART_PADDING + (1 - (value - current.min) / current.span) * (100 - CHART_PADDING * 2);
};

const yTicks = computed(() => {
  const current = axis.value;
  if (!current) return [];
  if (current.flat) return [{ key: 'mid', value: current.mid, pos: 50 }];
  return [
    { key: 'max', value: current.max, pos: yPos(current.max, current) },
    { key: 'mid', value: current.mid, pos: yPos(current.mid, current) },
    { key: 'min', value: current.min, pos: yPos(current.min, current) },
  ];
});

const linePoints = computed(() => {
  const current = axis.value;
  const samples = props.points;
  if (!current || !samples.length) return '';
  const first = samples[0]!;
  const last = samples.at(-1)!;
  const span = last.time - first.time;
  return samples
    .map((point) => {
      const x = span ? ((point.time - first.time) / span) * 100 : 50;
      return `${x.toFixed(2)},${yPos(point.value, current).toFixed(2)}`;
    })
    .join(' ');
});

const areaPoints = computed(() => (linePoints.value ? `${linePoints.value} 100,100 0,100` : ''));

const timeFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
);

/** 折线横轴：首尾均分 5 档 */
const lineTicks = computed(() => {
  const samples = props.points;
  if (!samples.length) return [];
  const first = samples[0]!;
  const last = samples.at(-1)!;
  const span = last.time - first.time;
  return Array.from({ length: 5 }, (_, index) => {
    const time = span ? first.time + (span * index) / 4 : first.time;
    return {
      key: String(index),
      pos: span ? index * 25 : 50,
      label: timeFormat.value.format(new Date(time)),
    };
  });
});

const xLabels = computed(() => {
  if (props.mode !== 'bar') return lineTicks.value;
  if (props.xTicks.length) return props.xTicks;
  const count = props.bars.length;
  return props.bars.map((bar, index) => ({
    key: bar.key,
    pos: ((index + 0.5) / count) * 100,
    label: bar.label,
  }));
});

const barLayout = computed(() => {
  const current = axis.value;
  return props.bars.map((bar) => {
    if (!current || bar.min === null || bar.max === null) {
      return { ...bar, top: 0, height: 0 };
    }
    const top = yPos(bar.max, current);
    const bottom = yPos(bar.min, current);
    return { ...bar, top, height: Math.max(bottom - top, 2) };
  });
});

const chartEl = ref<HTMLElement | null>(null);
const hoverRatio = ref<number | null>(null);

const onPointerMove = (event: PointerEvent) => {
  const el = chartEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (!rect.width) return;
  hoverRatio.value = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
};
const clearHover = () => {
  hoverRatio.value = null;
};

/** 按时间二分找最近采样（points 已升序） */
const nearestPoint = (samples: ChartPoint[], target: number) => {
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (samples[mid]!.time < target) low = mid + 1;
    else high = mid;
  }
  const right = samples[low]!;
  const left = samples[low - 1] ?? right;
  return target - left.time <= right.time - target ? left : right;
};

const active = computed(() => {
  const ratio = hoverRatio.value;
  const current = axis.value;
  if (ratio === null || !current) return null;

  if (props.mode === 'bar') {
    const count = props.bars.length;
    if (!count) return null;
    const index = Math.min(count - 1, Math.floor(ratio * count));
    const bar = props.bars[index]!;
    const x = ((index + 0.5) / count) * 100;
    const title = bar.title ?? bar.label;
    if (bar.min === null || bar.max === null) {
      return { x, y: 50, dot: false, title, value: '' };
    }
    return {
      x,
      y: yPos(bar.max, current),
      dot: true,
      title,
      value: bar.value ?? (bar.min === bar.max ? `${bar.max}` : `${bar.min}–${bar.max}`),
    };
  }

  const samples = props.points;
  if (!samples.length) return null;
  const first = samples[0]!;
  const last = samples.at(-1)!;
  const span = last.time - first.time;
  const target = span ? first.time + ratio * span : first.time;
  const nearest = nearestPoint(samples, target);
  return {
    x: span ? ((nearest.time - first.time) / span) * 100 : 50,
    y: yPos(nearest.value, current),
    dot: true,
    title: timeFormat.value.format(new Date(nearest.time)),
    value: `${nearest.value}`,
  };
});

/** 靠近左右边缘时改变 tooltip 的锚点，避免溢出卡片；贴近顶部时翻转到点的下方 */
const tooltipTransform = computed(() => {
  const x = active.value?.x ?? 0;
  const y = active.value?.y ?? 0;
  const horizontal = x < 20 ? 'translateX(0)' : x > 80 ? 'translateX(-100%)' : 'translateX(-50%)';
  const vertical = y < 28 ? 'translateY(10px)' : 'translateY(calc(-100% - 10px))';
  return `${horizontal} ${vertical}`;
});
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex h-36 gap-2">
      <div
        ref="chartEl"
        class="relative min-w-0 flex-1 touch-pan-y"
        @pointermove="onPointerMove"
        @pointerdown="onPointerMove"
        @pointerleave="clearHover"
        @pointercancel="clearHover">
        <div
          v-for="tick in yTicks"
          :key="tick.key"
          class="absolute inset-x-0 h-px bg-(--color-line)"
          :style="{ top: `${tick.pos}%` }" />

        <div v-if="mode === 'bar'" class="absolute inset-0 flex">
          <div v-for="bar in barLayout" :key="bar.key" class="relative flex-1">
            <span
              v-if="bar.min !== null && bar.max !== null"
              class="absolute left-1/2 w-2 max-w-[60%] -translate-x-1/2 rounded-full bg-(--color-theme)"
              :style="{ top: `${bar.top}%`, height: `${bar.height}%` }" />
          </div>
        </div>
        <svg
          v-else
          class="absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true">
          <polygon
            v-if="areaPoints"
            :points="areaPoints"
            fill="var(--color-theme)"
            fill-opacity="0.12" />
          <polyline
            :points="linePoints"
            fill="none"
            stroke="var(--color-theme)"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke" />
        </svg>

        <template v-if="active">
          <div
            class="pointer-events-none absolute inset-y-0 w-px bg-(--color-line-strong)"
            :style="{ left: `${active.x}%` }" />
          <span
            v-if="active.dot"
            class="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--color-card-1-bg) bg-(--color-theme)"
            :style="{ left: `${active.x}%`, top: `${active.y}%` }" />
          <KSurface
            v-if="active.value"
            :level="3"
            class="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg px-2 py-1"
            :style="{
              left: `${active.x}%`,
              top: `${active.y}%`,
              transform: tooltipTransform,
            }">
            <p class="font-monos text-[10px] leading-tight text-(--color-text-3)">
              {{ active.title }}
            </p>
            <p class="font-monos text-sm leading-tight font-bold">
              {{ active.value }}
              <span class="text-(--color-text-3)">{{ unit }}</span>
            </p>
          </KSurface>
        </template>
      </div>

      <div class="relative w-7 shrink-0">
        <span
          v-for="tick in yTicks"
          :key="tick.key"
          class="absolute right-0 -translate-y-1/2 font-monos text-[10px] leading-none text-(--color-text-3)"
          :style="{ top: `${tick.pos}%` }">
          {{ tick.value }}
        </span>
      </div>
    </div>

    <div class="mt-1 flex gap-2">
      <div class="relative h-4 min-w-0 flex-1">
        <span
          v-for="label in xLabels"
          :key="label.key"
          class="absolute font-monos text-[10px] leading-none text-(--color-text-3)"
          :style="{
            left: `${label.pos}%`,
            transform:
              label.pos === 0
                ? 'none'
                : label.pos === 100
                  ? 'translateX(-100%)'
                  : 'translateX(-50%)',
          }">
          {{ label.label }}
        </span>
      </div>
      <div class="w-7 shrink-0" />
    </div>
  </div>
</template>
