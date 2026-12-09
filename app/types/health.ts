/** 上报的健康数据（`GET /api/health`）。字段随来源设备而定，除时间与数值外都可缺失。 */
export interface HealthMetadata {
  data_origin?: string;
  recording_method?: string;
  device?: {
    manufacturer?: string;
    model?: string;
    type?: number;
  };
}

export interface HealthStep {
  count: number;
  start_time: string;
  end_time: string;
}

export interface HealthSleepStage {
  stage: string;
  start_time: string;
  end_time: string;
  duration_seconds: number;
}

export interface HealthSleep {
  session_end_time: string;
  duration_seconds: number;
  stages: HealthSleepStage[];
  metadata?: HealthMetadata;
}

export interface HealthHeartRate {
  bpm: number;
  time: string;
  /** 单条采样的汇总值与 bpm 相同，保留以兼容来源格式 */
  avg?: number;
  min?: number;
  max?: number;
  metadata?: HealthMetadata;
}

export interface HealthCalories {
  calories: number;
  start_time: string;
  end_time: string;
}

export interface HealthSnapshot {
  timestamp?: string;
  app_version?: string;
  timezone?: string;
  test?: boolean;
  steps?: HealthStep[];
  sleep?: HealthSleep[];
  heart_rate?: HealthHeartRate[];
  active_calories?: HealthCalories[];
}

export interface HealthDay {
  /** UTC 日期 `YYYY-MM-DD` */
  date: string;
  data: HealthSnapshot | null;
}

export interface HealthWeek {
  days: HealthDay[];
  /** 服务端最近一次成功接收上传的时间（ISO），从未上传时为 null */
  updatedAt?: string | null;
}

/** 睡眠阶段：清醒 / 浅睡 / 深睡 / 快速眼动 */
export type SleepStageKey = 'awake' | 'light' | 'deep' | 'rem';
