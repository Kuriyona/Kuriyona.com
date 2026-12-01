<script setup lang="ts">
import { NuxtLinkLocale } from '#components';

const props = withDefaults(
  defineProps<{
    /** 左侧图标全名（material-symbols:… / simple-icons:…） */
    icon?: string;
    /** solid：主题色胶囊（默认）；outline：描边胶囊 */
    variant?: 'solid' | 'outline';
    /** 有值时渲染成链接，并在右侧显示箭头图标 */
    to?: string;
    /** 外链：显示 open-in-new 并在新窗口打开（同 KCardLink） */
    new?: boolean;
  }>(),
  { variant: 'solid', new: false },
);

const slots = useSlots();
const hasHover = computed(() => Boolean(slots.hover));

// 有悬浮面板时根节点用 div，允许面板里放卡片；无面板用 span 保持行内语义。
const tag = computed(() => (props.to ? NuxtLinkLocale : hasHover.value ? 'div' : 'span'));
const linkAttrs = computed(() =>
  props.to
    ? {
        to: props.to,
        target: props.new ? '_blank' : undefined,
        rel: props.new ? 'noopener noreferrer' : undefined,
      }
    : {},
);

const classes = computed(() => [
  'inline-flex items-center gap-1.5 px-3 py-1 text-xs',
  props.variant === 'outline'
    ? 'rounded-full border border-(--color-line-strong) text-(--color-text-2)'
    : 'rounded-lg bg-[var(--color-theme)]/20 text-[var(--color-theme)]',
  {
    'group relative': hasHover.value,
    'hover:[&_.icon]:scale-100 [&_.icon]:scale-90 [&_.icon]:transition-transform [&_.icon]:duration-300':
      props.to,
  },
]);
</script>

<template>
  <component :is="tag" v-bind="linkAttrs" :class="classes">
    <KIcon v-if="icon" :name="icon" class="text-sm" />
    <span :class="hasHover ? 'underline decoration-dotted underline-offset-4' : ''">
      <slot />
    </span>
    <KIcon
      v-if="to"
      :name="props.new ? 'material-symbols:open-in-new' : 'material-symbols:arrow-forward'"
      class="icon text-sm" />
    <!-- 悬浮面板：内容由 #hover 插槽提供，组件只管定位与显隐 -->
    <div
      v-if="hasHover"
      class="invisible absolute left-0 top-full z-30 pt-2 opacity-0 transition group-hover:visible group-hover:opacity-100">
      <slot name="hover" />
    </div>
  </component>
</template>
