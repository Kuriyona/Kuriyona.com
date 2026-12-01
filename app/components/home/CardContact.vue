<script setup lang="ts">
const config = useAppConfig();
const { t } = useI18n();
const open = ref(false);
const panelId = useId();

type ContactItem = {
  name: string;
  i18nKey?: string;
  /** 账号等资料，仅作记录，不在首页展示 */
  value?: string;
  link?: string;
  /** iconify 全名（simple-icons:<slug>） */
  icon?: string;
  /** iconify 全名（material-symbols:<name>） */
  mdIcon?: string;
};

// 顺序即展示顺序；未列出的条目不展示。
const order = ['X', 'Github', 'Bilibili', 'Telegram', 'Zhihu', 'e-Mail', 'QQ', 'Steam'];

const contacts = computed(() => {
  const items = config.contact as ContactItem[];
  return order
    .map((name) => items.find((item) => item.name === name))
    .filter((item): item is ContactItem => !!item);
});
</script>

<template>
  <div>
    <h2 class="text-lg font-bold">
      <button
        type="button"
        class="inline-flex items-center gap-1"
        :aria-expanded="open"
        :aria-controls="panelId"
        @click="open = !open">
        <span>{{ $t('about.social-contact') }}</span>
        <KIcon
          name="material-symbols:keyboard-arrow-down"
          class="text-xl text-(--color-text-3) transition-transform duration-300 motion-reduce:transition-none"
          :class="open && 'rotate-180'" />
      </button>
    </h2>
    <div
      :id="panelId"
      :inert="!open"
      class="grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none"
      :class="open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
      <div class="overflow-hidden">
        <div class="flex flex-wrap gap-2 pt-2">
          <a
            v-for="item in contacts"
            :key="item.name"
            :href="item.link"
            target="_blank"
            rel="noopener noreferrer"
            class="k-interactive inline-flex items-center gap-2 rounded-full border border-(--color-control-border) bg-(--color-control-bg) px-3 py-1.5 text-sm">
            <KIcon :name="item.mdIcon || item.icon || 'material-symbols:link'" class="text-base" />
            <span>{{ item.i18nKey ? $t(item.i18nKey) : item.name }}</span>
            <KIcon name="material-symbols:open-in-new" class="text-base text-(--color-text-3)" />
          </a>
        </div>
      </div>
    </div>
  </div>
</template>
