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
const MAX_BODY = 256 * 1024;
const MAX_FOREGROUND = 1000;
const MAX_SCREEN = 7;
const APP_LIMIT = 8;
const WINDOWS_ONLINE_MS = 90_000;
const ANDROID_ONLINE_MS = 45 * 60_000;
const DEVICE_RETENTION_DAYS = 30;
const PRUNE_MARKER = 'cache:status-neko:prune';
const PRUNE_INTERVAL_SEC = 3600;

const PLATFORMS: Record<string, true> = {
  'windows-desktop': true,
  'windows-laptop': true,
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

interface Foreground {
  app: string;
  title: string;
  startedAt: number;
  endedAt: number;
}

interface NormalizedPayload {
  battery?: Battery;
  network?: string;
  screenUsage?: ScreenUsage[] | null;
  media?: Media | null;
  resource?: Resource;
  foreground?: Foreground[];
}

/**
 * 校验 payload。`undefined` 表示字段未出现（保留旧值），`null` 表示显式清空。
 * 所有时间必须带时区；`sentAt` 与采样时间允许 ±24 小时偏差，前台区间允许回溯到保留窗口。
 */
const parsePayload = (
  platform: string,
  payload: unknown,
  now: number,
): { ok: true; data: NormalizedPayload } | { ok: false; message: string } => {
  if (!isPlainObject(payload)) return { ok: false, message: 'payload must be an object' };
  const out: NormalizedPayload = {};

  if (platform === 'android') {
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

    if ('foreground' in payload) {
      const list = payload.foreground;
      if (!Array.isArray(list) || list.length > MAX_FOREGROUND) {
        return {
          ok: false,
          message: `payload.foreground must contain at most ${MAX_FOREGROUND} items`,
        };
      }
      const items: Foreground[] = [];
      for (const item of list) {
        if (
          !isPlainObject(item) ||
          !isText(item.app) ||
          item.app.length === 0 ||
          !isText(item.title) ||
          !isTime(item.startedAt) ||
          !isTime(item.endedAt)
        ) {
          return { ok: false, message: 'payload.foreground item is invalid' };
        }
        const startedAt = Date.parse(item.startedAt);
        const endedAt = Date.parse(item.endedAt);
        if (startedAt > endedAt) {
          return { ok: false, message: 'payload.foreground item ends before it starts' };
        }
        if (endedAt > now + DAY) {
          return { ok: false, message: 'payload.foreground item is in the future' };
        }
        // 超出保留窗口的旧区间直接忽略，避免覆盖上传因本地窗口更长而整包被拒
        if (endedAt <= now - RETENTION_DAYS * DAY) continue;
        items.push({ app: item.app, title: item.title, startedAt, endedAt });
      }
      out.foreground = items;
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
  battery_percent: number | null;
  battery_charging: number | null;
  battery_at: number | null;
  network_type: string | null;
  network_at: number | null;
  media_app: string | null;
  media_title: string | null;
  media_artist: string | null;
  media_album: string | null;
  media_status: string | null;
  media_at: number | null;
  cpu_pct: number | null;
  mem_used_bytes: number | null;
  mem_total_bytes: number | null;
  gpu_pct: number | null;
  resource_at: number | null;
}

const emptyDevice = (platform: string, deviceName: string, sentAt: number): DeviceRow => ({
  platform,
  device_name: deviceName,
  custom_name: null,
  client_version: null,
  last_seen_at: sentAt,
  battery_percent: null,
  battery_charging: null,
  battery_at: null,
  network_type: null,
  network_at: null,
  media_app: null,
  media_title: null,
  media_artist: null,
  media_album: null,
  media_status: null,
  media_at: null,
  cpu_pct: null,
  mem_used_bytes: null,
  mem_total_bytes: null,
  gpu_pct: null,
  resource_at: null,
});

const DEVICE_UPSERT = `INSERT INTO status_devices (
  platform, device_name, custom_name, client_version, last_seen_at,
  battery_percent, battery_charging, battery_at, network_type, network_at,
  media_app, media_title, media_artist, media_album, media_status, media_at,
  cpu_pct, mem_used_bytes, mem_total_bytes, gpu_pct, resource_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(platform, device_name) DO UPDATE SET
  custom_name = excluded.custom_name,
  client_version = excluded.client_version,
  last_seen_at = excluded.last_seen_at,
  battery_percent = excluded.battery_percent,
  battery_charging = excluded.battery_charging,
  battery_at = excluded.battery_at,
  network_type = excluded.network_type,
  network_at = excluded.network_at,
  media_app = excluded.media_app,
  media_title = excluded.media_title,
  media_artist = excluded.media_artist,
  media_album = excluded.media_album,
  media_status = excluded.media_status,
  media_at = excluded.media_at,
  cpu_pct = excluded.cpu_pct,
  mem_used_bytes = excluded.mem_used_bytes,
  mem_total_bytes = excluded.mem_total_bytes,
  gpu_pct = excluded.gpu_pct,
  resource_at = excluded.resource_at`;

const deviceBinds = (row: DeviceRow) => [
  row.platform,
  row.device_name,
  row.custom_name,
  row.client_version,
  row.last_seen_at,
  row.battery_percent,
  row.battery_charging,
  row.battery_at,
  row.network_type,
  row.network_at,
  row.media_app,
  row.media_title,
  row.media_artist,
  row.media_album,
  row.media_status,
  row.media_at,
  row.cpu_pct,
  row.mem_used_bytes,
  row.mem_total_bytes,
  row.gpu_pct,
  row.resource_at,
];

const chunk = <T>(items: T[], size: number) => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const foregroundStatements = (
  db: D1Database,
  rows: Foreground[],
  platform: string,
  device: string,
) =>
  chunk(rows, 16).map((part) => {
    const placeholders = part.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
    const binds = part.flatMap((item) => [
      platform,
      device,
      item.app,
      item.startedAt,
      item.endedAt,
      item.title,
    ]);
    return db
      .prepare(
        `INSERT INTO status_foreground (platform, device_name, app, started_at, ended_at, title)
         VALUES ${placeholders}
         ON CONFLICT(platform, device_name, app, started_at) DO UPDATE SET
           ended_at = MAX(status_foreground.ended_at, excluded.ended_at),
           title = CASE WHEN excluded.title <> '' THEN excluded.title ELSE status_foreground.title END`,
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
         ON CONFLICT(platform, device_name, date) DO UPDATE SET screen_on_sec = excluded.screen_on_sec`,
      )
      .bind(...binds);
  });

/** 清理过期数据：前台区间与屏幕时间保留 7 天，设备 30 天未上报即删。 */
export const pruneStatusNeko = async (env: Env, now = Date.now()) => {
  const cutoff = now - RETENTION_DAYS * DAY;
  const dateCutoff = new Date(cutoff).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM status_foreground WHERE ended_at < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM status_screen_usage WHERE date < ?').bind(dateCutoff),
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

  if (body.schemaVersion !== 1) {
    if (typeof body.schemaVersion === 'number' && body.schemaVersion > 1) {
      return fail(400, 'unsupported_schema', 'schemaVersion is newer than this server');
    }
    return fail(400, 'invalid_payload', 'schemaVersion must be 1');
  }
  if (!isText(body.client) || !isText(body.version)) {
    return fail(400, 'invalid_payload', 'client and version must be strings');
  }
  if (typeof body.platform !== 'string' || !Object.hasOwn(PLATFORMS, body.platform)) {
    return fail(400, 'invalid_payload', 'platform is not supported');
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
  const parsed = parsePayload(body.platform, body.payload, now);
  if (!parsed.ok) return fail(400, 'invalid_payload', parsed.message);
  const payload = parsed.data;
  const mode = body.mode === 'overwrite' ? 'overwrite' : 'merge';

  const platform = body.platform;
  const deviceName = body.deviceName;
  const db = c.env.DB;
  const existing = await db
    .prepare('SELECT * FROM status_devices WHERE platform = ? AND device_name = ?')
    .bind(platform, deviceName)
    .first<DeviceRow>();

  // overwrite 从空快照开始；merge 从旧行开始，未出现的字段保持原值
  const row =
    mode === 'overwrite'
      ? emptyDevice(platform, deviceName, sentAt)
      : { ...(existing ?? emptyDevice(platform, deviceName, sentAt)) };
  row.client_version = body.version;
  if (body.customName !== undefined) {
    const custom = typeof body.customName === 'string' ? body.customName.trim() : '';
    row.custom_name = custom.length > 0 ? custom : null;
  }
  row.last_seen_at = Math.max(existing?.last_seen_at ?? 0, sentAt);

  if (payload.battery && sentAt >= (row.battery_at ?? Number.NEGATIVE_INFINITY)) {
    row.battery_percent = payload.battery.percent;
    row.battery_charging = payload.battery.charging ? 1 : 0;
    row.battery_at = sentAt;
  }
  if (payload.network !== undefined && sentAt >= (row.network_at ?? Number.NEGATIVE_INFINITY)) {
    row.network_type = payload.network;
    row.network_at = sentAt;
  }
  if (payload.resource && payload.resource.at >= (row.resource_at ?? Number.NEGATIVE_INFINITY)) {
    row.cpu_pct = payload.resource.cpuPct;
    row.mem_used_bytes = payload.resource.memUsedBytes;
    row.mem_total_bytes = payload.resource.memTotalBytes;
    row.gpu_pct = payload.resource.gpuPct;
    row.resource_at = payload.resource.at;
  }
  if (payload.media === null) {
    if (sentAt >= (row.media_at ?? Number.NEGATIVE_INFINITY)) {
      row.media_app = null;
      row.media_title = null;
      row.media_artist = null;
      row.media_album = null;
      row.media_status = null;
      row.media_at = sentAt;
    }
  } else if (payload.media && payload.media.at >= (row.media_at ?? Number.NEGATIVE_INFINITY)) {
    row.media_app = payload.media.app;
    row.media_title = payload.media.title;
    row.media_artist = payload.media.artist;
    row.media_album = payload.media.album;
    row.media_status = payload.media.status;
    row.media_at = payload.media.at;
  }

  const statements: D1PreparedStatement[] = [];
  if (mode === 'overwrite') {
    statements.push(
      db
        .prepare('DELETE FROM status_foreground WHERE platform = ? AND device_name = ?')
        .bind(platform, deviceName),
      db
        .prepare('DELETE FROM status_screen_usage WHERE platform = ? AND device_name = ?')
        .bind(platform, deviceName),
    );
  }
  statements.push(db.prepare(DEVICE_UPSERT).bind(...deviceBinds(row)));
  if (payload.screenUsage && payload.screenUsage.length > 0) {
    statements.push(...screenStatements(db, payload.screenUsage, platform, deviceName));
  }
  if (payload.foreground && payload.foreground.length > 0) {
    statements.push(...foregroundStatements(db, payload.foreground, platform, deviceName));
  }
  await db.batch(statements);
  await pruneStatusNeko(c.env, now).catch(() => {});

  return c.json(
    {
      ok: true,
      mode,
      platform,
      deviceName,
      receivedAt: new Date(now).toISOString(),
      applied: {
        foreground: payload.foreground?.length ?? 0,
        screenUsage: payload.screenUsage?.length ?? 0,
      },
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
  last_ended: number;
  sec24: number;
  sec7: number;
}

const deviceApps = async (
  env: Env,
  platform: string,
  deviceName: string,
  now: number,
  online: boolean,
) => {
  const day24 = now - DAY;
  const day7 = now - 7 * DAY;
  const { results } = await env.DB.prepare(
    `SELECT f.app AS app, a.alias AS alias, MAX(f.ended_at) AS last_ended,
       SUM(CASE WHEN f.ended_at > ?1 AND f.started_at < ?2
         THEN MIN(f.ended_at, ?2) - MAX(f.started_at, ?1) ELSE 0 END) AS sec24,
       SUM(CASE WHEN f.ended_at > ?3 AND f.started_at < ?2
         THEN MIN(f.ended_at, ?2) - MAX(f.started_at, ?3) ELSE 0 END) AS sec7
     FROM status_foreground f
     JOIN status_apps a ON a.app = f.app AND a.enabled = 1
     WHERE f.platform = ?4 AND f.device_name = ?5 AND f.ended_at > ?3
     GROUP BY f.app, a.alias`,
  )
    .bind(day24, now, day7, platform, deviceName)
    .all<UsageRow>();

  const current = online
    ? (results
        .filter((item) => item.last_ended >= now - WINDOWS_ONLINE_MS)
        .sort((a, b) => b.last_ended - a.last_ended)[0]?.app ?? null)
    : null;

  return results
    .filter((item) => item.sec7 > 0)
    .map((item) => ({
      name: displayName(item.app, item.alias),
      raw: item.app,
      current: item.app === current,
      sec24h: Math.round(item.sec24 / 1000),
      sec7d: Math.round(item.sec7 / 1000),
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || b.sec7d - a.sec7d)
    .slice(0, APP_LIMIT);
};

export const getStatus: H = async (c) => {
  c.header('cache-control', 'no-store');
  await maybePrune(c.env).catch(() => {});

  const now = Date.now();
  const { results: devices } = await c.env.DB.prepare(
    'SELECT * FROM status_devices ORDER BY last_seen_at DESC',
  ).all<DeviceRow>();

  const [city, payloads] = await Promise.all([
    loadCityPayload(c.env),
    Promise.all(
      devices.map(async (device) => {
        const windows = device.platform.startsWith('windows');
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

        const memPct =
          device.mem_total_bytes && device.mem_total_bytes > 0 && device.mem_used_bytes !== null
            ? Math.round((device.mem_used_bytes / device.mem_total_bytes) * 1000) / 10
            : 0;

        return {
          platform: device.platform,
          name: device.custom_name,
          online,
          lastSeenAt: new Date(device.last_seen_at).toISOString(),
          battery:
            device.battery_percent === null && device.battery_charging === null
              ? null
              : {
                  percent: device.battery_percent,
                  charging: device.battery_charging === 1,
                },
          network: device.network_type,
          screenUsage: screen
            .slice(-MAX_SCREEN)
            .map((item) => ({ date: item.date, screenOnSec: item.screen_on_sec })),
          resource:
            device.resource_at === null
              ? null
              : {
                  cpuPct: device.cpu_pct ?? 0,
                  memPct,
                  memUsedBytes: device.mem_used_bytes ?? 0,
                  memTotalBytes: device.mem_total_bytes ?? 0,
                  gpuPct: device.gpu_pct ?? 0,
                  at: new Date(device.resource_at).toISOString(),
                },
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
  for (const device of devices) {
    if (!device.media_title || device.media_at === null) continue;
    if (music && Date.parse(music.at) >= device.media_at) continue;
    music = {
      device: device.custom_name,
      platform: device.platform,
      app: device.media_app ?? '',
      title: device.media_title,
      artist: device.media_artist ?? '',
      album: device.media_album ?? '',
      status: device.media_status ?? '',
      at: new Date(device.media_at).toISOString(),
    };
  }

  return c.json({ city, devices: payloads, music });
};

// ── 管理端白名单 ──
interface AdminUsageRow {
  app: string;
  last_ended: number;
  sec24: number;
  sec7: number;
}

export const getStatusApps: H = async (c) => {
  const now = Date.now();
  const day24 = now - DAY;
  const day7 = now - 7 * DAY;
  const [{ results: usage }, { results: whitelist }] = await Promise.all([
    c.env.DB.prepare(
      `SELECT f.app AS app, MAX(f.ended_at) AS last_ended,
         SUM(CASE WHEN f.ended_at > ?1 AND f.started_at < ?2
           THEN MIN(f.ended_at, ?2) - MAX(f.started_at, ?1) ELSE 0 END) AS sec24,
         SUM(CASE WHEN f.ended_at > ?3 AND f.started_at < ?2
           THEN MIN(f.ended_at, ?2) - MAX(f.started_at, ?3) ELSE 0 END) AS sec7
       FROM status_foreground f
       WHERE f.ended_at > ?3
       GROUP BY f.app`,
    )
      .bind(day24, now, day7)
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
      sec24h: number;
      sec7d: number;
      lastEndedAt: string | null;
    }
  >();

  for (const item of whitelist) {
    rows.set(item.app, {
      app: item.app,
      display: displayName(item.app, item.alias),
      alias: item.alias,
      enabled: item.enabled === 1,
      sec24h: Math.round((usageMap.get(item.app)?.sec24 ?? 0) / 1000),
      sec7d: Math.round((usageMap.get(item.app)?.sec7 ?? 0) / 1000),
      lastEndedAt: usageMap.get(item.app)
        ? new Date(usageMap.get(item.app)!.last_ended).toISOString()
        : null,
    });
  }
  for (const item of usage) {
    if (rows.has(item.app)) continue;
    rows.set(item.app, {
      app: item.app,
      display: stripExt(item.app),
      alias: null,
      enabled: false,
      sec24h: Math.round(item.sec24 / 1000),
      sec7d: Math.round(item.sec7 / 1000),
      lastEndedAt: new Date(item.last_ended).toISOString(),
    });
  }

  return c.json({
    apps: [...rows.values()].sort(
      (a, b) =>
        Number(b.enabled) - Number(a.enabled) || b.sec7d - a.sec7d || a.app.localeCompare(b.app),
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
