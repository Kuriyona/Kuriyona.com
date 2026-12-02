import type { HealthSleep } from '@/types/health';

/** 一条记录被另一条覆盖的比例达到该值，视为同一段睡眠的重复上报 */
const CONTAINMENT_RATIO = 0.95;

/**
 * 多路来源会把同一段睡眠各报一次（逐分钟细粒度 + 合并后的粗粒度，起止只差几分钟）。
 * 一方区间被另一方覆盖 ≥95% 时视为同一条记录，保留阶段数最少（阶段合并后）的一条：
 * 逐分钟记录会把每个阶段拆成一分钟一段，tooltip 只能显示 1 分钟区间；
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
    // 阶段合并后的记录更粗，优先保留；没有阶段明细的记录排最后，避免挤掉有明细的
    .sort((a, b) => (a.session.stages.length || Infinity) - (b.session.stages.length || Infinity));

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
