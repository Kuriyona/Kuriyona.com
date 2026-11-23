/**
 * 字体 CDN 与按语言注入的字体家族。
 * `app.vue` 与 `app/error.vue` 共用：错误页替换 app.vue 独立渲染，拿不到那边的 useHead。
 * 一个家族一个 CSS，分片由 unicode-range 自动按需请求。
 */
export const FONT_CDN = 'https://fonts-cdn.sharpdotnut.com';

const FONT_BY_LOCALE: Record<string, { sans: string; rounded: string }> = {
  'zh-Hans': { sans: 'SourceHanSansCN', rounded: 'ResourceHanRoundedCN' },
  'zh-Hant': { sans: 'SourceHanSansTW', rounded: 'ResourceHanRoundedTW' },
  ja: { sans: 'SourceHanSansJP', rounded: 'ResourceHanRoundedJP' },
};

const CJK_FALLBACK = { sans: 'SourceHanSansCN', rounded: 'ResourceHanRoundedCN' };

export const fontFamilies = (locale: string): string[] => {
  const cjk = FONT_BY_LOCALE[locale] ?? CJK_FALLBACK;
  return ['Inter', 'MapleMono', cjk.sans, cjk.rounded];
};

/** 直接喂给 useHead 的 `link`：preconnect + 各家族样式表 */
export const fontStyleLinks = (locale: string) => [
  { rel: 'preconnect', href: FONT_CDN, crossorigin: 'anonymous' },
  ...fontFamilies(locale).map((family) => ({
    rel: 'stylesheet',
    href: `${FONT_CDN}/${family}/${family}.css`,
  })),
];
