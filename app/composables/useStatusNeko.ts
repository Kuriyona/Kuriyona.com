import type { StatusSnapshot } from '@/types/status-neko';

/** Windows 150 秒（比 60 秒上传 + 60 秒轮询留余量）；Android 最短 15 分钟一传，给 45 分钟窗口 */
export const isDeviceOnline = (platform: string, lastSeenAt: string, now = Date.now()) => {
  const threshold = platform.startsWith('windows') ? 150_000 : 45 * 60_000;
  return now - Date.parse(lastSeenAt) <= threshold;
};

/**
 * `GET /api/status`：城市 + 设备 + 当前媒体，一次请求。
 * 在线状态每 10 秒按本地时钟重算，整份数据每 60 秒重拉。
 */
export const useStatusNeko = () => {
  const { data, refresh, pending } = useAsyncData<StatusSnapshot | null>(
    'status-neko',
    () => fetchApi.get('/status').json<StatusSnapshot>(),
    { server: false },
  );
  const now = ref(Date.now());

  let ticker = 0;
  let poller = 0;
  onMounted(() => {
    ticker = window.setInterval(() => {
      now.value = Date.now();
    }, 10_000);
    poller = window.setInterval(() => {
      void refresh();
    }, 60_000);
  });
  onBeforeUnmount(() => {
    window.clearInterval(ticker);
    window.clearInterval(poller);
  });

  return { data, refresh, pending, now };
};
