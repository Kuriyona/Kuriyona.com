<script setup lang="ts">
export interface ChipItem {
  text: string;
  icon?: string;
}

withDefaults(
  defineProps<{
    /** chip 列表：结构来自数据层，文案通常是 i18n 翻译结果 */
    items: ChipItem[];
    /** solid：主题色胶囊；outline：描边胶囊 */
    variant?: 'solid' | 'outline';
  }>(),
  { variant: 'solid' },
);
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <span
      v-for="(chip, index) in items"
      :key="index"
      class="inline-flex items-center gap-1.5 px-3 py-1 text-xs"
      :class="
        variant === 'outline'
          ? 'rounded-full border border-(--color-line-strong) text-(--color-text-2)'
          : 'rounded-lg bg-[var(--color-theme)]/20 text-[var(--color-theme)]'
      ">
      <KIcon v-if="chip.icon" :name="chip.icon" class="text-sm" />
      <span>{{ chip.text }}</span>
    </span>
  </div>
</template>
