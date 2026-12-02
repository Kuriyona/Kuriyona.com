import type { HealthSleep } from '@/types/health';

/** 一条记录被另一条覆盖的比例达到该值，视为同一段睡眠的重复上报 */
const CONTAINMENT_RATIO = 0.95;

/**
 * 多路来源会把同一段睡眠各报一次（逐分钟细粒度 + 合并后的粗粒度，起止只差几分钟）。
 * 一方区间被另一方覆盖 ≥95% 时视为同一条记录，保留阶段数最多（最细）的一条；
 * 互不包含的独立睡眠（含小睡）原样保留。
 */
export const dedupeSleepSessions = (sessions: HealthSleep[]): HealthSleep[] => {
  const ranges = sessions
    .flatMap((session) => {
      const end = Date.parse(session.session_end_time);
      const start = end - session.duration_seconds * 1000;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
      return [{ session, start, end, duration: end - start }];
    })
    // 细粒度记录的阶段更多，优先保留
    .sort((a, b) => b.session.stages.length - a.session.stages.length);

  const kept: typeof ranges = [];
  for (const entry of ranges) {
    const covered = kept.some((other) => {
      const overlap = Math.min(entry.end, other.end) - Math.max(entry.start, other.start);
      return overlap >= Math.min(entry.duration, other.duration) * CONTAINMENT_RATIO;
    });
    if (!covered) kept.push(entry);
  }

  return kept.map((entry) => entry.session);
};
