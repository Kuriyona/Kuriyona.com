import type { Handler } from 'hono';
import type { Env } from '../env';

type H = Handler<{ Bindings: Env }>;
type Kv = Env['STATUS_KV'];

// 健康快照按天存：键 `health:<YYYY-MM-DD>`，值是该天合并后的上报 JSON。
// POST 默认增量合并：先把请求体按样本自身时间拆到各 UTC 日期，再逐日按采样键去重合并；
// `?mode=replace` 按日期整日覆盖。
// 保留 8 天（读取窗口 7 天 + 用户时区边界）：写入时按日期给 KV 设过期时间，顺带清掉窗口外的旧键。
// `health` 是最初的单键版本（只存最新一条），保留作读取回退，不再写入。
const HEALTH_PREFIX = 'health:';
const HEALTH_LEGACY_KEY = 'health';
/** 最近一次成功上传的服务端接收时间（ISO 字符串），给状态页显示"更新时间" */
const HEALTH_META_KEY = 'health:meta';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = 7;
const MAX_DAYS = 31;
// 前端按本地日期取 7 天，最多跨 8 个 UTC 日期，多留一天兜住时区边界
const RETENTION_DAYS = 8;
const DAY_MS = 86_400_000;

/** 采样数组的去重键：这些字段相同即视为同一条采样，新值覆盖旧值 */
const SAMPLE_KEYS: Record<string, readonly string[]> = {
  steps: ['start_time', 'end_time'],
  active_calories: ['start_time', 'end_time'],
  heart_rate: ['time'],
  sleep: ['session_end_time'],
};

/** 采样数组的归日字段：与前端日桶一致（steps/active_calories 取开始时间、sleep 取结束时间） */
const DATE_FIELDS: Record<string, string> = {
  steps: 'start_time',
  active_calories: 'start_time',
  heart_rate: 'time',
  sleep: 'session_end_time',
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** 快照归属日期：显式 `date` > `timestamp` 的 UTC 日期 > 当天 UTC */
const snapshotDate = (body: Record<string, unknown>) => {
  if (typeof body.date === 'string' && DAY_RE.test(body.date)) return body.date;
  if (typeof body.timestamp === 'string') {
    const date = body.timestamp.slice(0, 10);
    if (DAY_RE.test(date)) return date;
  }
  return new Date().toISOString().slice(0, 10);
};

const dayKey = (date: string) => `${HEALTH_PREFIX}${date}`;

/** 距今 offset 天的 UTC 日期（offset 为负表示过去） */
const utcDate = (offset: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

/** 仍在保留窗口内的最早日期；比它早的键就是「7 天之前」的数据 */
const retentionCutoff = () => utcDate(-(RETENTION_DAYS - 1));

/** 键在日期离开保留窗口时过期；已是旧日期时取下限 60 秒 */
const retentionTtl = (date: string) => {
  const expiresAt = Date.parse(`${date}T00:00:00Z`) + RETENTION_DAYS * DAY_MS;
  return Math.max(60, Math.ceil((expiresAt - Date.now()) / 1000));
};

/** 采样身份：已知数组按时间键，其余按整条 JSON 去重 */
const sampleId = (name: string, item: unknown) => {
  const fields = SAMPLE_KEYS[name];
  if (fields && isPlainObject(item)) {
    const parts = fields.map((field) => item[field]);
    if (parts.every((part) => typeof part === 'string' || typeof part === 'number')) {
      return parts.join('|');
    }
  }
  return JSON.stringify(item);
};

const mergeArray = (name: string, current: unknown, incoming: unknown[]) => {
  const merged = Array.isArray(current) ? [...current] : [];
  const positions = new Map<string, number>();
  merged.forEach((item, index) => positions.set(sampleId(name, item), index));
  for (const item of incoming) {
    const id = sampleId(name, item);
    const at = positions.get(id);
    if (at === undefined) {
      positions.set(id, merged.length);
      merged.push(item);
    } else {
      merged[at] = item;
    }
  }
  return merged;
};

/** 增量合并：新出现的键取新值，数组按采样键去重，旧值里缺的字段原样保留 */
const mergeSnapshot = (current: Record<string, unknown>, incoming: Record<string, unknown>) => {
  // 无原型对象：`__proto__` 之类的键不会触发原型 setter
  const merged: Record<string, unknown> = Object.assign(Object.create(null), current);
  for (const [key, value] of Object.entries(incoming)) {
    const previous = current[key];
    merged[key] = Array.isArray(value) ? mergeArray(key, previous, value) : value;
  }
  return merged;
};

/** 样本自身的 UTC 日期；字段缺失或无法解析时返回 null */
const itemDate = (name: string, item: unknown) => {
  const field = DATE_FIELDS[name];
  if (!field || !isPlainObject(item)) return null;
  const value = item[field];
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
};

/** 按样本日期把上报体拆成「日包」；标量与无法归日的数组落到 baseDate */
const splitByDate = (body: Record<string, unknown>, baseDate: string) => {
  const groups = new Map<string, Record<string, unknown>>();
  const base: Record<string, unknown> = Object.assign(Object.create(null), body);
  for (const [name, value] of Object.entries(body)) {
    if (!Array.isArray(value) || !DATE_FIELDS[name]) continue;
    delete base[name];
    for (const item of value) {
      const date = itemDate(name, item) ?? baseDate;
      let group = groups.get(date);
      if (!group) {
        group = Object.assign(Object.create(null), { date });
        groups.set(date, group);
      }
      const samples = group[name];
      if (Array.isArray(samples)) samples.push(item);
      else group[name] = [item];
    }
  }
  // 只有标量 / 未知数组时才建 base 日包；已知数组全部落在别的日期时不写空快照
  const baseGroup = groups.get(baseDate);
  if (baseGroup) Object.assign(baseGroup, base, { date: baseDate });
  else if (Object.keys(base).length > 0)
    groups.set(baseDate, Object.assign(base, { date: baseDate }));
  return groups;
};

/** 尽力清理窗口外的按天键与过期的旧单键；失败不影响写入（新键仍有 TTL） */
const sweepStale = async (kv: Kv) => {
  const cutoff = retentionCutoff();
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: HEALTH_PREFIX, cursor });
    const stale = page.keys.filter(({ name }) => {
      const date = name.slice(HEALTH_PREFIX.length);
      return DAY_RE.test(date) && date < cutoff;
    });
    await Promise.all(stale.map(({ name }) => kv.delete(name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  const legacy = await kv.get(HEALTH_LEGACY_KEY);
  if (legacy === null) return;
  try {
    if (snapshotDate(JSON.parse(legacy) as Record<string, unknown>) < cutoff) {
      await kv.delete(HEALTH_LEGACY_KEY);
    }
  } catch {
    // 坏值保持原样，读取时会被忽略
  }
};

export const getHealth: H = async (c) => {
  const requested = Number(c.req.query('days'));
  const count = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 1), MAX_DAYS)
    : DEFAULT_DAYS;
  // 升序：最旧的在前，最后一项是今天
  const dates = Array.from({ length: count }, (_, index) => utcDate(index - count + 1));

  const [stored, legacy, updatedAt] = await Promise.all([
    Promise.all(
      dates.map(async (date) => {
        const raw = await c.env.STATUS_KV.get(dayKey(date));
        return raw === null ? null : { date, raw };
      }),
    ),
    c.env.STATUS_KV.get(HEALTH_LEGACY_KEY),
    c.env.STATUS_KV.get(HEALTH_META_KEY),
  ]);

  const byDate = new Map(
    stored
      .filter((entry): entry is { date: string; raw: string } => entry !== null)
      .map((entry) => [entry.date, entry.raw]),
  );
  // 旧单键版本：只在对应日期没有按天记录时补位（读取时不清 KV，保留原数据）
  if (legacy !== null) {
    try {
      const date = snapshotDate(JSON.parse(legacy) as Record<string, unknown>);
      if (!byDate.has(date)) byDate.set(date, legacy);
    } catch {
      // 坏值忽略
    }
  }

  const days = dates.map((date) => {
    const raw = byDate.get(date);
    if (raw === undefined) return { date, data: null };
    try {
      return { date, data: JSON.parse(raw) as unknown };
    } catch {
      return { date, data: null };
    }
  });

  c.header('cache-control', 'public, max-age=60');
  return c.json({ days, updatedAt: updatedAt ?? null });
};

export const putHealth: H = async (c) => {
  const raw = await c.req.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return c.json({ message: 'Invalid body' }, 400);
  }
  if (!isPlainObject(body)) return c.json({ message: 'Invalid body' }, 400);

  const replace = c.req.query('mode') === 'replace';
  const cutoff = retentionCutoff();
  const groups = splitByDate(body, snapshotDate(body));
  const dates: string[] = [];
  const skipped: string[] = [];

  // 一天一个键：多日上报按样本日期拆开，窗口外的日期只跳过，不整包拒绝
  for (const [date, group] of groups) {
    if (date < cutoff) {
      skipped.push(date);
      continue;
    }
    const key = dayKey(date);
    let value = JSON.stringify(group);
    if (!replace) {
      const stored = await c.env.STATUS_KV.get(key);
      if (stored !== null) {
        try {
          const current: unknown = JSON.parse(stored);
          // 旧值坏了就按覆盖处理，避免一条坏数据让当天永远写不进去
          if (isPlainObject(current)) value = JSON.stringify(mergeSnapshot(current, group));
        } catch {
          // ignore
        }
      }
    }
    await c.env.STATUS_KV.put(key, value, { expirationTtl: retentionTtl(date) });
    dates.push(date);
  }

  if (dates.length === 0) {
    return c.json({ message: 'Date out of retention', dates, skipped: skipped.sort() }, 400);
  }

  await c.env.STATUS_KV.put(HEALTH_META_KEY, new Date().toISOString(), {
    expirationTtl: RETENTION_DAYS * 86_400,
  });

  try {
    await sweepStale(c.env.STATUS_KV);
  } catch {
    // 清理失败不影响本次写入
  }
  return c.json({
    message: 'Success',
    dates: dates.sort(),
    skipped: skipped.sort(),
    mode: replace ? 'replace' : 'merge',
  });
};
