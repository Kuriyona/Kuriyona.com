<script setup lang="ts">
import type {
  HealthCalories,
  HealthHeartRate,
  HealthSleep,
  HealthSnapshot,
  HealthStep,
  SleepStageKey,
} from '@/types/health';

const { data } = useHealth();
const { locale, t } = useI18n();
const props = defineProps<{ now?: number }>();

const updatedAt = computed(() => data.value?.updatedAt ?? null);
const updatedLabel = computed(() =>
  updatedAt.value
    ? t('status.health.updated', {
        time: formatRelativeTime(updatedAt.value, props.now ?? Date.now()),
      })
    : '',
);

const WEEK_DAYS = 7;

interface TimeRange {
  start: number;
  end: number;
}

interface DayBucket {
  date: string;
  steps: HealthStep[];
  sleep: HealthSleep[];
  heartRate: HealthHeartRate[];
  activeCalories: HealthCalories[];
}

const snapshots = computed(() =>
  (data.value?.days ?? [])
    .map((day) => day.data)
    .filter((snapshot): snapshot is HealthSnapshot => snapshot !== null),
);

const pad = (value: number) => String(value).padStart(2, '0');
/** 本地日期 `YYYY-MM-DD`：与页面显示的时间同用时区，跨时区访问时切片也一致 */
const localDate = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const emptyBucket = (date: string): DayBucket => ({
  date,
  steps: [],
  sleep: [],
  heartRate: [],
  activeCalories: [],
});

/** 相对今天的本地日期 `YYYY-MM-DD`（-1 为昨天） */
const dateOffset = (offset: number) => {
  const today = new Date();
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** 最近 count 个本地日期（升序，今天是最后一项） */
const recentDates = (count: number) =>
  Array.from({ length: count }, (_, index) => dateOffset(index - (count - 1)));

const weekDates = computed(() => recentDates(WEEK_DAYS));

/**
 * 睡眠按 `session_end_time` 归日：今天还没睡时展示昨天、周图也以昨天收尾，
 * 因此日桶比展示窗口多取一天（今天往前数第 8 天）。
 */
const bucketDates = computed(() => recentDates(WEEK_DAYS + 1));

/** 同一份数据可能被重复上报（按天增量上传），按内容去重后再归入当天 */
const uniqueBy = <T>(items: T[], key: (item: T) => string) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
};

/** 按时间升序、按内容去重的心率采样（附带毫秒时间戳，供图表使用） */
const heartRateSamples = computed(() =>
  uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.heart_rate ?? []),
    (sample) => `${sample.time}|${sample.bpm}`,
  )
    .map((sample) => ({ ...sample, ms: Date.parse(sample.time) }))
    .filter((sample) => Number.isFinite(sample.ms))
    .sort((a, b) => a.ms - b.ms),
);

/** 按内容去重的步数区间记录（天柱状图与当天汇总共用） */
const stepRecords = computed(() =>
  uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.steps ?? []),
    (step) => `${step.start_time}|${step.end_time}|${step.count}`,
  ),
);

const dayBuckets = computed(() => {
  const buckets = new Map<string, DayBucket>();
  for (const date of bucketDates.value) buckets.set(date, emptyBucket(date));

  const sleep = dedupeSleepSessions(snapshots.value.flatMap((snapshot) => snapshot.sleep ?? []));
  const activeCalories = uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.active_calories ?? []),
    (entry) => `${entry.start_time}|${entry.end_time}|${entry.calories}`,
  );

  for (const step of stepRecords.value) buckets.get(localDate(step.start_time))?.steps.push(step);
  for (const session of sleep)
    buckets.get(localDate(session.session_end_time))?.sleep.push(session);
  for (const sample of heartRateSamples.value)
    buckets.get(localDate(sample.time))?.heartRate.push(sample);
  for (const entry of activeCalories)
    buckets.get(localDate(entry.start_time))?.activeCalories.push(entry);

  return buckets;
});

const rangeOf = (item: { start_time: string; end_time: string }): TimeRange | null => {
  const start = Date.parse(item.start_time);
  const end = Date.parse(item.end_time);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
};

/**
 * 同一时段可能同时上报分段与聚合记录（例如全天总计与各时段明细），直接相加会重复计数。
 * 按结束时间贪心保留互不重叠的记录：与已选记录重叠的聚合区间会被跳过。
 */
const withoutOverlap = <T extends { start_time: string; end_time: string }>(
  items: T[] | undefined,
) => {
  const parsed = (items ?? [])
    .map((item) => ({ item, range: rangeOf(item) }))
    .filter((entry): entry is { item: T; range: TimeRange } => entry.range !== null)
    .sort((a, b) => a.range.end - b.range.end);

  const kept: T[] = [];
  let cursor = -Infinity;
  for (const { item, range } of parsed) {
    if (range.start < cursor) continue;
    kept.push(item);
    cursor = range.end;
  }
  return kept;
};

const stepsOf = (steps: HealthStep[]) =>
  withoutOverlap(steps).reduce((sum, step) => sum + step.count, 0);

const bucketHasData = (bucket: DayBucket) =>
  bucket.steps.length > 0 ||
  bucket.sleep.length > 0 ||
  bucket.heartRate.length > 0 ||
  bucket.activeCalories.length > 0;

const weekDays = computed(() =>
  weekDates.value.map((date) => {
    const bucket = dayBuckets.value.get(date) ?? emptyBucket(date);
    return { date, bucket, hasData: bucketHasData(bucket) };
  }),
);

/** 没有日期切换：始终取最近一个有数据的日子 */
const displayDay = computed(() => [...weekDays.value].reverse().find((day) => day.hasData) ?? null);
const bucket = computed(() => displayDay.value?.bucket ?? emptyBucket(''));
const hasAnyData = computed(() => displayDay.value !== null);

/** 今天已有睡眠记录则展示今天，否则固定回退到昨天 */
const sleepDates = computed(() =>
  (weekDays.value.at(-1)?.bucket.sleep.length ?? 0) > 0
    ? weekDates.value
    : bucketDates.value.slice(0, WEEK_DAYS),
);
const sleepAnchorDate = computed(() => sleepDates.value.at(-1) ?? '');
const sleepBucket = computed(() => dayBuckets.value.get(sleepAnchorDate.value) ?? emptyBucket(''));

const activeCalories = computed(() => {
  const entries = withoutOverlap(bucket.value.activeCalories);
  return entries.length ? entries.reduce((sum, entry) => sum + entry.calories, 0) : null;
});

const daySteps = computed(() =>
  bucket.value.steps.length ? Math.round(stepsOf(bucket.value.steps)) : null,
);

const sleepSessions = computed(() =>
  [...sleepBucket.value.sleep].sort(
    (a, b) => Date.parse(a.session_end_time) - Date.parse(b.session_end_time),
  ),
);
const sleepStages = computed(() =>
  sleepSessions.value
    .flatMap((session) => session.stages ?? [])
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time)),
);

type StageKey = SleepStageKey;

/** Health Connect 睡眠阶段码：1 清醒 / 4 浅睡 / 5 深睡 / 6 快速眼动 */
const stageKeyOf = (stage: string): StageKey | null => {
  switch (stage) {
    case '1':
    case 'awake':
      return 'awake';
    case '4':
    case 'light':
      return 'light';
    case '5':
    case 'deep':
      return 'deep';
    case '6':
    case 'rem':
      return 'rem';
    default:
      return null;
  }
};
const stageLabel = (stage: string) => {
  const key = stageKeyOf(stage);
  return key ? t(`status.health.stage.${key}`) : stage;
};
/** 清醒 → 深睡：主题色（hue 270）由白到深紫，色差收敛 */
const STAGE_COLORS: Record<StageKey, string> = {
  awake: 'hsl(270 55% 92%)',
  rem: 'hsl(272 65% 81%)',
  light: 'hsl(270 62% 66%)',
  deep: 'hsl(268 55% 52%)',
};
const stageColor = (stage: string) => {
  const key = stageKeyOf(stage);
  return key ? STAGE_COLORS[key] : 'var(--color-text-4)';
};

const sleepLegend = computed(() => {
  const totals = new Map<string, { seconds: number; stage: string }>();
  for (const stage of sleepStages.value) {
    const key = stageKeyOf(stage.stage) ?? stage.stage;
    const entry = totals.get(key);
    if (entry) entry.seconds += stage.duration_seconds;
    else totals.set(key, { seconds: stage.duration_seconds, stage: stage.stage });
  }
  const order: StageKey[] = ['light', 'deep', 'rem', 'awake'];
  const rank = (stage: string) => {
    const key = stageKeyOf(stage);
    return key ? order.indexOf(key) : order.length;
  };
  return [...totals.values()]
    .sort((a, b) => rank(a.stage) - rank(b.stage))
    .map((entry) => ({
      ...entry,
      color: stageColor(entry.stage),
      label: stageLabel(entry.stage),
    }));
});
const stageSecondsTotal = computed(() =>
  sleepLegend.value.reduce((sum, entry) => sum + entry.seconds, 0),
);

/** 周视图图例：固定展示四种阶段，不带时长 */
const SLEEP_STAGE_ORDER: StageKey[] = ['light', 'deep', 'rem', 'awake'];
const sleepStageLegend = computed(() =>
  SLEEP_STAGE_ORDER.map((key) => ({
    key,
    label: t(`status.health.stage.${key}`),
    color: STAGE_COLORS[key],
  })),
);

/** 日视图带阶段时长，周视图只展示颜色含义 */
const sleepLegendEntries = computed(() =>
  sleepMode.value === 'day'
    ? sleepLegend.value.map((entry) => ({
        key: entry.stage,
        label: entry.label,
        color: entry.color,
        seconds: entry.seconds,
      }))
    : sleepStageLegend.value.map((entry) => ({ ...entry, seconds: null })),
);
/** 非清醒阶段的睡眠时长（秒）；没有明细时返回 null */
const sleepSeconds = (sessions: HealthSleep[]) => {
  const seconds = sessions
    .flatMap((session) => session.stages ?? [])
    .filter((stage) => stageKeyOf(stage.stage) !== 'awake')
    .reduce((sum, stage) => sum + stage.duration_seconds, 0);
  return seconds || null;
};

/** 睡眠卡片用：今天没有睡眠记录时回退到昨天的时长 */
const sleepTotal = computed(() => sleepSeconds(sleepSessions.value));

/** 三环与步数 / 活动消耗同属一个展示日，不跟随睡眠卡片的回退 */
const bucketSleepTotal = computed(() => sleepSeconds(bucket.value.sleep));

type SleepMode = 'day' | 'week';

const sleepMode = ref<SleepMode>('day');
const sleepModeOptions = [
  { value: 'day', labelKey: 'status.health.range.day' },
  { value: 'week', labelKey: 'status.health.range.week' },
] as const;

/** 日视图：当天各睡眠阶段的时间段（毫秒） */
const sleepSegments = computed(() =>
  sleepStages.value.flatMap((stage) => {
    const key = stageKeyOf(stage.stage);
    const start = Date.parse(stage.start_time);
    const end = Date.parse(stage.end_time);
    if (!key || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    return [{ key: `${stage.start_time}|${stage.end_time}`, start, end, stage: key }];
  }),
);

/** 周视图：以睡眠日收尾的最近 7 天各阶段总时长（秒） */
const sleepWeek = computed(() =>
  sleepDates.value.map((date) => {
    const dayBucket = dayBuckets.value.get(date) ?? emptyBucket(date);
    const totals: Record<StageKey, number> = { awake: 0, light: 0, deep: 0, rem: 0 };
    for (const session of dayBucket.sleep) {
      for (const stage of session.stages ?? []) {
        const key = stageKeyOf(stage.stage);
        if (key) totals[key] += stage.duration_seconds;
      }
    }
    const total = totals.light + totals.deep + totals.rem;
    return { key: date, label: weekday(date), totals, total, totalAll: total + totals.awake };
  }),
);

const sleepWeekAverage = computed(() => {
  const days = sleepWeek.value.filter((day) => day.total > 0);
  return days.length ? days.reduce((sum, day) => sum + day.total, 0) / days.length : null;
});

const sleepSummary = computed(() => {
  const seconds = sleepMode.value === 'week' ? sleepWeekAverage.value : sleepTotal.value;
  return seconds === null ? '--' : formatSpan(seconds);
});

const sleepHasData = computed(() =>
  sleepMode.value === 'day'
    ? sleepSegments.value.length > 0
    : sleepWeek.value.some((day) => day.totalAll > 0),
);

const sleepDateLabel = computed(() => {
  const date = sleepAnchorDate.value;
  if (!date) return '';
  return new Intl.DateTimeFormat(locale.value, { month: 'long', day: 'numeric' }).format(
    new Date(`${date}T00:00:00`),
  );
});

type HeartRange = 'hour' | 'day' | 'week';

const heartRange = ref<HeartRange>('day');
const heartRangeOptions = [
  { value: 'hour', labelKey: 'status.health.range.hour' },
  { value: 'day', labelKey: 'status.health.range.day' },
  { value: 'week', labelKey: 'status.health.range.week' },
] as const;

/** 小时为滚动窗口；天按本地半点对齐取最近 48 段；周取最近 7 个本地日期 */
const HEART_HOUR_MS = 3_600_000;
const HEART_HALF_HOUR_MS = 1_800_000;
const HEART_DAY_SEGMENTS = 48;

const heartDayWindow = computed(() => {
  const end = Math.ceil(Date.now() / HEART_HALF_HOUR_MS) * HEART_HALF_HOUR_MS;
  return { start: end - HEART_HALF_HOUR_MS * HEART_DAY_SEGMENTS, end };
});

const heartWindowSamples = computed(() => {
  const range = heartRange.value;
  if (range === 'week') return heartRateSamples.value;
  if (range === 'day') {
    const { start, end } = heartDayWindow.value;
    return heartRateSamples.value.filter((sample) => sample.ms >= start && sample.ms < end);
  }
  const now = Date.now();
  return heartRateSamples.value.filter(
    (sample) => sample.ms >= now - HEART_HOUR_MS && sample.ms <= now,
  );
});

const heartStats = computed(() => {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  const add = (bpm: number) => {
    if (bpm < min) min = bpm;
    if (bpm > max) max = bpm;
    sum += bpm;
    count += 1;
  };

  if (heartRange.value === 'week') {
    for (const date of weekDates.value) {
      const dayBucket = dayBuckets.value.get(date);
      if (!dayBucket) continue;
      for (const sample of dayBucket.heartRate) add(sample.bpm);
    }
  } else {
    for (const sample of heartWindowSamples.value) add(sample.bpm);
  }

  return count ? { min, max, avg: Math.round(sum / count) } : null;
});

const heartChartPoints = computed(() =>
  heartWindowSamples.value.map((sample) => ({ time: sample.ms, value: sample.bpm })),
);

const heartClockFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
);

const heartWeekBars = computed(() =>
  weekDates.value.map((date) => {
    const samples = dayBuckets.value.get(date)?.heartRate ?? [];
    let min = Infinity;
    let max = -Infinity;
    for (const sample of samples) {
      if (sample.bpm < min) min = sample.bpm;
      if (sample.bpm > max) max = sample.bpm;
    }
    const hasData = samples.length > 0;
    return {
      key: date,
      label: weekday(date),
      min: hasData ? min : null,
      max: hasData ? max : null,
    };
  }),
);

/** 天：24 小时内每半小时一段，取该段 min–max */
const heartDayBars = computed(() => {
  const { start } = heartDayWindow.value;
  const buckets = Array.from({ length: HEART_DAY_SEGMENTS }, (_, index) => ({
    start: start + index * HEART_HALF_HOUR_MS,
    min: Infinity,
    max: -Infinity,
  }));

  for (const sample of heartWindowSamples.value) {
    const index = Math.floor((sample.ms - start) / HEART_HALF_HOUR_MS);
    const bucket = buckets[index];
    if (!bucket) continue;
    if (sample.bpm < bucket.min) bucket.min = sample.bpm;
    if (sample.bpm > bucket.max) bucket.max = sample.bpm;
  }

  return buckets.map((bucket) => {
    const hasData = Number.isFinite(bucket.min);
    return {
      key: String(bucket.start),
      label: '',
      title: `${heartClockFormat.value.format(new Date(bucket.start))}–${heartClockFormat.value.format(
        new Date(bucket.start + HEART_HALF_HOUR_MS),
      )}`,
      min: hasData ? bucket.min : null,
      max: hasData ? bucket.max : null,
    };
  });
});

/** 心率天视图横轴：0/6/12/18/24 小时处各一档 */
const dayTicks = computed(() => {
  const { start } = heartDayWindow.value;
  return Array.from({ length: 5 }, (_, index) => {
    const time = start + (index * HEART_HALF_HOUR_MS * HEART_DAY_SEGMENTS) / 4;
    return {
      key: String(index),
      pos: index * 25,
      label: heartClockFormat.value.format(new Date(time)),
    };
  });
});

const heartChartBars = computed(() => {
  if (heartRange.value === 'week') return heartWeekBars.value;
  if (heartRange.value === 'day') return heartDayBars.value;
  return [];
});

const stepWeekBars = computed(() =>
  weekDates.value.map((date) => {
    const dayBucket = dayBuckets.value.get(date);
    const count = dayBucket?.steps.length ? Math.round(stepsOf(dayBucket.steps)) : null;
    return {
      key: date,
      label: weekday(date),
      min: count === null ? null : 0,
      max: count,
      value: count === null ? undefined : formatNumber(count),
    };
  }),
);

const stepStats = computed(() => {
  let total = 0;
  let hasData = false;
  for (const date of weekDates.value) {
    const dayBucket = dayBuckets.value.get(date);
    if (!dayBucket?.steps.length) continue;
    total += stepsOf(dayBucket.steps);
    hasData = true;
  }
  return { hasData, total: Math.round(total) };
});

const formatNumber = (value: number) => value.toLocaleString(locale.value);
const formatSpan = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} m` : `${minutes} m`;
};
const weekday = (date: string) =>
  new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="updatedLabel" class="text-right text-xs text-(--color-text-3)">
      {{ updatedLabel }}
    </p>
    <div v-if="hasAnyData" class="flex gap-3 max-sm:flex-col">
      <KCard class="flex flex-1 items-center">
        <HealthRings :steps="daySteps" :calories="activeCalories" :sleep="bucketSleepTotal" />
      </KCard>

      <KCard class="flex flex-1 flex-col gap-4">
        <div class="flex flex-col gap-2">
          <h3 class="flex items-baseline gap-2 text-base font-bold">
            {{ $t('status.health.steps') }}
            <span class="text-xs font-normal text-(--color-text-3)">
              {{ $t('status.health.desc') }}
            </span>
          </h3>
          <p class="flex items-baseline gap-2">
            <span class="font-monos text-3xl font-bold">
              {{ stepStats.hasData ? formatNumber(stepStats.total) : '--' }}
            </span>
            <span class="text-sm text-(--color-text-3)">{{ $t('status.health.unit.steps') }}</span>
          </p>
        </div>

        <HealthChart
          v-if="stepStats.hasData"
          mode="bar"
          :bars="stepWeekBars"
          :unit="$t('status.health.unit.steps')" />
        <p v-else class="py-6 text-center text-sm text-(--color-text-3)">--</p>
      </KCard>
    </div>

    <KCard v-if="hasAnyData" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-2">
          <h3 class="text-base font-bold">{{ $t('status.health.heart-rate') }}</h3>
          <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p class="flex items-baseline gap-2">
              <span class="font-monos text-3xl font-bold">
                {{ heartStats ? `${heartStats.min}–${heartStats.max}` : '--' }}
              </span>
              <span class="text-sm text-(--color-text-3)">{{ $t('status.health.unit.bpm') }}</span>
            </p>
            <p
              v-if="heartStats"
              class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-text-3)">
              <span>
                {{ $t('status.health.min') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.min }}</b>
              </span>
              <span>
                {{ $t('status.health.max') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.max }}</b>
              </span>
              <span>
                {{ $t('status.health.avg') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.avg }}</b>
              </span>
            </p>
          </div>
        </div>
        <div class="flex rounded-lg bg-(--color-surface-inset) p-1" role="group">
          <button
            v-for="option in heartRangeOptions"
            :key="option.value"
            type="button"
            class="rounded-md px-2.5 py-1 text-xs"
            :class="
              heartRange === option.value
                ? 'bg-(--color-theme) font-bold text-black'
                : 'k-interactive text-(--color-text-2)'
            "
            :aria-pressed="heartRange === option.value"
            @click="heartRange = option.value">
            {{ $t(option.labelKey) }}
          </button>
        </div>
      </div>

      <HealthChart
        v-if="heartStats"
        :mode="heartRange === 'hour' ? 'line' : 'bar'"
        :points="heartChartPoints"
        :bars="heartChartBars"
        :x-ticks="heartRange === 'day' ? dayTicks : undefined"
        :unit="$t('status.health.unit.bpm')" />
      <p v-else class="py-6 text-center text-sm text-(--color-text-3)">--</p>
    </KCard>

    <KCard v-if="!hasAnyData" class="items-center gap-2 py-10 text-center text-(--color-text-3)">
      <KIcon name="material-symbols:monitor-heart" class="text-3xl" />
      <p>{{ $t('status.health.no-data') }}</p>
    </KCard>

    <template v-if="hasAnyData">
      <KCard class="flex flex-col gap-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex flex-wrap items-baseline gap-2">
            <h3 class="text-base font-bold">{{ $t('status.health.sleep') }}</h3>
            <span class="text-xs text-(--color-text-3)">
              {{ sleepMode === 'day' ? sleepDateLabel : $t('status.health.sleep-week-avg') }}
            </span>
          </div>
          <div class="flex rounded-lg bg-(--color-surface-inset) p-1" role="group">
            <button
              v-for="option in sleepModeOptions"
              :key="option.value"
              type="button"
              class="rounded-md px-2.5 py-1 text-xs"
              :class="
                sleepMode === option.value
                  ? 'bg-(--color-theme) font-bold text-black'
                  : 'k-interactive text-(--color-text-2)'
              "
              :aria-pressed="sleepMode === option.value"
              @click="sleepMode = option.value">
              {{ $t(option.labelKey) }}
            </button>
          </div>
        </div>

        <p class="font-monos text-3xl font-bold">{{ sleepSummary }}</p>

        <SleepChart
          v-if="sleepHasData"
          :mode="sleepMode"
          :segments="sleepSegments"
          :days="sleepWeek"
          :colors="STAGE_COLORS" />
        <p v-else class="py-6 text-center text-sm text-(--color-text-3)">--</p>

        <template v-if="sleepMode === 'day'">
          <div v-if="sleepLegend.length" class="flex h-3 w-full overflow-hidden rounded-full">
            <span
              v-for="entry in sleepLegend"
              :key="entry.stage"
              class="h-full"
              :style="{
                width: `${(entry.seconds / stageSecondsTotal) * 100}%`,
                backgroundColor: entry.color,
              }" />
          </div>
        </template>

        <div
          v-if="sleepLegendEntries.length"
          class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-text-2)">
          <span
            v-for="entry in sleepLegendEntries"
            :key="entry.key"
            class="flex items-center gap-1.5">
            <span class="size-2 rounded-full" :style="{ backgroundColor: entry.color }" />
            {{ entry.label }}
            <template v-if="entry.seconds !== null"> · {{ formatSpan(entry.seconds) }}</template>
          </span>
        </div>
      </KCard>
    </template>
  </div>
</template>
