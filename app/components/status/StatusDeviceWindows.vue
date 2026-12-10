<script setup lang="ts">
import { isDeviceOnline } from '@/composables/useStatusNeko';
import type { StatusDevice } from '@/types/status-neko';

const props = defineProps<{ device: StatusDevice; now: number }>();
const { t } = useI18n();

const online = computed(() =>
  isDeviceOnline(props.device.platform, props.device.lastSeenAt, props.now),
);
</script>

<template>
  <KCard class="flex flex-col gap-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-1">
        <p class="flex items-center gap-2 text-lg font-bold">
          <KIcon name="material-symbols:desktop-windows" class="text-xl text-(--color-theme)" />
          <span class="truncate">{{ device.name || t('status.device.windows') }}</span>
        </p>
        <p class="text-xs text-(--color-text-3)">
          {{ $t('status.device.updated', { time: formatRelativeTime(device.lastSeenAt) }) }}
        </p>
      </div>
      <KBadge :variant="online ? 'theme' : 'muted'">
        {{ online ? t('status.device.online') : t('status.device.offline') }}
      </KBadge>
    </div>

    <div class="flex items-start gap-6">
      <div class="shrink-0">
        <StatusResourceRings v-if="device.resource" :resource="device.resource" />
        <p v-else class="py-6 text-center text-sm text-(--color-text-3)">
          {{ t('status.device.resource.empty') }}
        </p>
      </div>

      <div class="relative flex min-w-0 flex-1 flex-col self-stretch">
        <div
          class="flex flex-col gap-3"
          :class="device.resource ? 'absolute inset-0' : ''">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="text-sm font-bold">{{ t('status.device.usage.title') }}</p>
            <p class="text-xs text-(--color-text-3)">{{ t('status.device.usage.desc') }}</p>
          </div>
          <StatusAppList
            v-if="device.apps.length"
            class="min-h-0"
            :class="device.resource ? 'flex-1' : ''"
            :apps="device.apps"
            :now="props.now" />
          <p v-else class="py-6 text-center text-sm text-(--color-text-3)">
            {{ t('status.device.usage.empty') }}
          </p>
        </div>
      </div>
    </div>
  </KCard>
</template>
