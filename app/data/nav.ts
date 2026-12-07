/**
 * 导航条目（原始数据）：文案是 i18n key，由 `useNav` / `useAboutNav` 解析成当前语言。
 * 类型定义放在数据层，避免 `app/data/` 反过来依赖 `app/composables/`。
 */
export interface NavEntry {
  to: string;
  title?: string;
  titleKey?: string;
  shortTitleKey?: string;
  descKey?: string;
  /** `true` 时同时进入 `aboutNav`（首页「关于」区的导航卡） */
  onAbout?: boolean;
}

/**
 * 状态页与健康数据暂时停用：false 时导航不露出 `/status`，页面直接 404，也不预渲染。
 * 恢复时改回 true，并同步 `nuxt.config.ts` 的 `prerender.ignore` / `sitemap.exclude` 与 `backend/index.ts` 的 `HEALTH_ENABLED`。
 */
export const statusPageEnabled = false;

/** 顺序即抽屉 / SidebarNav / 关于页的展示顺序 */
export const nav: NavEntry[] = [
  {
    to: '/blog',
    shortTitleKey: 'blog.short-title',
    titleKey: 'blog.title',
    descKey: 'blog.desc',
    onAbout: true,
  },
  {
    to: '/trans',
    titleKey: 'trans.title',
    descKey: 'trans.desc',
  },
  { to: '/timeline', titleKey: 'timeline.title', descKey: 'timeline.desc' },
  ...(statusPageEnabled
    ? [{ to: '/status', titleKey: 'status.title', descKey: 'status.desc' }]
    : []),
  {
    to: '/devices',
    titleKey: 'devices.title',
    descKey: 'devices.desc',
  },
  { to: '/ask-box', titleKey: 'ask-box.title', descKey: 'ask-box.desc' },
  {
    to: '/friends-and-links',
    titleKey: 'friends-and-links.title',
    descKey: 'friends-and-links.desc',
    onAbout: true,
  },
];
