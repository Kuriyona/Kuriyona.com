<script setup lang="ts">
import type { City } from '@/types/city';

const props = defineProps<{ city?: City | null }>();
const { t } = useI18n();

/** 状态页展示「现在在的位置」，即 current；天气由后端按该城市中心点查询 */
const city = computed(() => props.city ?? null);
const now = computed(() => city.value?.weather?.now);

const metrics = computed(() => {
  const value = now.value;
  if (!value) return [];
  return [
    {
      key: 'feels-like',
      icon: 'material-symbols:device-thermostat',
      label: t('status.location.label.feels-like'),
      value: `${value.feelsLike}℃`,
    },
    {
      key: 'humidity',
      icon: 'material-symbols:humidity-percentage',
      label: t('status.location.label.humidity'),
      value: `${value.humidity}%`,
    },
    {
      key: 'wind',
      icon: 'material-symbols:air',
      label: t('status.location.label.wind'),
      value: `${value.windDir} ${value.windScale} ${t('status.location.unit.wind-scale')}`,
    },
    {
      key: 'precip',
      icon: 'material-symbols:rainy',
      label: t('status.location.label.precip'),
      value: `${value.precip} mm`,
    },
    {
      key: 'pressure',
      icon: 'material-symbols:speed',
      label: t('status.location.label.pressure'),
      value: `${value.pressure} hPa`,
    },
    {
      key: 'visibility',
      icon: 'material-symbols:visibility',
      label: t('status.location.label.visibility'),
      value: `${value.vis} km`,
    },
    {
      key: 'cloud',
      icon: 'material-symbols:cloud',
      label: t('status.location.label.cloud'),
      value: `${value.cloud}%`,
    },
  ];
});
</script>

<template>
  <KCard v-if="city" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="text-lg font-bold">{{ city.name }}</p>
      <div v-if="now" class="flex flex-col items-end gap-1">
        <div class="flex items-center gap-2">
          <KIcon :name="weatherIcon(now.icon)" class="text-3xl text-(--color-theme)" />
          <span class="font-monos text-2xl font-bold">{{ now.temp }}℃</span>
          <span class="text-(--color-text-2)">{{ now.text }}</span>
        </div>
        <p v-if="now.obsTime" class="text-xs text-(--color-text-3)">
          {{ $t('status.location.updated', { time: formatRelativeTime(now.obsTime) }) }}
        </p>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <img :src="city.map" :alt="city.name" class="aspect-2/1 w-full rounded-lg object-cover" />
      <dl v-if="metrics.length" class="grid grid-cols-2 gap-x-4 gap-y-3">
        <div v-for="item in metrics" :key="item.key" class="flex items-center gap-2">
          <KIcon :name="item.icon" class="shrink-0 text-lg text-(--color-text-3)" />
          <div class="min-w-0">
            <dt class="text-xs text-(--color-text-3)">{{ item.label }}</dt>
            <dd class="break-words">{{ item.value }}</dd>
          </div>
        </div>
      </dl>
      <p v-else class="grid place-items-center text-sm text-(--color-text-3)">
        {{ $t('status.location.no-weather') }}
      </p>
    </div>
  </KCard>

  <KCard v-else class="items-center gap-2 py-10 text-center text-(--color-text-3)">
    <KIcon name="material-symbols:location-on" class="text-3xl" />
    <p>{{ $t('status.location.no-data') }}</p>
  </KCard>
</template>
