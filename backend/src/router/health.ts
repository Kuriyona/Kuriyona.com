import type { Handler } from 'hono';
import type { Env } from '../env';

type H = Handler<{ Bindings: Env }>;

// 健康快照按天存：键 `health:<YYYY-MM-DD>`，值就是上报的 JSON 原文。
// `health` 是最初的单键版本（只存最新一条），保留作读取回退，不再写入。
const HEALTH_PREFIX = 'health:';
const HEALTH_LEGACY_KEY = 'health';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = 7;
const MAX_DAYS = 31;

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

export const getHealth: H = async (c) => {
  const requested = Number(c.req.query('days'));
  const count = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 1), MAX_DAYS)
    : DEFAULT_DAYS;
  // 升序：最旧的在前，最后一项是今天
  const dates = Array.from({ length: count }, (_, index) => utcDate(index - count + 1));

  const [stored, legacy] = await Promise.all([
    Promise.all(
      dates.map(async (date) => {
        const raw = await c.env.STATUS_KV.get(dayKey(date));
        return raw === null ? null : { date, raw };
      }),
    ),
    c.env.STATUS_KV.get(HEALTH_LEGACY_KEY),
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
  return c.json({ days });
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

  const date = snapshotDate(body);
  await c.env.STATUS_KV.put(dayKey(date), raw);
  return c.json({ message: 'Success', date });
};
