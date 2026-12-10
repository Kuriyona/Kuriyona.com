import type { Handler } from 'hono';
import type { Env } from '../env';
import { loadCityPayload } from './city';

type H = Handler<{ Bindings: Env }>;

/**
 * Status Neko 上传与状态页读取。
 * 只有 `POST /status-neko/status/v1` 属于客户端契约；公开读取平铺为 `GET /status`，
 * 白名单管理为 `GET|PUT|DELETE /apps`（管理端密钥）。契约见仓库外 `status-neko/API.md`。
 */

const DAY = 86_400_000;
/** 7 天保留 + 1 天时区余量 */
const RETENTION_DAYS = 8;
const MAX_BODY = 1024 * 1024;
const MAX_APPS = 1000;
const MAX_SCREEN = 7;
const APP_LIMIT = 8;
/** `windows-*` 共用桌面 schema 2；`android-*` 支持 1（旧单项健康）与 2（按天健康）；更高版本拒绝 */
const SUPPORTED_SCHEMA: Record<string, number> = { windows: 2, android: 2 };
const MIN_SCHEMA: Record<string, number> = { windows: 2, android: 1 };
const WINDOWS_ONLINE_MS = 150_000;
const ANDROID_ONLINE_MS = 45 * 60_000;
const DEVICE_RETENTION_DAYS = 30;
const PRUNE_MARKER = 'cache:status-neko:prune';
const PRUNE_INTERVAL_SEC = 3600;

const PLATFORMS: Record<string, true> = {
  'windows-desktop': true,
  'windows-laptop': true,
  'android-phone': true,
  'android-tablet': true,
  android: true,
};
const NETWORK_TYPES: Record<string, true> = {
  wifi: true,
  cellular: true,
  ethernet: true,
  vpn: true,
  bluetooth: true,
  other: true,
  none: true,
};
const RING_MODES: Record<string, true> = { ring: true, vibrate: true, silent: true };

/** 平台家族：`windows-*` / `android-*`（含旧客户端的 `android`） */
const platformFamily = (platform: string) =>
  platform.startsWith('windows') ? 'windows' : 'android';

const TZ_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && TZ_RE.test(value) && Number.isFinite(Date.parse(value));

const isDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  DATE_RE.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00Z`));

const isText = (value: unknown, max = 512): value is string =>
  typeof value === 'string' && value.length <= max;

const isInt = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const isNum = (value: unknown, min = 0, max = 100): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

/** 字符串摘要后逐字节异或，避免直接比较 token 的时序差异 */
const sameToken = async (given: string, expected: string) => {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(given)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i]! ^ right[i]!;
  return diff === 0;
};

const errorResponse = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ ok: false, error: { code, message } }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

const fail = (status: number, code: string, message: string) =>
  errorResponse(status, code, message) as never;

// ── 规范化后的上传数据 ──
interface Battery {
  percent: number | null;
  charging: boolean;
}

interface ScreenUsage {
  date: string;
  screenOnSec: number;
}

interface Media {
  app: string;
  title: string;
  artist: string;
  album: string;
  status: string;
  at: number;
}

interface Resource {
  cpuPct: number;
  memUsedBytes: number;
  memTotalBytes: number;
  gpuPct: number;
  at: number;
}

interface Audio {
  ringMode: string;
  doNotDisturb: boolean;
}

interface HealthStage {
  stage: string;
  start: number;
  end: number;
}

interface HealthSleepSession {
  start: number;
  end: number;
  minutes: number;
  stages: HealthStage[];
}

/** `health.days[]`：按设备本地日期分组的健康数据，字段按权限分别省略 */
interface HealthDay {
  date: string;
  steps?: number;
  heartRate?: { bpm: number; at: number }[];
  sleep?: HealthSleepSession[];
}

interface AppUsage {
  app: string;
  lastUsedAt: number;
}

interface NormalizedPayload {
  battery?: Battery;
  network?: string;
  audio?: Audio;
  screenUsage?: ScreenUsage[] | null;
  media?: Media | null;
  resource?: Resource;
  healthDays?: HealthDay[];
  apps?: AppUsage[];
}

/** D1 `status_devices.payload` 的形状；每段自带采样时间，合并时逐段比较 */
interface DevicePayload {
  battery?: Battery & { at: number };
  network?: { type: string; at: number };
  audio?: Audio & { at: number };
  media?: Media;
  resource?: Resource;
}

/**
 * 校验 payload。`undefined` 表示字段未出现（保留旧值），`null` 表示显式清空。
 * 所有时间必须带时区；`sentAt` 与采样时间允许 ±24 小时偏差，应用最后使用时间允许回溯到保留窗口。
 */
const parsePayload = (
  family: string,
  payload: unknown,
  now: number,
): { ok: true; data: NormalizedPayload } | { ok: false; message: string } => {
  if (!isPlainObject(payload)) return { ok: false, message: 'payload must be an object' };
  const out: NormalizedPayload = {};

  if (family === 'android') {
    if ('battery' in payload) {
      const battery = payload.battery;
      if (!isPlainObject(battery))
        return { ok: false, message: 'payload.battery must be an object' };
      if (battery.percent !== null && !isInt(battery.percent, 0, 100)) {
        return { ok: false, message: 'payload.battery.percent must be null or 0..100' };
      }
      if (typeof battery.charging !== 'boolean') {
        return { ok: false, message: 'payload.battery.charging must be a boolean' };
      }
      out.battery = {
        percent: battery.percent as number | null,
        charging: battery.charging,
      };
    }

    if ('network' in payload) {
      const network = payload.network;
      if (!isPlainObject(network) || !isText(network.type, 32)) {
        return { ok: false, message: 'payload.network.type must be a string' };
      }
      const type = network.type.toLowerCase();
      if (!Object.hasOwn(NETWORK_TYPES, type)) {
        return { ok: false, message: 'payload.network.type is not a known type' };
      }
      out.network = type;
    }

    if ('audio' in payload) {
      const audio = payload.audio;
      if (
        !isPlainObject(audio) ||
        typeof audio.ringMode !== 'string' ||
        !Object.hasOwn(RING_MODES, audio.ringMode) ||
        typeof audio.doNotDisturb !== 'boolean'
      ) {
        return { ok: false, message: 'payload.audio is invalid' };
      }
      out.audio = { ringMode: audio.ringMode, doNotDisturb: audio.doNotDisturb };
    }

    if ('screenUsage' in payload) {
      const usage = payload.screenUsage;
      if (usage === null) {
        out.screenUsage = null;
      } else {
        if (!Array.isArray(usage) || usage.length > MAX_SCREEN) {
          return {
            ok: false,
            message: `payload.screenUsage must contain at most ${MAX_SCREEN} items`,
          };
        }
        const items: ScreenUsage[] = [];
        for (const item of usage) {
          if (!isPlainObject(item) || !isDate(item.date) || !isInt(item.screenOnSec)) {
            return { ok: false, message: 'payload.screenUsage item is invalid' };
          }
          items.push({ date: item.date, screenOnSec: item.screenOnSec });
        }
        items.sort((a, b) => a.date.localeCompare(b.date));
        out.screenUsage = items;
      }
    }

    if ('health' in payload) {
      const health = payload.health;
      if (!isPlainObject(health)) return { ok: false, message: 'payload.health must be an object' };
      // schemaVersion 1 的单项健康字段已废弃：没有 `days` 时按未知字段忽略
      if ('days' in health) {
        const days = health.days;
        if (!Array.isArray(days) || days.length > MAX_SCREEN) {
          return {
            ok: false,
            message: `payload.health.days must contain at most ${MAX_SCREEN} items`,
          };
        }
        const parsedDays: HealthDay[] = [];
        for (const item of days) {
          if (!isPlainObject(item) || !isDate(item.date)) {
            return { ok: false, message: 'payload.health.days item is invalid' };
          }
          const day: HealthDay = { date: item.date };

          if (item.steps !== undefined) {
            if (!isInt(item.steps)) {
              return { ok: false, message: 'payload.health.days[].steps is invalid' };
            }
            day.steps = item.steps;
          }

          if (item.heartRate !== undefined) {
            if (!Array.isArray(item.heartRate)) {
              return { ok: false, message: 'payload.health.days[].heartRate is invalid' };
            }
            const samples: { bpm: number; at: number }[] = [];
            for (const sample of item.heartRate) {
              if (!isPlainObject(sample) || !isInt(sample.bpm, 1) || !isTime(sample.at)) {
                return { ok: false, message: 'payload.health.days[].heartRate item is invalid' };
              }
              samples.push({ bpm: sample.bpm, at: Date.parse(sample.at) });
            }
            samples.sort((a, b) => a.at - b.at);
            day.heartRate = samples;
          }

          if (item.sleep !== undefined) {
            if (!Array.isArray(item.sleep)) {
              return { ok: false, message: 'payload.health.days[].sleep is invalid' };
            }
            const sessions: HealthSleepSession[] = [];
            for (const session of item.sleep) {
              if (
                !isPlainObject(session) ||
                !isTime(session.start) ||
                !isTime(session.end) ||
                !isInt(session.minutes) ||
                !Array.isArray(session.stages)
              ) {
                return { ok: false, message: 'payload.health.days[].sleep item is invalid' };
              }
              const stages: HealthStage[] = [];
              for (const stage of session.stages) {
                if (
                  !isPlainObject(stage) ||
                  !isText(stage.stage, 32) ||
                  !isTime(stage.start) ||
                  !isTime(stage.end)
                ) {
                  return {
                    ok: false,
                    message: 'payload.health.days[].sleep.stages item is invalid',
                  };
                }
                stages.push({
                  stage: stage.stage,
                  start: Date.parse(stage.start),
                  end: Date.parse(stage.end),
                });
              }
              sessions.push({
                start: Date.parse(session.start),
                end: Date.parse(session.end),
                minutes: session.minutes,
                stages,
              });
            }
            sessions.sort((a, b) => a.start - b.start);
            day.sleep = sessions;
          }

          parsedDays.push(day);
        }
        parsedDays.sort((a, b) => a.date.localeCompare(b.date));
        out.healthDays = parsedDays;
      }
    }
  } else {
    if ('media' in payload) {
      const media = payload.media;
      if (media === null) {
        out.media = null;
      } else {
        if (
          !isPlainObject(media) ||
          !isText(media.app) ||
          !isText(media.title) ||
          !isText(media.artist) ||
          !isText(media.album) ||
          typeof media.status !== 'string' ||
          media.status.length > 32 ||
          !isTime(media.at)
        ) {
          return { ok: false, message: 'payload.media is invalid' };
        }
        const at = Date.parse(media.at);
        if (Math.abs(at - now) > DAY) {
          return { ok: false, message: 'payload.media.at is outside ±24h' };
        }
        out.media = {
          app: media.app,
          title: media.title,
          artist: media.artist,
          album: media.album,
          status: media.status,
          at,
        };
      }
    }

    if ('resource' in payload) {
      const resource = payload.resource;
      if (
        !isPlainObject(resource) ||
        !isNum(resource.cpuPct) ||
        !isInt(resource.memUsedBytes) ||
        !isInt(resource.memTotalBytes) ||
        !isNum(resource.gpuPct) ||
        !isTime(resource.at)
      ) {
        return { ok: false, message: 'payload.resource is invalid' };
      }
      const at = Date.parse(resource.at);
      if (Math.abs(at - now) > DAY) {
        return { ok: false, message: 'payload.resource.at is outside ±24h' };
      }
      out.resource = {
        cpuPct: resource.cpuPct,
        memUsedBytes: resource.memUsedBytes,
        memTotalBytes: resource.memTotalBytes,
        gpuPct: resource.gpuPct,
        at,
      };
    }

    if ('apps' in payload) {
      const apps = payload.apps;
      if (!isPlainObject(apps)) {
        return { ok: false, message: 'payload.apps must be an object' };
      }
      const entries = Object.entries(apps);
      if (entries.length > MAX_APPS) {
        return { ok: false, message: `payload.apps must contain at most ${MAX_APPS} items` };
      }
      const items: AppUsage[] = [];
      for (const [app, value] of entries) {
        if (app.length === 0 || !isText(app) || !isTime(value)) {
          return { ok: false, message: 'payload.apps item is invalid' };
        }
        const lastUsedAt = Date.parse(value);
        if (lastUsedAt > now + DAY) {
          return { ok: false, message: 'payload.apps item is in the future' };
        }
        // 超出保留窗口的旧记录直接丢弃，避免长期不用的应用占满设备列表
        if (lastUsedAt < now - RETENTION_DAYS * DAY) continue;
        items.push({ app, lastUsedAt });
      }
      out.apps = items;
    }
  }

  return { ok: true, data: out };
};

// ── D1 行 ──
interface DeviceRow {
  platform: string;
  device_name: string;
  custom_name: string | null;
  client_version: string | null;
  last_seen_at: number;
  payload: string;
}

const readPayload = (raw: string | null | undefined): DevicePayload => {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    return isPlainObject(value) ? (value as DevicePayload) : {};
  } catch {
    return {};
  }
};

/** 逐段合并：字段未出现时保留旧值，`media: null` 清空，时间不早于已存值才覆盖 */
const mergePayload = (
  current: DevicePayload,
  incoming: NormalizedPayload,
  sentAt: number,
): DevicePayload => {
  const next: DevicePayload = { ...current };

  if (incoming.battery && sentAt >= (current.battery?.at ?? Number.NEGATIVE_INFINITY)) {
    next.battery = { ...incoming.battery, at: sentAt };
  }
  if (
    incoming.network !== undefined &&
    sentAt >= (current.network?.at ?? Number.NEGATIVE_INFINITY)
  ) {
    next.network = { type: incoming.network, at: sentAt };
  }
  if (incoming.audio && sentAt >= (current.audio?.at ?? Number.NEGATIVE_INFINITY)) {
    next.audio = { ...incoming.audio, at: sentAt };
  }
  if (
    incoming.resource &&
    incoming.resource.at >= (current.resource?.at ?? Number.NEGATIVE_INFINITY)
  ) {
    next.resource = incoming.resource;
  }
  if (incoming.media === null) {
    if (sentAt >= (current.media?.at ?? Number.NEGATIVE_INFINITY)) delete next.media;
  } else if (
    incoming.media &&
    incoming.media.at >= (current.media?.at ?? Number.NEGATIVE_INFINITY)
  ) {
    next.media = incoming.media;
  }

  return next;
};

const DEVICE_UPSERT = `INSERT INTO status_devices (
  platform, device_name, custom_name, client_version, last_seen_at, payload
) VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(platform, device_name) DO UPDATE SET
  custom_name = excluded.custom_name,
  client_version = excluded.client_version,
  last_seen_at = excluded.last_seen_at,
  payload = excluded.payload`;

const chunk = <T>(items: T[], size: number) => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const appStatements = (db: D1Database, rows: AppUsage[], platform: string, device: string) =>
  chunk(rows, 20).map((part) => {
    const placeholders = part.map(() => '(?, ?, ?, ?)').join(', ');
    const binds = part.flatMap((item) => [platform, device, item.app, item.lastUsedAt]);
    return db
      .prepare(
        `INSERT INTO status_app_usage (platform, device_name, app, last_used_at)
         VALUES ${placeholders}
         ON CONFLICT(platform, device_name, app) DO UPDATE SET
           last_used_at = MAX(status_app_usage.last_used_at, excluded.last_used_at)
         WHERE excluded.last_used_at > status_app_usage.last_used_at`,
      )
      .bind(...binds);
  });

const screenStatements = (db: D1Database, rows: ScreenUsage[], platform: string, device: string) =>
  chunk(rows, 20).map((part) => {
    const placeholders = part.map(() => '(?, ?, ?, ?)').join(', ');
    const binds = part.flatMap((item) => [platform, device, item.date, item.screenOnSec]);
    return db
      .prepare(
        `INSERT INTO status_screen_usage (platform, device_name, date, screen_on_sec)
         VALUES ${placeholders}
         ON CONFLICT(platform, device_name, date) DO UPDATE SET screen_on_sec = excluded.screen_on_sec
         WHERE excluded.screen_on_sec <> status_screen_usage.screen_on_sec`,
      )
      .bind(...binds);
  });

/** 按天 upsert，字段级合并：本次未出现的 steps / heartRate / sleep 保留旧值 */
const healthStatements = (
  db: D1Database,
  days: HealthDay[],
  platform: string,
  device: string,
  updatedAt: number,
) =>
  days.map((day) =>
    db
      .prepare(
        `INSERT INTO status_health_days (platform, device_name, date, steps, heart_rate, sleep, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(platform, device_name, date) DO UPDATE SET
           steps = COALESCE(excluded.steps, status_health_days.steps),
           heart_rate = COALESCE(excluded.heart_rate, status_health_days.heart_rate),
           sleep = COALESCE(excluded.sleep, status_health_days.sleep),
           updated_at = excluded.updated_at`,
      )
      .bind(
        platform,
        device,
        day.date,
        day.steps ?? null,
        day.heartRate ? JSON.stringify(day.heartRate) : null,
        day.sleep ? JSON.stringify(day.sleep) : null,
        updatedAt,
      ),
  );

/** 清理过期数据：应用最后使用、屏幕时间与健康数据保留 7 天，设备 30 天未上报即删。 */
export const pruneStatusNeko = async (env: Env, now = Date.now()) => {
  const cutoff = now - RETENTION_DAYS * DAY;
  const dateCutoff = new Date(cutoff).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM status_app_usage WHERE last_used_at < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM status_screen_usage WHERE date < ?').bind(dateCutoff),
    env.DB.prepare('DELETE FROM status_health_days WHERE date < ?').bind(dateCutoff),
    env.DB.prepare('DELETE FROM status_devices WHERE last_seen_at < ?').bind(
      now - DEVICE_RETENTION_DAYS * DAY,
    ),
  ]);
};

/** 读取时也清理一次，用 KV 标记节流到每小时一次，避免轮询每次都写 D1。 */
const maybePrune = async (env: Env) => {
  if (await env.STATUS_KV.get(PRUNE_MARKER)) return;
  await env.STATUS_KV.put(PRUNE_MARKER, '1', { expirationTtl: PRUNE_INTERVAL_SEC });
  await pruneStatusNeko(env);
};

// ── 客户端上传 ──
export const uploadStatus: H = async (c) => {
  const expected = c.env.AUTH_KEY;
  const token = c.req.header('X-Auth-Token');
  if (!token || !(await sameToken(token, expected))) {
    return fail(401, 'unauthorized', 'missing or invalid X-Auth-Token');
  }

  const raw = await c.req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) {
    return fail(413, 'payload_too_large', `request body exceeds ${MAX_BODY} bytes`);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'invalid_json', 'request body is not valid JSON');
  }
  if (!isPlainObject(body)) return fail(400, 'invalid_payload', 'body must be an object');

  if (!isText(body.client) || !isText(body.version)) {
    return fail(400, 'invalid_payload', 'client and version must be strings');
  }
  if (typeof body.platform !== 'string' || !Object.hasOwn(PLATFORMS, body.platform)) {
    return fail(400, 'invalid_payload', 'platform is not supported');
  }
  const family = platformFamily(body.platform);
  const schema = SUPPORTED_SCHEMA[family]!;
  if (typeof body.schemaVersion !== 'number' || !Number.isInteger(body.schemaVersion)) {
    return fail(400, 'invalid_payload', 'schemaVersion must be an integer');
  }
  if (body.schemaVersion > schema) {
    return fail(400, 'unsupported_schema', 'schemaVersion is newer than this server');
  }
  if (body.schemaVersion < MIN_SCHEMA[family]!) {
    return fail(
      400,
      'invalid_payload',
      `schemaVersion for ${body.platform} must be between ${MIN_SCHEMA[family]} and ${schema}`,
    );
  }
  if (!isText(body.deviceName) || body.deviceName.length === 0) {
    return fail(400, 'invalid_payload', 'deviceName must be 1–512 characters');
  }
  if (body.customName !== undefined && body.customName !== null && !isText(body.customName)) {
    return fail(400, 'invalid_payload', 'customName must be at most 512 characters');
  }
  if (!isTime(body.sentAt)) {
    return fail(400, 'invalid_payload', 'sentAt must be RFC 3339 with timezone');
  }
  const now = Date.now();
  const sentAt = Date.parse(body.sentAt);
  if (Math.abs(sentAt - now) > DAY) {
    return fail(400, 'invalid_payload', 'sentAt is outside ±24h');
  }
  if (body.mode !== undefined && body.mode !== 'merge' && body.mode !== 'overwrite') {
    return fail(400, 'invalid_payload', 'mode must be merge or overwrite');
  }
  const parsed = parsePayload(family, body.payload, now);
  if (!parsed.ok) return fail(400, 'invalid_payload', parsed.message);
  const payload = parsed.data;
  const mode = body.mode === 'overwrite' ? 'overwrite' : 'merge';

  const platform = body.platform;
  const deviceName = body.deviceName;
  const db = c.env.DB;
  const existing = await db
    .prepare(
      'SELECT platform, device_name, custom_name, client_version, last_seen_at, payload FROM status_devices WHERE platform = ? AND device_name = ?',
    )
    .bind(platform, deviceName)
    .first<DeviceRow>();

  // overwrite 从空快照开始；merge 从旧 payload 开始，未出现的字段保持原值
  const merged = mergePayload(
    mode === 'merge' ? readPayload(existing?.payload) : {},
    payload,
    sentAt,
  );

  let customName: string | null;
  if (body.customName === undefined) {
    customName = mode === 'merge' ? (existing?.custom_name ?? null) : null;
  } else {
    const custom = typeof body.customName === 'string' ? body.customName.trim() : '';
    customName = custom.length > 0 ? custom : null;
  }

  // 在线判定用服务端收到请求的时间，客户端 sentAt 只参与数据合并，避免设备时钟偏差
  const lastSeenAt = Math.max(existing?.last_seen_at ?? 0, now);

  const statements: D1PreparedStatement[] = [];
  if (mode === 'overwrite') {
    statements.push(
      db
        .prepare('DELETE FROM status_app_usage WHERE platform = ? AND device_name = ?')
        .bind(platform, deviceName),
      db
        .prepare('DELETE FROM status_screen_usage WHERE platform = ? AND device_name = ?')
        .bind(platform, deviceName),
      db
        .prepare('DELETE FROM status_health_days WHERE platform = ? AND device_name = ?')
        .bind(platform, deviceName),
    );
  }
  statements.push(
    db
      .prepare(DEVICE_UPSERT)
      .bind(platform, deviceName, customName, body.version, lastSeenAt, JSON.stringify(merged)),
  );
  if (payload.screenUsage && payload.screenUsage.length > 0) {
    statements.push(...screenStatements(db, payload.screenUsage, platform, deviceName));
  }
  if (payload.healthDays && payload.healthDays.length > 0) {
    statements.push(...healthStatements(db, payload.healthDays, platform, deviceName, now));
  }
  if (payload.apps && payload.apps.length > 0) {
    statements.push(...appStatements(db, payload.apps, platform, deviceName));
  }
  await db.batch(statements);
  await maybePrune(c.env).catch(() => {});

  return c.json(
    {
      ok: true,
      mode,
      platform,
      deviceName,
      receivedAt: new Date(now).toISOString(),
      applied:
        family === 'android'
          ? {
              screenUsage: payload.screenUsage?.length ?? 0,
              health: payload.healthDays?.length ?? 0,
            }
          : { apps: payload.apps?.length ?? 0 },
    },
    200,
    { 'cache-control': 'no-store' },
  );
};

// ── 公开读取 ──
const stripExt = (app: string) => app.replace(/\.[^./\\]+$/, '') || app;

const displayName = (app: string, alias: string | null) =>
  alias && alias.trim().length > 0 ? alias : stripExt(app);

interface UsageRow {
  app: string;
  alias: string | null;
  last_used_at: number;
}

const deviceApps = async (
  env: Env,
  platform: string,
  deviceName: string,
  now: number,
  online: boolean,
) => {
  const day7 = now - 7 * DAY;
  const { results } = await env.DB.prepare(
    `SELECT u.app AS app, a.alias AS alias, u.last_used_at AS last_used_at
     FROM status_app_usage u
     JOIN status_apps a ON a.app = u.app AND a.enabled = 1
     WHERE u.platform = ?1 AND u.device_name = ?2 AND u.last_used_at > ?3
     ORDER BY u.last_used_at DESC
     LIMIT ?4`,
  )
    .bind(platform, deviceName, day7, APP_LIMIT)
    .all<UsageRow>();

  const newest = results[0];
  const current =
    online && newest && newest.last_used_at >= now - WINDOWS_ONLINE_MS ? newest.app : null;

  return results.map((item) => ({
    name: displayName(item.app, item.alias),
    raw: item.app,
    current: item.app === current,
    lastUsedAt: new Date(item.last_used_at).toISOString(),
  }));
};

export const getStatus: H = async (c) => {
  c.header('cache-control', 'no-store');
  await maybePrune(c.env).catch(() => {});

  const now = Date.now();
  const { results: devices } = await c.env.DB.prepare(
    'SELECT platform, device_name, custom_name, client_version, last_seen_at, payload FROM status_devices ORDER BY last_seen_at DESC',
  ).all<DeviceRow>();

  const snapshots = devices.map((device) => ({ device, snapshot: readPayload(device.payload) }));

  const [city, payloads] = await Promise.all([
    loadCityPayload(c.env),
    Promise.all(
      snapshots.map(async ({ device, snapshot }) => {
        const windows = platformFamily(device.platform) === 'windows';
        const online =
          now - device.last_seen_at <= (windows ? WINDOWS_ONLINE_MS : ANDROID_ONLINE_MS);
        const { results: screen } = await c.env.DB.prepare(
          'SELECT date, screen_on_sec FROM status_screen_usage WHERE platform = ? AND device_name = ? ORDER BY date ASC',
        )
          .bind(device.platform, device.device_name)
          .all<{ date: string; screen_on_sec: number }>();

        const apps = windows
          ? await deviceApps(c.env, device.platform, device.device_name, now, online)
          : [];

        const resource = snapshot.resource;
        const memPct =
          resource && resource.memTotalBytes > 0
            ? Math.round((resource.memUsedBytes / resource.memTotalBytes) * 1000) / 10
            : 0;

        return {
          platform: device.platform,
          name: device.custom_name || device.device_name,
          online,
          lastSeenAt: new Date(device.last_seen_at).toISOString(),
          battery: snapshot.battery
            ? { percent: snapshot.battery.percent, charging: snapshot.battery.charging }
            : null,
          network: snapshot.network?.type ?? null,
          audio: snapshot.audio
            ? { ringMode: snapshot.audio.ringMode, doNotDisturb: snapshot.audio.doNotDisturb }
            : null,
          screenUsage: screen
            .slice(-MAX_SCREEN)
            .map((item) => ({ date: item.date, screenOnSec: item.screen_on_sec })),
          resource: resource
            ? {
                cpuPct: resource.cpuPct,
                memPct,
                memUsedBytes: resource.memUsedBytes,
                memTotalBytes: resource.memTotalBytes,
                gpuPct: resource.gpuPct,
                at: new Date(resource.at).toISOString(),
              }
            : null,
          apps,
        };
      }),
    ),
  ]);

  let music: {
    device: string | null;
    platform: string;
    app: string;
    title: string;
    artist: string;
    album: string;
    status: string;
    at: string;
  } | null = null;
  for (const { device, snapshot } of snapshots) {
    const media = snapshot.media;
    if (!media?.title) continue;
    if (music && Date.parse(music.at) >= media.at) continue;
    music = {
      device: device.custom_name || device.device_name,
      platform: device.platform,
      app: media.app ?? '',
      title: media.title,
      artist: media.artist ?? '',
      album: media.album ?? '',
      status: media.status ?? '',
      at: new Date(media.at).toISOString(),
    };
  }

  return c.json({ city, devices: payloads, music });
};

const parseJson = <T>(raw: string | null): T | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/** 健康面板：返回最近更新的那台设备的按天健康数据（最近 8 天） */
export const getStatusHealth: H = async (c) => {
  const requested = Number(c.req.query('days'));
  const count = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 1), RETENTION_DAYS)
    : RETENTION_DAYS;
  const cutoff = new Date(Date.now() - (count - 1) * DAY).toISOString().slice(0, 10);

  const owner = await c.env.DB.prepare(
    `SELECT platform, device_name FROM status_health_days
     WHERE date >= ? ORDER BY updated_at DESC LIMIT 1`,
  )
    .bind(cutoff)
    .first<{ platform: string; device_name: string }>();

  c.header('cache-control', 'public, max-age=60');
  if (!owner) return c.json({ days: [], updatedAt: null });

  const { results } = await c.env.DB.prepare(
    `SELECT date, steps, heart_rate, sleep, updated_at FROM status_health_days
     WHERE platform = ? AND device_name = ? AND date >= ? ORDER BY date ASC`,
  )
    .bind(owner.platform, owner.device_name, cutoff)
    .all<{
      date: string;
      steps: number | null;
      heart_rate: string | null;
      sleep: string | null;
      updated_at: number;
    }>();

  const iso = (ms: number) => new Date(ms).toISOString();
  const days = results.map((row) => {
    const day: {
      date: string;
      steps?: number;
      heartRate?: { bpm: number; at: string }[];
      sleep?: {
        start: string;
        end: string;
        minutes: number;
        stages: { stage: string; start: string; end: string }[];
      }[];
    } = { date: row.date };

    if (row.steps !== null) day.steps = row.steps;

    const heartRate = parseJson<{ bpm: number; at: number }[]>(row.heart_rate);
    if (heartRate)
      day.heartRate = heartRate.map((sample) => ({ bpm: sample.bpm, at: iso(sample.at) }));

    const sleep = parseJson<HealthSleepSession[]>(row.sleep);
    if (sleep) {
      day.sleep = sleep.map((session) => ({
        start: iso(session.start),
        end: iso(session.end),
        minutes: session.minutes,
        stages: session.stages.map((stage) => ({
          stage: stage.stage,
          start: iso(stage.start),
          end: iso(stage.end),
        })),
      }));
    }

    return day;
  });

  return c.json({
    days,
    updatedAt: results.length ? iso(Math.max(...results.map((row) => row.updated_at))) : null,
  });
};

// ── 管理端白名单 ──
interface AdminUsageRow {
  app: string;
  last_used_at: number;
}

export const getStatusApps: H = async (c) => {
  const day7 = Date.now() - 7 * DAY;
  const [{ results: usage }, { results: whitelist }] = await Promise.all([
    c.env.DB.prepare(
      `SELECT app, MAX(last_used_at) AS last_used_at
       FROM status_app_usage
       WHERE last_used_at > ?
       GROUP BY app`,
    )
      .bind(day7)
      .all<AdminUsageRow>(),
    c.env.DB.prepare('SELECT app, alias, enabled FROM status_apps').all<{
      app: string;
      alias: string | null;
      enabled: number;
    }>(),
  ]);

  const usageMap = new Map(usage.map((item) => [item.app, item]));
  const rows = new Map<
    string,
    {
      app: string;
      display: string;
      alias: string | null;
      enabled: boolean;
      lastUsedAt: string | null;
    }
  >();

  const lastUsed = (app: string) => {
    const item = usageMap.get(app);
    return item ? new Date(item.last_used_at).toISOString() : null;
  };

  for (const item of whitelist) {
    rows.set(item.app, {
      app: item.app,
      display: displayName(item.app, item.alias),
      alias: item.alias,
      enabled: item.enabled === 1,
      lastUsedAt: lastUsed(item.app),
    });
  }
  for (const item of usage) {
    if (rows.has(item.app)) continue;
    rows.set(item.app, {
      app: item.app,
      display: stripExt(item.app),
      alias: null,
      enabled: false,
      lastUsedAt: new Date(item.last_used_at).toISOString(),
    });
  }

  return c.json({
    apps: [...rows.values()].sort(
      (a, b) =>
        Number(b.enabled) - Number(a.enabled) ||
        (Date.parse(b.lastUsedAt ?? '') || 0) - (Date.parse(a.lastUsedAt ?? '') || 0) ||
        a.app.localeCompare(b.app),
    ),
  });
};

export const putStatusApp: H = async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ message: 'Invalid body' }, 400);
  }
  if (!isPlainObject(body) || !isText(body.app) || body.app.length === 0) {
    return c.json({ message: 'app is required' }, 400);
  }
  if (body.alias !== undefined && body.alias !== null && !isText(body.alias)) {
    return c.json({ message: 'alias must be at most 512 characters' }, 400);
  }
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
    return c.json({ message: 'enabled must be a boolean' }, 400);
  }

  const alias = typeof body.alias === 'string' ? body.alias : null;
  const enabled = typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : 1;
  await c.env.DB.prepare(
    `INSERT INTO status_apps (app, alias, enabled, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(app) DO UPDATE SET
       alias = COALESCE(excluded.alias, status_apps.alias),
       enabled = excluded.enabled,
       updated_at = excluded.updated_at`,
  )
    .bind(body.app, alias, enabled, Date.now())
    .run();
  return c.json({ ok: true });
};

export const deleteStatusApp: H = async (c) => {
  const app = c.req.query('app');
  if (!app) return c.json({ message: 'app is required' }, 400);
  await c.env.DB.prepare('DELETE FROM status_apps WHERE app = ?').bind(app).run();
  return c.json({ ok: true });
};
