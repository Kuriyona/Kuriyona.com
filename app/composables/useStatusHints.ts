import type { HealthWeek } from '@/types/health';
import type { StatusDevice, StatusSnapshot } from '@/types/status-neko';
import { dedupeSleepSessions } from '@/utils/sleep';
import { isDeviceOnline } from './useStatusNeko';

/** 一句推测：i18n key + 插值参数（`name` 由展示层统一补齐） */
export interface StatusHint {
  key: string;
  params?: Record<string, string>;
}

/** 深夜（本地时间，`[start, end)`）仍开着电脑 */
const LATE_NIGHT_START = 0;
const LATE_NIGHT_END = 6;
const GPU_BUSY_PCT = 60;
const LOW_BATTERY_PCT = 20;
const HOT_TEMP_C = 33;
const COLD_TEMP_C = 0;
const SHORT_SLEEP_SECONDS = 6 * 3600;

/** 清醒阶段（阶段编码 + 名称） */
const AWAKE_STAGES: Record<string, true> = { '1': true, awake: true };

/**
 * 「昨晚」的睡眠时长（秒）：取结束时间最晚的那段睡眠所在本地日，
 * 累加该日内各段的非清醒阶段；无阶段明细时返回 null（与健康面板口径一致）。
 */
const lastNightSleep = (week: HealthWeek | null | undefined) => {
  const sessions = dedupeSleepSessions((week?.days ?? []).flatMap((day) => day.data?.sleep ?? []))
    .map((session) => {
      const date = new Date(session.session_end_time);
      return { session, date, end: date.getTime() };
    })
    .filter((entry) => Number.isFinite(entry.end))
    .sort((a, b) => b.end - a.end);

  const anchor = sessions[0]?.date.toDateString();
  if (!anchor) return null;

  const seconds = sessions
    .filter((entry) => entry.date.toDateString() === anchor)
    .flatMap((entry) => entry.session.stages ?? [])
    .filter((stage) => !AWAKE_STAGES[stage.stage])
    .reduce((sum, stage) => sum + stage.duration_seconds, 0);

  return seconds || null;
};

/**
 * 按当前快照推测「未晞在干什么」，返回全部命中的句子（按展示顺序）。
 * 只输出推测：数据可能滞后（Android 15–45 分钟一传），文案自带「应该 / 大概」等语气。
 */
export const statusHints = (
  snapshot: StatusSnapshot | null,
  health: HealthWeek | null | undefined,
  now = Date.now(),
): StatusHint[] => {
  if (!snapshot) return [];

  const hints: StatusHint[] = [];
  const devices: StatusDevice[] = snapshot.devices ?? [];
  const desktops = devices.filter((device) => device.platform.startsWith('windows'));
  const onlineDesktops = desktops.filter((device) =>
    isDeviceOnline(device.platform, device.lastSeenAt, now),
  );
  const phone = devices
    .filter((device) => !device.platform.startsWith('windows'))
    .find((device) => isDeviceOnline(device.platform, device.lastSeenAt, now));
  const cellular = phone?.network === 'cellular';
  const hour = new Date(now).getHours();

  if (hour >= LATE_NIGHT_START && hour < LATE_NIGHT_END && onlineDesktops.length)
    hints.push({ key: 'status.hint.late-night' });

  const gpuPct = Math.max(0, ...onlineDesktops.map((device) => device.resource?.gpuPct ?? 0));
  if (gpuPct >= GPU_BUSY_PCT) hints.push({ key: 'status.hint.gpu-busy' });

  // 手机走移动网络时人大概在外，台式机开着也推不出「在家」，所以只在非蜂窝时给在家句
  if (cellular) {
    const desktopOff = desktops.length > 0 && onlineDesktops.length === 0;
    hints.push({ key: desktopOff ? 'status.hint.away-desktop-off' : 'status.hint.away' });
  } else if (onlineDesktops.length) {
    hints.push({ key: 'status.hint.home' });
  }

  const battery = phone?.battery;
  if (battery && battery.percent !== null && battery.percent < LOW_BATTERY_PCT && !battery.charging)
    hints.push({ key: 'status.hint.low-battery' });

  const weather = snapshot.city?.current.weather?.now;
  if (weather) {
    if (/[雨雪]/.test(weather.text))
      hints.push({ key: 'status.hint.weather-precip', params: { text: weather.text } });

    const temp = Number(weather.temp);
    if (Number.isFinite(temp)) {
      if (temp >= HOT_TEMP_C)
        hints.push({ key: 'status.hint.weather-hot', params: { temp: String(temp) } });
      if (temp <= COLD_TEMP_C)
        hints.push({ key: 'status.hint.weather-cold', params: { temp: String(temp) } });
    }
  }

  const sleep = lastNightSleep(health);
  if (sleep !== null && sleep < SHORT_SLEEP_SECONDS)
    hints.push({
      key: 'status.hint.short-sleep',
      params: { hours: String(Math.round(sleep / 360) / 10) },
    });

  return hints;
};
