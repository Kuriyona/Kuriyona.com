<script setup lang="ts">
import type { TocItem } from '~~/server/utils';

const props = defineProps<{
  items: TocItem[];
  /** 视口内（含当前阅读章节）的标题 slug */
  active?: string[];
}>();

const emit = defineEmits<{ navigate: [] }>();

const wrapEl = ref<HTMLElement | null>(null);
const listEl = ref<HTMLElement | null>(null);
const linkEls = ref<HTMLAnchorElement[]>([]);
// 高亮项连续，所以一根竖条横跨「首个 active 项 → 末个 active 项」即可
const bar = ref({ top: 0, height: 0 });
const visible = ref(false);
// 首次量测完成前不加过渡，避免竖条从 0 高度生长
const animated = ref(false);

function measure() {
  const wrap = wrapEl.value;
  const links = linkEls.value;
  if (!wrap || !links.length) return;
  const active = props.active ?? [];
  const indices = props.items.flatMap((item, index) => (active.includes(item.slug) ? [index] : []));
  if (!indices.length) {
    visible.value = false;
    return;
  }
  const first = links[indices[0]];
  const last = links[indices[indices.length - 1]];
  if (!first || !last) {
    visible.value = false;
    return;
  }
  const wrapTop = wrap.getBoundingClientRect().top;
  bar.value = {
    top: first.getBoundingClientRect().top - wrapTop,
    height: last.getBoundingClientRect().bottom - first.getBoundingClientRect().top,
  };
  visible.value = true;
}

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  measure();
  requestAnimationFrame(() => (animated.value = true));
  if (listEl.value) {
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(listEl.value);
  }
});

onUnmounted(() => resizeObserver?.disconnect());

// 切语言 / 滚动都会换掉 items 或 active，等 DOM 更新后再量
watch([() => props.items, () => props.active], () => nextTick(measure));
</script>

<template>
  <div ref="wrapEl" class="relative pl-2.5">
    <span
      aria-hidden="true"
      class="pointer-events-none absolute left-0 w-0.5 rounded-full bg-(--color-theme) motion-reduce:transition-none"
      :class="[
        visible ? 'opacity-100' : 'opacity-0',
        animated ? 'transition-[top,height,opacity] duration-200 ease-out' : '',
      ]"
      :style="{ top: `${bar.top}px`, height: `${bar.height}px` }" />
    <ul ref="listEl" class="flex flex-col">
      <li v-for="item in items" :key="item.slug">
        <a
          ref="linkEls"
          :href="`#${item.slug}`"
          :title="item.text"
          :aria-current="active?.includes(item.slug) ? 'location' : undefined"
          :style="{ paddingLeft: `${(item.level - 2) * 14}px` }"
          class="k-interactive block truncate rounded-md py-1 pr-2"
          :class="
            active?.includes(item.slug)
              ? 'font-medium text-(--color-text-1)'
              : 'text-(--color-text-2) hover:text-(--color-text-1)'
          "
          @click="emit('navigate')">
          {{ item.text }}
        </a>
      </li>
    </ul>
  </div>
</template>
