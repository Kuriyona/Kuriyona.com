<script setup lang="ts">
import dayjs from 'dayjs';

const gitHash = GIT_HASH;
const buildTime = BUILD_TIME;
const { currentNodeName } = useCloudflareStatus();
</script>

<template>
  <footer class="mx-auto w-(--content-width) max-w-full px-4 pb-10">
    <div class="flex flex-col gap-2">
      <KDivider :label="$t('global.about')" />
      <div class="flex flex-col gap-1 text-sm text-(--color-text-2) font-monos">
        <p>
          {{ $t('global.opensource') }} (MIT) :
          <a href="https://github.com/Kuriyona/Kuriyona.com" target="_blank" class="link">
            Kuriyona/Kuriyona.com
          </a>
          <a
            :href="`https://github.com/Kuriyona/Kuriyona.com/commit/${gitHash}`"
            target="_blank"
            class="link ml-1">
            {{ gitHash }}
          </a>
        </p>
        <p>{{ $t('global.build-time') }} : {{ dayjs(buildTime).format('YYYY-MM-DD HH:mm:ss') }}</p>
        <p v-if="currentNodeName">{{ $t('app.using-cf') }} : {{ currentNodeName }}</p>
        <p>
          <a href="https://icp.gov.moe/?keyword=20266280" target="_blank" class="link">
            萌 ICP 备 20266280 号
          </a>
        </p>
      </div>
    </div>
  </footer>
</template>
