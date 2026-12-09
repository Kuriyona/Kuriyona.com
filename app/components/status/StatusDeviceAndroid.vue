<script setup lang="ts">
import { isDeviceOnline } from '@/composables/useStatusNeko';
import type { StatusDevice } from '@/types/status-neko';

const props = defineProps<{ device: StatusDevice; now: number }>();
const { t, te } = useI18n();

const online = computed(() =>
  isDeviceOnline(props.device.platform, props.device.lastSeenAt, props.now),
);
const battery = computed(() => props.device.battery);
const percent = computed(() => battery.value?.percent ?? null);
const progress = computed(() => Math.min(1, Math.max(0, (percent.value ?? 0) / 100)));

const NETWORK_ICONS: Record<string, string> = {
  wifi: 'material-symbols:wifi',
  cellular: 'material-symbols:signal-cellular-alt',
  ethernet: 'material-symbols:lan',
  vpn: 'material-symbols:vpn-lock',
  bluetooth: 'material-symbols:bluetooth',
  other: 'material-symbols:public',
  none: 'material-symbols:wifi-off',
};

const network = computed(() => props.device.network);
const networkIcon = computed(() =>
  network.value
    ? (NETWORK_ICONS[network.value] ?? 'material-symbols:public')
    : 'material-symbols:help',
);
const networkLabel = computed(() => {
  const value = network.value;
  if (!value) return '--';
  const key = `status.device.network.${value}`;
  return te(key) ? t(key) : value;
});

const RADIUS = 32;
const circumference = 2 * Math.PI * RADIUS;
</script>

<template>
  <KCard class="flex flex-col gap-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-1">
        <p class="flex items-center gap-2 text-lg font-bold">
          <KIcon name="material-symbols:android" class="text-xl text-(--color-theme)" />
          <span class="truncate">{{ device.name || t('status.device.android') }}</span>
        </p>
        <p class="text-xs text-(--color-text-3)">
          {{ $t('status.device.updated', { time: formatRelativeTime(device.lastSeenAt) }) }}
        </p>
      </div>
      <KBadge :variant="online ? 'theme' : 'muted'">
        {{ online ? t('status.device.online') : t('status.device.offline') }}
      </KBadge>
    </div>

    <div
      class="flex flex-col gap-5 md:grid md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-6">
      <div class="flex flex-row items-center justify-center gap-3 md:flex-col md:gap-3">
        <div class="flex flex-col items-center gap-3">
          <div class="relative size-20 shrink-0">
            <svg viewBox="0 0 80 80" class="size-full" aria-hidden="true">
              <g transform="rotate(-90 40 40)">
                <circle
                  cx="40"
                  cy="40"
                  :r="RADIUS"
                  fill="none"
                  stroke="var(--color-line-strong)"
                  stroke-width="7" />
                <circle
                  v-if="progress > 0"
                  cx="40"
                  cy="40"
                  :r="RADIUS"
                  fill="none"
                  stroke="var(--color-theme)"
                  stroke-linecap="round"
                  stroke-width="7"
                  :stroke-dasharray="circumference"
                  :stroke-dashoffset="circumference * (1 - progress)" />
              </g>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
              <KIcon
                v-if="battery?.charging"
                name="material-symbols:bolt"
                class="text-sm text-(--color-theme)" />
              <span class="font-monos text-base font-bold tabular-nums">
                {{ percent === null ? '--' : `${percent}%` }}
              </span>
            </div>
          </div>

          <p v-if="battery?.charging" class="text-xs text-(--color-theme)">
            {{ t('status.device.charging') }}
          </p>
        </div>

        <KDivider vertical class="md:hidden" />
        <KDivider class="hidden md:block" />

        <div class="flex items-center gap-2">
          <KIcon :name="networkIcon" class="text-lg text-(--color-text-3)" />
          <span class="text-sm">{{ networkLabel }}</span>
        </div>
      </div>

      <div class="flex min-w-0 flex-col gap-2">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-sm font-bold">{{ t('status.device.screen-time') }}</p>
          <p class="text-xs text-(--color-text-3)">{{ t('status.device.screen-time.desc') }}</p>
        </div>
        <StatusScreenTimeBars v-if="device.screenUsage.length" :items="device.screenUsage" />
        <p v-else class="py-6 text-center text-sm text-(--color-text-3)">
          {{ t('status.device.screen-time.empty') }}
        </p>
      </div>
    </div>
  </KCard>
</template>
