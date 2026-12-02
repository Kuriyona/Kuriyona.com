<script setup lang="ts">
import type {
  HealthCalories,
  HealthHeartRate,
  HealthSleep,
  HealthSnapshot,
  HealthStep,
} from '@/types/health';

const { data } = useHealth();
const { locale, t } = useI18n();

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

/** 最近 7 个本地日期（升序，今天是最后一项） */
const weekDates = computed(() => {
  const today = new Date();
  return Array.from({ length: WEEK_DAYS }, (_, index) => {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (WEEK_DAYS - 1 - index),
    );
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  });
});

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

const dayBuckets = computed(() => {
  const buckets = new Map<string, DayBucket>();
  for (const date of weekDates.value) buckets.set(date, emptyBucket(date));

  const steps = uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.steps ?? []),
    (step) => `${step.start_time}|${step.end_time}|${step.count}`,
  );
  const sleep = uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.sleep ?? []),
    (session) => `${session.session_end_time}|${session.duration_seconds}`,
  );
  const heartRate = uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.heart_rate ?? []),
    (sample) => `${sample.time}|${sample.bpm}`,
  );
  const activeCalories = uniqueBy(
    snapshots.value.flatMap((snapshot) => snapshot.active_calories ?? []),
    (entry) => `${entry.start_time}|${entry.end_time}|${entry.calories}`,
  );

  for (const step of steps) buckets.get(localDate(step.start_time))?.steps.push(step);
  for (const session of sleep)
    buckets.get(localDate(session.session_end_time))?.sleep.push(session);
  for (const sample of heartRate) buckets.get(localDate(sample.time))?.heartRate.push(sample);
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

const selectedDate = ref('');

watch(
  weekDays,
  (list) => {
    if (!list.length) {
      selectedDate.value = '';
      return;
    }
    if (list.some((day) => day.date === selectedDate.value)) return;
    const fallback = list.at(-1);
    if (!fallback) return;
    selectedDate.value = ([...list].reverse().find((day) => day.hasData) ?? fallback).date;
  },
  { immediate: true },
);

const selectedDay = computed(
  () => weekDays.value.find((day) => day.date === selectedDate.value) ?? null,
);
const bucket = computed(() => selectedDay.value?.bucket ?? emptyBucket(''));
const hasAnyData = computed(() => weekDays.value.some((day) => day.hasData));

const stepsTotal = computed(() => (bucket.value.steps.length ? stepsOf(bucket.value.steps) : null));
const weeklySteps = computed(() =>
  weekDays.value.map((day) => ({
    date: day.date,
    steps: day.bucket.steps.length ? stepsOf(day.bucket.steps) : null,
  })),
);
const maxWeeklySteps = computed(() =>
  Math.max(1, ...weeklySteps.value.map((day) => day.steps ?? 0)),
);

const activeCalories = computed(() => {
  const entries = withoutOverlap(bucket.value.activeCalories);
  return entries.length ? entries.reduce((sum, entry) => sum + entry.calories, 0) : null;
});

const sleepSessions = computed(() =>
  [...bucket.value.sleep].sort(
    (a, b) => Date.parse(a.session_end_time) - Date.parse(b.session_end_time),
  ),
);
const sleepStages = computed(() =>
  sleepSessions.value
    .flatMap((session) => session.stages ?? [])
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time)),
);

type StageKey = 'awake' | 'light' | 'deep' | 'rem';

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
const stageColor = (stage: string) => {
  switch (stageKeyOf(stage)) {
    case 'deep':
      return 'var(--color-theme)';
    case 'rem':
      return 'var(--color-text-1)';
    case 'light':
      return 'var(--color-text-3)';
    default:
      return 'var(--color-text-4)';
  }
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
const sleepTotal = computed(() => {
  const seconds = sleepStages.value
    .filter((stage) => stageKeyOf(stage.stage) !== 'awake')
    .reduce((sum, stage) => sum + stage.duration_seconds, 0);
  return seconds || null;
});

const heartSamples = computed(() =>
  [...bucket.value.heartRate].sort(
    (a: HealthHeartRate, b: HealthHeartRate) => Date.parse(a.time) - Date.parse(b.time),
  ),
);
const heartStats = computed(() => {
  if (!heartSamples.value.length) return null;
  const values = heartSamples.value.map((sample) => sample.bpm);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
  };
});
const heartPoints = computed(() => {
  const stats = heartStats.value;
  if (!stats) return '';
  const span = stats.max - stats.min || 1;
  return heartSamples.value
    .map((sample, index) => {
      const x =
        heartSamples.value.length === 1 ? 50 : (index / (heartSamples.value.length - 1)) * 100;
      const y = 28 - ((sample.bpm - stats.min) / span) * 24;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
});

const formatNumber = (value: number) => value.toLocaleString(locale.value);
const formatSpan = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} m` : `${minutes} m`;
};
const stepBarHeight = (steps: number | null) =>
  steps === null ? '0%' : `${(steps / maxWeeklySteps.value) * 100}%`;
const weekday = (date: string) =>
  new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
const monthDay = (date: string) =>
  new Intl.DateTimeFormat(locale.value, {
    month: 'numeric',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
</script>

<template>
  <div class="flex flex-col gap-4">
    <KCard>
      <div class="grid grid-cols-7 gap-1">
        <button
          v-for="day in weekDays"
          :key="day.date"
          type="button"
          class="flex flex-col items-center gap-1 rounded-lg px-1 py-2"
          :class="
            day.date === selectedDate
              ? 'bg-(--color-theme) text-black'
              : 'k-interactive text-(--color-text-2)'
          "
          :aria-pressed="day.date === selectedDate"
          @click="selectedDate = day.date">
          <span class="text-xs">{{ weekday(day.date) }}</span>
          <span class="font-monos text-sm font-bold">{{ monthDay(day.date) }}</span>
          <span
            class="size-1.5 rounded-full"
            :class="
              day.hasData
                ? day.date === selectedDate
                  ? 'bg-black'
                  : 'bg-(--color-theme)'
                : 'bg-(--color-line-strong)'
            " />
        </button>
      </div>
    </KCard>

    <KCard
      v-if="!selectedDay?.hasData"
      class="items-center gap-2 py-10 text-center text-(--color-text-3)">
      <KIcon name="material-symbols:monitor-heart" class="text-3xl" />
      <p>{{ hasAnyData ? $t('status.health.empty') : $t('status.health.no-data') }}</p>
    </KCard>

    <template v-else>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KCard class="flex flex-col gap-1">
          <span class="flex items-center gap-1.5 text-xs text-(--color-text-3)">
            <KIcon name="material-symbols:directions-walk" class="text-sm" />
            {{ $t('status.health.steps') }}
          </span>
          <span class="font-monos text-xl font-bold">
            {{ stepsTotal === null ? '--' : formatNumber(stepsTotal) }}
          </span>
          <span class="text-xs text-(--color-text-3)">{{ $t('status.health.unit.steps') }}</span>
        </KCard>
        <KCard class="flex flex-col gap-1">
          <span class="flex items-center gap-1.5 text-xs text-(--color-text-3)">
            <KIcon name="material-symbols:bedtime" class="text-sm" />
            {{ $t('status.health.sleep') }}
          </span>
          <span class="font-monos text-xl font-bold">
            {{ sleepTotal === null ? '--' : formatSpan(sleepTotal) }}
          </span>
        </KCard>
        <KCard class="flex flex-col gap-1">
          <span class="flex items-center gap-1.5 text-xs text-(--color-text-3)">
            <KIcon name="material-symbols:local-fire-department" class="text-sm" />
            {{ $t('status.health.calories') }}
          </span>
          <span class="font-monos text-xl font-bold">
            {{ activeCalories === null ? '--' : formatNumber(Math.round(activeCalories)) }}
          </span>
          <span class="text-xs text-(--color-text-3)">{{ $t('status.health.unit.kcal') }}</span>
        </KCard>
        <KCard class="flex flex-col gap-1">
          <span class="flex items-center gap-1.5 text-xs text-(--color-text-3)">
            <KIcon name="material-symbols:monitor-heart" class="text-sm" />
            {{ $t('status.health.heart-rate') }}
          </span>
          <span class="font-monos text-xl font-bold">{{ heartStats?.avg ?? '--' }}</span>
          <span class="text-xs text-(--color-text-3)">{{ $t('status.health.unit.bpm') }}</span>
        </KCard>
      </div>

      <KCard class="flex flex-col gap-3">
        <h3 class="text-base font-bold">{{ $t('status.health.weekly-steps') }}</h3>
        <div class="flex items-end gap-2">
          <div
            v-for="day in weeklySteps"
            :key="day.date"
            class="flex flex-1 flex-col items-center gap-1">
            <span
              class="font-monos text-[11px]"
              :class="
                day.date === selectedDate ? 'text-(--color-text-1)' : 'text-(--color-text-3)'
              ">
              {{ day.steps === null ? '--' : formatNumber(day.steps) }}
            </span>
            <div class="flex h-24 w-full items-end rounded bg-(--color-surface-inset)">
              <div
                class="w-full rounded bg-(--color-theme)"
                :class="day.date === selectedDate ? '' : 'opacity-40'"
                :style="{ height: stepBarHeight(day.steps) }" />
            </div>
            <span
              class="text-[11px]"
              :class="
                day.date === selectedDate ? 'text-(--color-text-1)' : 'text-(--color-text-3)'
              ">
              {{ weekday(day.date) }}
            </span>
          </div>
        </div>
      </KCard>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <KCard class="flex flex-col gap-3">
          <h3 class="text-base font-bold">{{ $t('status.health.heart-rate-trend') }}</h3>
          <template v-if="heartStats">
            <svg
              viewBox="0 0 100 32"
              preserveAspectRatio="none"
              class="h-20 w-full"
              aria-hidden="true">
              <polyline
                :points="heartPoints"
                fill="none"
                stroke="var(--color-theme)"
                stroke-width="1"
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke" />
            </svg>
            <div class="flex justify-between gap-3 text-xs text-(--color-text-3)">
              <span>
                {{ $t('status.health.min') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.min }}</b>
              </span>
              <span>
                {{ $t('status.health.avg') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.avg }}</b>
              </span>
              <span>
                {{ $t('status.health.max') }}
                <b class="font-monos text-(--color-text-1)">{{ heartStats.max }}</b>
              </span>
            </div>
          </template>
          <p v-else class="text-sm text-(--color-text-3)">--</p>
        </KCard>

        <KCard class="flex flex-col gap-3">
          <h3 class="text-base font-bold">{{ $t('status.health.sleep-structure') }}</h3>
          <template v-if="sleepTotal">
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
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-text-2)">
              <span
                v-for="entry in sleepLegend"
                :key="entry.stage"
                class="flex items-center gap-1.5">
                <span class="size-2 rounded-full" :style="{ backgroundColor: entry.color }" />
                {{ entry.label }} · {{ formatSpan(entry.seconds) }}
              </span>
            </div>
            <p class="text-sm text-(--color-text-3)">
              {{ $t('status.health.duration') }}
              <span class="font-monos text-(--color-text-1)">{{ formatSpan(sleepTotal) }}</span>
            </p>
          </template>
          <p v-else class="text-sm text-(--color-text-3)">--</p>
        </KCard>
      </div>
    </template>
  </div>
</template>
