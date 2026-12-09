<script setup lang="ts">
import type { StatusMedia } from '@/types/status-neko';

const props = defineProps<{ media: StatusMedia | null }>();
const { t, te } = useI18n();

const stateLabel = computed(() => {
  if (!props.media) return '';
  const key = `status.music.state.${props.media.status}`;
  return te(key) ? t(key) : props.media.status;
});

const deviceLabel = computed(() => {
  const media = props.media;
  if (!media) return '';
  if (media.device) return media.device;
  return media.platform.startsWith('windows')
    ? t('status.device.windows')
    : t('status.device.android');
});
</script>

<template>
  <KCard v-if="media" class="flex flex-col gap-4">
    <div class="flex items-start gap-4">
      <span class="grid size-14 shrink-0 place-items-center rounded-full bg-(--color-line)">
        <KIcon name="material-symbols:music-note" class="text-2xl text-(--color-theme)" />
      </span>
      <div class="flex min-w-0 flex-col gap-1">
        <p class="truncate text-lg font-bold">{{ media.title }}</p>
        <p class="truncate text-sm text-(--color-text-2)">
          {{ media.artist || t('status.music.unknown-artist') }}
        </p>
        <p v-if="media.album" class="truncate text-xs text-(--color-text-3)">{{ media.album }}</p>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 text-xs text-(--color-text-3)">
      <KBadge>{{ stateLabel }}</KBadge>
      <span>{{ deviceLabel }}</span>
      <span v-if="media.app">· {{ media.app }}</span>
      <span>· {{ $t('status.device.updated', { time: formatRelativeTime(media.at) }) }}</span>
    </div>
  </KCard>

  <KCard v-else class="items-center gap-2 py-10 text-center text-(--color-text-3)">
    <KIcon name="material-symbols:music-off" class="text-3xl" />
    <p>{{ $t('status.music.no-data') }}</p>
  </KCard>
</template>
