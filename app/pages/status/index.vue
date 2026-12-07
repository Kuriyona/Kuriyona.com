<script setup lang="ts">
import { statusPageEnabled } from '~/data/nav';

if (!statusPageEnabled) throw createError({ statusCode: 404, statusMessage: 'Not Found' });

useSeoMeta({ title: $t('status.title') });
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
      <LocationPanel />
    </section>
    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="flex items-center gap-2 text-xl font-bold">
          <KIcon name="material-symbols:monitor-heart" class="text-xl text-(--color-theme)" />
          {{ $t('status.health.title') }}
        </h2>
        <span class="text-sm text-(--color-text-3)">{{ $t('status.health.desc') }}</span>
      </div>
      <HealthPanel />
    </section>
  </AppPage>
</template>
