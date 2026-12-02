import type { HealthWeek } from '@/types/health';

/** `GET /api/health`（最近 7 天健康快照）。预渲染阶段拿不到，挂载后由客户端拉取。 */
export const useHealth = () =>
  useAsyncData(
    'health',
    () => fetchApi.get('/health').then(async (res) => await res.json<HealthWeek>()),
    { server: false },
  );
