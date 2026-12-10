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
 * Status Neko 设备最新快照：只留身份与在线信息，其余按客户端契约合并为 JSON。
 * 屏幕时间、应用使用与白名单见下方三张表。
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
    /** 最新快照 JSON：battery / network / audio / media / resource / health */
    payload: text('payload').notNull().default('{}'),
  },
  (t) => [primaryKey({ columns: [t.platform, t.deviceName] })],
);

/** 应用最后使用时间；按 (设备, 应用) upsert，保留 7 天。 */
export const statusAppUsageTable = sqliteTable(
  'status_app_usage',
  {
    platform: text('platform').notNull(),
    deviceName: text('device_name').notNull(),
    app: text('app').notNull(),
    /** epoch ms */
    lastUsedAt: integer('last_used_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.platform, t.deviceName, t.app] }),
    index('status_app_usage_device_last_used').on(t.platform, t.deviceName, t.lastUsedAt),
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

/** Android 每日健康数据；字段按权限分别省略，保留 7 天。 */
export const statusHealthDaysTable = sqliteTable(
  'status_health_days',
  {
    platform: text('platform').notNull(),
    deviceName: text('device_name').notNull(),
    /** 设备本地日期 `YYYY-MM-DD` */
    date: text('date').notNull(),
    /** 当日累计步数 */
    steps: integer('steps'),
    /** JSON `[{ bpm, at }]`，时间存 epoch ms */
    heartRate: text('heart_rate'),
    /** JSON `[{ start, end, minutes, stages }]`，时间存 epoch ms */
    sleep: text('sleep'),
    updatedAt: integer('updated_at').notNull(),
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
