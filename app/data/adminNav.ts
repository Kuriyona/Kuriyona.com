/** 管理端 tab 条目；`pages/admin/index.vue` 的 tab 容器、`layouts/admin.vue` 的侧栏/顶部菜单与顶栏标题共用 */
export interface AdminNavEntry {
  tab: string;
  icon: string;
  label: string;
}

/** 第一个是默认 tab（密钥校验 + 管理入口） */
export const adminNav: AdminNavEntry[] = [
  { tab: 'home', icon: 'material-symbols:home', label: '管理页' },
  { tab: 'r2', icon: 'material-symbols:upload', label: '文件上传' },
  { tab: 'ask-box', icon: 'material-symbols:forum', label: '提问箱审核' },
  { tab: 'city', icon: 'material-symbols:map', label: '城市地图' },
  { tab: 'cache', icon: 'material-symbols:delete-sweep', label: '缓存清除' },
  { tab: 'music', icon: 'material-symbols:music-note', label: '音乐缓存' },
  { tab: 'status-neko', icon: 'material-symbols:devices', label: '状态设备' },
];
