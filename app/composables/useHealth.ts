import type { HealthSnapshot, HealthWeek } from '@/types/health';

/**
 * `GET /api/status/health`（status-neko 按天上传的健康数据，最近 8 天）。
 * 预渲染阶段拿不到，挂载后由客户端拉取；这里转成健康面板使用的快照形状。
 * 7 个本地日最多跨 8 个 UTC 日期，所以多取一天，多出的一天会被面板自然丢弃。
 */

interface UploadedHeartRate {
  bpm: number;
  at: string;
}

interface UploadedStage {
  stage: string;
  start: string;
  end: string;
}

interface UploadedSleep {
  start: string;
  end: string;
  minutes: number;
  stages: UploadedStage[];
}

interface UploadedDay {
  date: string;
  steps?: number;
  heartRate?: UploadedHeartRate[];
  sleep?: UploadedSleep[];
}

const secondsBetween = (start: string, end: string) => {
  const duration = (Date.parse(end) - Date.parse(start)) / 1000;
  return Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0;
};

const toSnapshot = (day: UploadedDay): HealthSnapshot | null => {
  const snapshot: HealthSnapshot = {};

  if (day.steps !== undefined) {
    // 服务端按天只存累计值：当天一个区间，面板的区间去重不会重复累加
    snapshot.steps = [
      {
        count: day.steps,
        start_time: `${day.date}T00:00:00`,
        end_time: `${day.date}T23:59:59`,
      },
    ];
  }

  if (day.heartRate) {
    snapshot.heart_rate = day.heartRate.map((sample) => ({ bpm: sample.bpm, time: sample.at }));
  }

  if (day.sleep) {
    snapshot.sleep = day.sleep.map((session) => {
      const stages = session.stages.length
        ? session.stages
        : [{ stage: 'unknown', start: session.start, end: session.end }];
      return {
        session_end_time: session.end,
        duration_seconds: session.minutes * 60,
        stages: stages.map((stage) => ({
          stage: stage.stage,
          start_time: stage.start,
          end_time: stage.end,
          duration_seconds: secondsBetween(stage.start, stage.end),
        })),
      };
    });
  }

  return snapshot.steps || snapshot.heart_rate || snapshot.sleep ? snapshot : null;
};

export const useHealth = () =>
  useAsyncData(
    'health',
    () =>
      fetchApi.get('/status/health', { searchParams: { days: 8 } }).then(async (res) => {
        const raw = await res.json<{ days: UploadedDay[]; updatedAt: string | null }>();
        return {
          days: raw.days.map((day) => ({ date: day.date, data: toSnapshot(day) })),
          updatedAt: raw.updatedAt,
        } satisfies HealthWeek;
      }),
    { server: false },
  );
