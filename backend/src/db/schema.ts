import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const askBoxTable = sqliteTable('ask_table', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  showName: integer('show_name').notNull(),
  showIP: integer('show_ip').notNull().default(0),
  ua: text('ua'),
  question: text('question'),
  answer: text('answer'),
  note: text('note'),
  public: integer('public').notNull().default(0),
  askedAt: integer('asked_at'),
  answeredAt: integer('answered_at'),
});

/**
 * Status Neko 设备最新快照。一次上传只保留最新标量；
 * 前台区间、屏幕时间与白名单见下方三张表。
 */
export const statusDevicesTable = sqliteTable(
  'status_devices',
  {
    platform: text('platform').notNull(),
    deviceName: text('device_name').notNull(),
    customName: text('custom_name'),
    clientVersion: text('client_version'),
    /** epoch ms */
    lastSeenAt: integer('last_seen_at').notNull(),
    batteryPercent: integer('battery_percent'),
    batteryCharging: integer('battery_charging'),
    batteryAt: integer('battery_at'),
    networkType: text('network_type'),
    networkAt: integer('network_at'),
    mediaApp: text('media_app'),
    mediaTitle: text('media_title'),
    mediaArtist: text('media_artist'),
    mediaAlbum: text('media_album'),
    mediaStatus: text('media_status'),
    mediaAt: integer('media_at'),
    cpuPct: real('cpu_pct'),
    memUsedBytes: integer('mem_used_bytes'),
    memTotalBytes: integer('mem_total_bytes'),
    gpuPct: real('gpu_pct'),
    resourceAt: integer('resource_at'),
  },
  (t) => [primaryKey({ columns: [t.platform, t.deviceName] })],
);

/** 已闭合的前台区间；按 (设备, 应用, 开始时间) 去重，保留 7 天。 */
export const statusForegroundTable = sqliteTable(
  'status_foreground',
  {
    platform: text('platform').notNull(),
    deviceName: text('device_name').notNull(),
    app: text('app').notNull(),
    /** epoch ms */
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at').notNull(),
    title: text('title'),
  },
  (t) => [
    primaryKey({ columns: [t.platform, t.deviceName, t.app, t.startedAt] }),
    index('status_foreground_device_ended').on(t.platform, t.deviceName, t.endedAt),
  ],
);

/** Android 每日亮屏秒数；按日期 upsert，保留 7 天。 */
export const statusScreenUsageTable = sqliteTable(
  'status_screen_usage',
  {
    platform: text('platform').notNull(),
    deviceName: text('device_name').notNull(),
    /** 设备本地日期 `YYYY-MM-DD` */
    date: text('date').notNull(),
    screenOnSec: integer('screen_on_sec').notNull(),
  },
  (t) => [primaryKey({ columns: [t.platform, t.deviceName, t.date] })],
);

/** 应用白名单与展示别名；只有 enabled=1 的应用进入公开接口。 */
export const statusAppsTable = sqliteTable('status_apps', {
  app: text('app').primaryKey(),
  alias: text('alias'),
  enabled: integer('enabled').notNull().default(1),
  updatedAt: integer('updated_at').notNull(),
});
