<script setup lang="ts">
import { statusPageEnabled } from '~/data/nav';

if (!statusPageEnabled) throw createError({ statusCode: 404, statusMessage: 'Not Found' });

useSeoMeta({ title: $t('status.title') });

const { data: snapshot, now } = useStatusNeko();

const ready = computed(() => snapshot.value !== null);
const city = computed(() => snapshot.value?.city.current ?? null);
const devices = computed(() =>
  [...(snapshot.value?.devices ?? [])].sort((a, b) => {
    const windows =
      Number(b.platform.startsWith('windows')) - Number(a.platform.startsWith('windows'));
    return windows || Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt);
  }),
);
</script>

<template>
  <AppPage>
    <h1 class="hidden">{{ $t('status.title') }}</h1>
    <p class="text-(--color-text-2)">{{ $t('status.desc') }}</p>

    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="flex items-center gap-2 text-xl font-bold">
          <KIcon name="material-symbols:location-on" class="text-xl text-(--color-theme)" />
          {{ $t('status.location.title') }}
        </h2>
        <span class="text-sm text-(--color-text-3)">{{ $t('status.location.desc') }}</span>
      </div>
      <LocationPanel :city="city" />
    </section>

    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="flex items-center gap-2 text-xl font-bold">
          <KIcon name="material-symbols:devices" class="text-xl text-(--color-theme)" />
          {{ $t('status.device.title') }}
        </h2>
        <span class="text-sm text-(--color-text-3)">{{ $t('status.device.desc') }}</span>
      </div>

      <KCard v-if="!ready" class="items-center gap-2 py-10 text-center text-(--color-text-3)">
        <KIcon name="material-symbols:progress-activity" class="text-3xl" />
        <p>{{ $t('status.loading') }}</p>
      </KCard>
      <KCard
        v-else-if="!devices.length"
        class="items-center gap-2 py-10 text-center text-(--color-text-3)">
        <KIcon name="material-symbols:devices-off" class="text-3xl" />
        <p>{{ $t('status.device.no-data') }}</p>
      </KCard>
      <template v-else>
        <StatusDeviceWindows
          v-for="device in devices.filter((item) => item.platform.startsWith('windows'))"
          :key="`${device.platform}:${device.lastSeenAt}`"
          :device="device"
          :now="now" />
        <StatusDeviceAndroid
          v-for="device in devices.filter((item) => !item.platform.startsWith('windows'))"
          :key="`${device.platform}:${device.lastSeenAt}`"
          :device="device"
          :now="now" />
      </template>
    </section>

    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="flex items-center gap-2 text-xl font-bold">
          <KIcon name="material-symbols:music-note" class="text-xl text-(--color-theme)" />
          {{ $t('status.music.title') }}
        </h2>
        <span class="text-sm text-(--color-text-3)">{{ $t('status.music.desc') }}</span>
      </div>
      <StatusMusic :media="snapshot?.music ?? null" />
    </section>

    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="flex items-center gap-2 text-xl font-bold">
          <KIcon name="material-symbols:monitor-heart" class="text-xl text-(--color-theme)" />
          {{ $t('status.health.title') }}
        </h2>
        <span class="text-sm text-(--color-text-3)">{{ $t('status.health.desc') }}</span>
      </div>
      <KCard class="items-center gap-2 py-10 text-center text-(--color-text-3)">
        <KIcon name="material-symbols:heart-minus" class="text-3xl" />
        <p class="font-bold text-(--color-text-2)">{{ $t('status.health.unavailable') }}</p>
        <p class="text-sm">{{ $t('status.health.unavailable-desc') }}</p>
      </KCard>
    </section>
  </AppPage>
</template>
