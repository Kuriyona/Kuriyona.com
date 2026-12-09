<script setup lang="ts">
import type { StatusAppAdmin } from '@/types/status-neko';

const { data, refresh, pending } = useAsyncData(
  'admin-status-apps',
  () => fetchApi.get('/apps').json<{ apps: StatusAppAdmin[] }>(),
  { server: false, lazy: true },
);

const rows = computed(() => data.value?.apps ?? []);
const drafts = reactive<Record<string, string>>({});
const busy = ref<string | null>(null);

watch(
  rows,
  (list) => {
    for (const row of list) {
      if (!(row.app in drafts)) drafts[row.app] = row.alias ?? '';
    }
  },
  { immediate: true },
);

const formatSpan = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m` : '<1m';
};

const save = async (row: StatusAppAdmin, patch: { alias?: string; enabled?: boolean } = {}) => {
  if (busy.value) return;
  busy.value = row.app;
  try {
    await fetchApi
      .put('/apps', {
        json: {
          app: row.app,
          alias: patch.alias ?? drafts[row.app] ?? '',
          enabled: patch.enabled ?? row.enabled,
        },
      })
      .json();
    toast.success('已保存');
    await refresh();
  } catch (e) {
    toast.error(await adminErrorMessage(e));
  } finally {
    busy.value = null;
  }
};

const toggle = (row: StatusAppAdmin, enabled: boolean) => save(row, { enabled });

const remove = async (row: StatusAppAdmin) => {
  if (busy.value) return;
  if (!confirm(`从白名单移除「${row.display}」？别名也会被删除。`)) return;
  busy.value = row.app;
  try {
    await fetchApi.delete(`/apps?app=${encodeURIComponent(row.app)}`).json();
    toast.success('已移出白名单');
    delete drafts[row.app];
    await refresh();
  } catch (e) {
    toast.error(await adminErrorMessage(e));
  } finally {
    busy.value = null;
  }
};
</script>

<template>
  <div class="flex flex-col gap-4">
    <KCard title="应用白名单">
      <div class="flex flex-col gap-4">
        <p class="text-xs text-(--color-text-3)">
          状态页只展示白名单内的应用。开启开关即加入白名单；别名为空时展示去掉后缀名的应用名。 7
          天不使用且不在白名单的应用会随过期数据一并清理。
        </p>

        <p v-if="pending && !rows.length" class="py-6 text-center text-sm text-(--color-text-3)">
          正在读取应用列表…
        </p>
        <p v-else-if="!rows.length" class="py-6 text-center text-sm text-(--color-text-3)">
          还没有收到应用使用数据
        </p>

        <ul v-else class="flex flex-col divide-y divide-(--color-line)">
          <li
            v-for="row in rows"
            :key="row.app"
            class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                <span class="font-bold">{{ row.display }}</span>
                <span class="font-monos text-xs text-(--color-text-3)">{{ row.app }}</span>
                <KBadge :variant="row.enabled ? 'theme' : 'muted'">
                  {{ row.enabled ? '公开' : '隐藏' }}
                </KBadge>
              </div>
              <span class="font-monos text-xs text-(--color-text-3)">
                24h {{ formatSpan(row.sec24h) }} · 7d {{ formatSpan(row.sec7d) }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <KInput
                v-model="drafts[row.app]"
                placeholder="展示别名（留空则用应用名）"
                class="min-w-48 flex-1"
                :maxlength="512"
                :disabled="busy !== null"
                @keydown.enter="save(row)" />
              <KSwitch
                :model-value="row.enabled"
                :disabled="busy !== null"
                @update:model-value="toggle(row, $event)" />
              <KButton class="px-3! py-2!" :disabled="busy !== null" @click="save(row)">
                保存别名
              </KButton>
              <KButton
                v-if="row.enabled"
                class="px-3! py-2! disabled:opacity-50"
                :disabled="busy !== null"
                @click="remove(row)">
                移出
              </KButton>
            </div>
          </li>
        </ul>
      </div>
    </KCard>
  </div>
</template>
