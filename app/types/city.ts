export interface Cities {
  /** 常住城市：首页城市卡片使用 */
  resident: City;
  /** 当前所在城市：/status 所在地卡片使用 */
  current: City;
}

/** 城市卡片数据形状：`map` 是 R2 公开地址（见 backend/docs/city-map.md），`weather` 由后端按 adcode 查询 */
export interface City {
  name: string;
  adcode: string;
  map: string;
  weather?: Weather;
}

export interface Weather {
  code: string;
  updateTime: string;
  fxLink: string;
  now: Now;
  refer: Refer;
}

interface Now {
  obsTime: string;
  temp: string;
  feelsLike: string;
  icon: string;
  text: string;
  wind360: string;
  windDir: string;
  windScale: string;
  windSpeed: string;
  humidity: string;
  precip: string;
  pressure: string;
  vis: string;
  cloud: string;
  dew: string;
}

interface Refer {
  sources: string[];
  license: string[];
}
