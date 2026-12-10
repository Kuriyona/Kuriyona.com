import type { Cities } from './city';

/** 与后端 `backend/src/router/status-neko.ts` 的公开响应一致 */
export interface StatusBattery {
  /** 读不到时为 null */
  percent: number | null;
  charging: boolean;
}

export interface StatusScreenUsage {
  /** 设备本地日期 `YYYY-MM-DD` */
  date: string;
  screenOnSec: number;
}

export interface StatusResource {
  cpuPct: number;
  memPct: number;
  memUsedBytes: number;
  memTotalBytes: number;
  gpuPct: number;
  at: string;
}

/** 只含白名单应用；`current` 由「最近使用时间」推断 */
export interface StatusAppUsage {
  name: string;
  raw: string;
  current: boolean;
  lastUsedAt: string;
}

export interface StatusAudio {
  /** `ring` / `vibrate` / `silent` */
  ringMode: string;
  doNotDisturb: boolean;
}

export interface StatusDevice {
  /** `windows-desktop` / `windows-laptop` / `android-phone` / `android-tablet` */
  platform: string;
  /** `customName`，为空时回退 `deviceName` */
  name: string;
  online: boolean;
  lastSeenAt: string;
  battery: StatusBattery | null;
  network: string | null;
  audio: StatusAudio | null;
  screenUsage: StatusScreenUsage[];
  resource: StatusResource | null;
  apps: StatusAppUsage[];
}

export interface StatusMedia {
  device: string | null;
  platform: string;
  app: string;
  title: string;
  artist: string;
  album: string;
  /** `playing` / `paused` / `stopped` / `opened` / `changing` / `closed` */
  status: string;
  at: string;
}

export interface StatusSnapshot {
  city: Cities;
  devices: StatusDevice[];
  music: StatusMedia | null;
}

/** 管理端 `GET /api/apps` 的行 */
export interface StatusAppAdmin {
  app: string;
  display: string;
  alias: string | null;
  enabled: boolean;
  lastUsedAt: string | null;
}
