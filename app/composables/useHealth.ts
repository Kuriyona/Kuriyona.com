import type { HealthWeek } from '@/types/health';

/**
 * `GET /api/health`（最近 7 天健康快照）。预渲染阶段拿不到，挂载后由客户端拉取。
 * 后端键是 UTC 日期，7 个本地日最多跨 8 个 UTC 日期，所以多取一天；
 * 页面按样本自身时间归入本地日桶，多出的一天会被自然丢弃。
 */
export const useHealth = () =>
  useAsyncData(
    'health',
    () =>
      fetchApi
        .get('/health', { searchParams: { days: 8 } })
        .then(async (res) => await res.json<HealthWeek>()),
    { server: false },
  );
