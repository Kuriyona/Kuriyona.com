<script setup lang="ts">
import type { StatusHint } from '@/composables/useStatusHints';
import avatar from '@/assets/images/status-neko.svg';

const props = defineProps<{ hints: StatusHint[] }>();
const { t } = useI18n();
</script>

<template>
  <KCard title="Status Neko">
    <div class="flex items-start gap-3 sm:gap-4">
      <div
        class="size-10 shrink-0 overflow-hidden rounded-full border border-(--color-control-border) bg-(--color-control-bg) sm:size-12">
        <img :src="avatar" alt="" class="size-full object-cover" />
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <KSurface
          v-for="hint in props.hints"
          :key="hint.key"
          class="w-fit max-w-full rounded-2xl rounded-tl-xs px-4 py-3">
          <p class="text-sm text-(--color-text-2)">
            {{ t(hint.key, { name: t('global.weixi'), ...hint.params }) }}
          </p>
        </KSurface>
      </div>
    </div>
  </KCard>
</template>
