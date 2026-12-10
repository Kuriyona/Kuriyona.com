# Kuriyona.com

个人网站 monorepo：根目录为 **Nuxt 4**（SSG）前端，`backend/` 为 **Cloudflare Workers + Hono + Drizzle + D1** API（单 Worker 同托管静态站点与 `/api/*`）。

## Stack

| Layer     | Choice                                                                        |
| --------- | ----------------------------------------------------------------------------- |
| Runtime   | **Bun** + **pnpm** (v11.4.0)                                                  |
| Frontend  | Nuxt 4 + Vue 3 + Tailwind CSS v4                                              |
| UI        | 自研 `K*` 组件（Tailwind）+ **Reka UI**                                       |
| Icons     | **Iconify**（`@iconify/vue` + 本地 `material-symbols` / `simple-icons`）      |
| Animation | GSAP                                                                          |
| I18n      | `@nuxtjs/i18n`（`prefix_except_default`，4 locales）                          |
| Backend   | Cloudflare Workers + Hono + Drizzle + D1（`backend/`）                        |
| Formatter | `oxfmt`                                                                       |

## Commands

```
# 前端（根目录）
pnpm dev             Nuxt dev server，portless → https://kuriyona.localhost
pnpm dev:plain       Nuxt dev server，不映射域名（3000）
pnpm generate        Nuxt static generation
pnpm gen:icons       扫描图标名 → 生成 app/utils/icons.gen.ts（dev / generate 已自动前置执行）
pnpm gen:zh-hant     由 zh-Hans 文章生成 zh-Hant（OpenCC；可传 slug，输出需提交）
pnpm index           PageFind 搜索索引（需先 `generate`）
pnpm preview         Nuxt preview build output
pnpm build           pnpm generate + pnpm index
pnpm fmt             oxfmt + sort-i18n

# 后端（backend/ 独立子包，通过 api:* 转发；wrangler 装在根目录）
pnpm api:install     安装后端依赖
pnpm api:dev         portless alias + wrangler dev --ip 0.0.0.0 --port 62802 --assets .dev-assets → https://kuriyona-api.localhost
pnpm api:run         wrangler dev --port 62802 --assets .dev-assets，仅本机
pnpm api:orm-generate  改 schema 后生成 Drizzle 迁移
pnpm api:d1:migrate:local   应用迁移到本地 D1
pnpm api:d1:migrate:remote  应用迁移到远程 D1
pnpm deploy          pnpm build && wrangler deploy
```

- `postinstall` 自动 `nuxt prepare`，生成四份 `.nuxt/tsconfig.*.json`，根 `tsconfig.json` 只做 references。
- 应用侧无 lint / typecheck / test：`pnpm build`（prerender 全部路由）与 `pnpm deploy` 即验证手段。
- `scripts/` 脚本单独类型检查：`tsc -p scripts/tsconfig.json --noEmit`；应用代码可用 `.nuxt/tsconfig.app.json`（服务端用 `.server.json`）。
- `backend/` 自带 lockfile，不是 workspace 成员；无 CI。

## Git Commit Convention

Conventional Commits，描述用中文：`<type>: <中文描述>`。

| Type                      | 用途                                      |
| ------------------------- | ----------------------------------------- |
| `feat` / `fix`            | 新功能 / 新组件 · 修 bug                  |
| `refactor` / `style`      | 重构（不改行为）· 样式 / 格式（不改逻辑） |
| `chore` / `docs` / `perf` | 构建 / 依赖 / 配置 · 文档 · 性能优化      |

### 文章与友链

固定用 `blog` / `links` scope，标题取 frontmatter `title` 或友链 `name` 原文，放在 `「」` 里：

| 变更                         | 格式                                       |
| ---------------------------- | ------------------------------------------ |
| 新增文章                     | `feat(blog): 添加文章「<标题>」`           |
| 修改文章正文 / 元信息 / 翻译 | `docs(blog): 更新文章「<标题>」`           |
| 删除文章                     | `chore(blog): 删除文章「<标题>」`          |
| 只改单个语言版本             | `docs(blog): 文章「<标题>」更新 <语言> 版本` |
| 新增友链                     | `feat(links): 添加「<名称>」友链`          |
| 修改友链信息 / 分组 / 排序   | `docs(links): 更新「<名称>」友链`          |
| 删除友链                     | `chore(links): 删除「<名称>」友链`         |

多篇文章 / 多个友链可概括为「更新 N 篇文章」/「批量整理友链」，正文逐条列出 slug 或名称。

**每次提交前必须更新 `AGENTS.md`**：结构、组件、路由、命令、约定与代码保持一致。

## Project Structure

```
Kuriyona.com/
├── app/                        Nuxt 应用
│   ├── app.vue                 根组件：AppBackground + NuxtLayout/NuxtPage + AppBar + ToastHost + locale watcher
│   ├── app.config.ts           defineAppConfig：组合 app/data/ 的 profile / links / nav / timeline
│   ├── error.vue               404 / 错误页：独立渲染，自挂字体、noindex、SearchModal
│   ├── assets/css/             main.css（@import 汇总）· fonts.css（字体变量）· base.css（设计令牌/主题/版式宽度/滚动条/光标）· surface.css（.k-surface/.k-glass/.k-glass-bar/.k-interactive/.k-scrim）· utilities.css（.link/.trans-*）
│   ├── assets/icons/           背景平铺图案 SVG（白色填充，勿给 pattern 内 image 加 CSS filter）
│   ├── assets/images/          独立图片（`import` 得 URL，如 Status Neko 头像）
│   ├── components/             自动导入，按用途分目录（组件名只取文件名）
│   │   ├── ui/                 通用原语：K* 全部
│   │   ├── layout/             AppPage · AppBar · AppMenu · AppFooter · AppBackground · SearchModal · MusicPanel · MusicControls · ToastHost
│   │   ├── blog/               BlogToc
│   │   ├── home/               CardContact · CardGames
│   │   ├── sidebar/            SidebarClock · ClockDial · SidebarNav
│   │   ├── admin/              AdminHome · AdminR2 · AdminAskBox · AdminCity · AdminCache · AdminMusic · AdminStatusNeko（按 `?tab=` 异步加载，KeepAlive）
│   │   ├── timeline/           TimelineList（/timeline 与 /trans 共用）
│   │   └── status/             StatusHints（按设备 / 天气 / 睡眠推测的句子）· StatusDeviceWindows/Android（设备卡片）· StatusResourceRings（CPU/内存/GPU 三个独立小圆环）· StatusScreenTimeBars（7 天屏幕时间）· StatusAppList（白名单应用最近使用时间）· StatusMusic（当前媒体）· LocationPanel（当前所在地与实时天气）· HealthPanel/HealthRings/SleepChart/HealthChart（健康数据面板）
│   ├── composables/            自动导入：useSearch · useToast · useNav/useAboutNav · useCity · useStatusNeko · useStatusHints · useMusic · useHealth · useCodeCopy · useHeadingAnchor · useTimelineLink · useSurfaceLevel · usePageScrollLock · useCloudflareStatus · useAppBar
│   ├── layouts/                default.vue · admin.vue（宽屏左侧 sticky 竖导航 / 窄屏顶部 KSelect，切 `/admin?tab=`）
│   ├── pages/                  index · trans · devices · blog/{index,[slug]} · timeline · status · friends-and-links · ask-box/{index,ask} · admin/index（单路由，`?tab=`）
│   ├── stores/main.ts          Pinia：JWT（Turnstile 验证后存）
│   ├── types/                  客户端共享类型（显式 import）：city.ts · music.ts · health.ts · cloudflare.ts · status-neko.ts
│   ├── utils/                  自动导入：api.ts · time.ts · sleep.ts · greet.ts · boundaryCache.ts · adminError.ts · aiReview.ts · pagefind.ts · icons.gen.ts（生成，勿手改）· weatherIcon.ts · highlightMotion.ts · fontLinks.ts
│   ├── content/blog/<lang>/    博客 Markdown 源（zh-Hans/zh-Hant/en/ja）
│   └── data/                   profile.json · links.json · nav.ts · timeline.ts · devices.json · adminNav.ts
├── server/                     Nitro API：utils.ts（markdown-exit + Shiki + TOC + 外链图标）· api/articles.ts · api/articles/[slug].ts
├── scripts/                    generate-icons.ts · generate-blog-og.ts · upload-blog-og.ts · download-fonts.ts · generate-zh-hant.ts · sort-i18n.ts · check-contrast.ts · check-blog-dates.ts · tsconfig.json
├── backend/                    后端子包（自带 lockfile）：Cloudflare Workers + Hono + D1
│   ├── index.ts                Worker 入口（fetch 挂 /api/*，scheduled 每小时清理过期数据）
│   ├── src/                    env.ts · city-map.ts · amap.ts · db/schema.ts · plugin/auth.ts · router/{ask-box,r2,city,health,cache,music,status-neko} · utils.ts
│   ├── drizzle/                SQLite 迁移
│   └── docs/                   development / deployment / city-map / cache-purge
├── i18n/locales/               zh-Hans.json（默认）/ zh-Hant.json / en.json / ja.json
├── public/                     robots.txt · _headers · _redirects
├── .cache/                     gitignored：og/ · pagefind/ · fonts/ · map{,-cache}/
├── .dev-assets/                空目录（仅 .gitkeep）：本地 wrangler dev 的 --assets 目标
├── nuxt.config.ts              模块 · i18n · components(pathPrefix:false) · nitro 输出 dist · pagefind-dev 插件 · build.transpile:['reka-ui'] · vite.optimizeDeps.include · GIT_HASH/BUILD_TIME
├── wrangler.jsonc              根 Worker：main=backend/index.ts · assets=./dist · run_worker_first 为 /api · D1 binding DB · KV binding STATUS_KV · 每小时 cron
├── package.json                无 lint/typecheck/test；含 api:* 与 deploy
└── .dev.vars.example · pnpm-workspace.yaml · vite-env.d.ts · .oxfmtrc.json
```

`_redirects`：`/links`→`/friends-and-links`、`/about/{as-mtf,trans}`→`/trans`、`/about/devices`→`/devices` 301，各带 `/en` `/ja` `/zh-Hant` 变体。

### UI 原语（`app/components/ui/`）

| 组件            | 用途                                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| `KSurface`      | 表面原语（`as`/`level`/`glass`；嵌套自动推导层级、上限 3；输出 `.k-surface`） |
| `KCard`         | 表面卡片容器（可选 title；`level`/`glass` 透传）                              |
| `KCardLink`     | 链接卡片（img/desc/icon/new，默认图标 open-in-new / arrow-forward）           |
| `KDivider`      | 分隔线（Reka `Separator`；horizontal/vertical，`label` 仅 horizontal）        |
| `KBadge`        | 半透明小徽标（`variant="muted"` 灰色）                                        |
| `KButton`       | 控件按钮（`--color-control-bg` + 描边，round/text/block）                     |
| `KIconButton`   | 圆形图标按钮（size sm/base/md/lg/xl；无 label 用图标名末段做 aria-label）     |
| `KInput`        | 输入框 / textarea（clearable/disabled/maxlength）                             |
| `KSelect`       | 下拉选择（Reka `Select`；弹层用 `k-surface` L3 面板）                         |
| `KSwitch`       | 开关（Reka `SwitchRoot`/`SwitchThumb`）                                       |
| `KDialog`       | 弹窗（Reka `Dialog`；遮罩/Esc/关闭按钮）                                      |
| `KIcon`         | 图标（Iconify；`name` 为 `prefix:name` 全名，尺寸用字号类，单色 currentColor）|
| `KNavCard`      | 导航 / 友链矩形卡片（title/desc/trans）                                       |
| `KPersonCard`   | 重要的人卡片（relationKey 徽标 + name/desc + links）                          |
| `KChip`         | chips 单元（solid/outline、左侧图标、`to`/`new` 链接箭头、`#hover` 面板 + 点状下划线） |
| `KMarkdown`     | Markdown 渲染（markdown-exit + github-markdown-css）                          |

### 页面与功能组件

| 组件              | 目录        | 用途                                                     |
| ----------------- | ----------- | -------------------------------------------------------- |
| `AppPage`         | `layout/`   | 页面容器 + 右侧边栏（`hero` 开关，`sidebar` 插槽）       |
| `AppBar`          | `layout/`   | 固定顶栏：面包屑 + 大字标题 + 搜索 / 音乐胶囊 / 「更多」 |
| `AppMenu`         | `layout/`   | 窄屏抽屉：搜索行 + 语言 KSelect + 页面导航 + 关于信息    |
| `AppBackground`   | `layout/`   | 图标平铺背景 + 跟随光标/触摸的高亮点                     |
| `SearchModal`     | `layout/`   | 全文搜索浮层（Teleport，`Ctrl+K` / 顶栏按钮）            |
| `MusicPanel`      | `layout/`   | 音乐悬浮面板（≥768 唯一音乐入口）                        |
| `MusicControls`   | `layout/`   | 播放器主体，仅由 `MusicPanel` 复用                       |
| `ToastHost`       | `layout/`   | Toast 宿主                                               |
| `AppFooter`       | `layout/`   | 页脚（AppPage 正文列底部，admin 布局关闭）：开源信息 · 构建时间 · Cloudflare 节点 · ICP |
| `BlogToc`         | `blog/`     | 文章目录（内联卡片 / 右侧边栏 / 窄屏面板共用）           |
| `CardContact`     | `home/`     | 社交与联系方式合并为小胶囊（默认收起）                   |
| `CardGames`       | `home/`     | 常玩游戏小图列表（默认收起）                             |
| `ClockDial`       | `sidebar/`  | 时钟表盘：时/分针用文本色，秒针与中心点用主题色           |
| `SidebarClock`    | `sidebar/`  | 右侧边栏时钟：表盘 + 时间 + 日/周/月/年进度条（SSR 占位符） |
| `SidebarNav`      | `sidebar/`  | 右侧边栏站点导航（当前页高亮）                           |
| `TimelineList`    | `timeline/` | 时间线条目列表                                           |
| `StatusDeviceWindows` | `status/` | Windows 设备卡片：CPU / RAM / GPU 小圆环 + 在线状态 + 白名单应用堆叠排名 |
| `StatusDeviceAndroid` | `status/` | Android 设备卡片：环形电量、网络、最近 7 天屏幕时间、更新时间 |
| `StatusResourceRings` | `status/` | CPU / RAM / GPU 三个小圆环（百分比在环外文字里） |
| `StatusScreenTimeBars` | `status/` | 最近 7 天屏幕时间柱状图（每项悬浮显示日期与时长） |
| `StatusAppList` | `status/` | 白名单应用列表：按最近使用时间倒序；当前应用右侧时间位高亮显示「使用中」 |
| `StatusMusic` | `status/` | 当前媒体播放状态（`/api/status` 的 `music`） |
| `LocationPanel` | `status/`   | 当前所在地（`/api/status` 的 `city.current`）：城市地图 + 实时天气详情 |
| `HealthPanel`     | `status/`   | 健康数据面板（`/api/health`）：步数 / 活动消耗 / 睡眠三环、步数与心率图表、睡眠阶段图例 |
| `HealthRings`     | `status/`   | 三环进度面板（内睡眠 / 中活动 / 外步数）：主题色填充，悬浮显示 tooltip |
| `SleepChart`      | `status/`   | 睡眠图表：日视图为阶段时间轴（底部时间刻度），周视图为每日堆叠柱（右侧时间轴），悬浮显示 tooltip |
| `HealthChart`     | `status/`   | 折线 / 柱状图表：心率（小时、天每半小时、周每天）、步数（周每天），悬浮显示圆点、竖线与 tooltip |

### 页面路由总览

| 路由                        | 文件                                | 说明                                                                                               |
| --------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                         | `pages/index.vue`                   | Hero + 关于我卡片（template 渲染；info chips 直写模板，城市 chip 客户端取 `/api/city` 并悬浮显示地图/天气，含技能、常玩游戏与社交/联系方式）+ 文章/友链导航卡（全宽） |
| `/trans`                    | `pages/trans/index.vue`             | Hero + 关于我 + 跨性别科普问答 + 性别探索计数 + 性别认同历程 + 资源链接                              |
| `/devices`                  | `pages/devices/index.vue`           | 设备配置（在役在前，`retired` 灰度置后）                                                           |
| `/blog`                     | `pages/blog/index.vue`              | 文章列表（按语言过滤；语言标签是 button，不切换站点语言，不产生可爬的 `?lang` 链接）               |
| `/blog/:slug`               | `pages/blog/[slug].vue`             | 文章详情（多语言、顶栏标题、目录、阅读进度；`?lang=` 只切正文版本）                                |
| `/timeline`                 | `pages/timeline/index.vue`          | 时间线（倒序，可选 link 跳转）                                                                     |
| `/status`                   | `pages/status/index.vue`            | 个人状态：推测句子（设备 / 天气 / 睡眠推导，规则在 `useStatusHints`）、所在地（`/api/status` 的 `city`）、Status Neko 设备（Windows 占用小圆环与白名单应用排名 / Android 电量、网络、7 天屏幕时间）、当前媒体、健康数据（`/api/health` 的步数 / 活动消耗 / 心率 / 睡眠） |
| `/friends-and-links`        | `pages/friends-and-links/index.vue` | 友链页                                                                                             |
| `/ask-box` · `/ask-box/ask` | `pages/ask-box/*`                   | 提问箱列表 · 提交提问（Turnstile）                                                                 |
| `/admin`                    | `pages/admin/index.vue`             | 单路由（`?tab=` 切七个功能，KeepAlive + ClientOnly）；只预渲染默认语言，带语言前缀直接 404         |

内容型页面根 `<AppPage>` 带 `data-pagefind-body`；`/blog`、`/ask-box`、`/status`（客户端取数）、`/admin` 及 404 不入索引。

### API 概览

| 端点                                          | 来源     | 说明                                                                                    |
| --------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| `GET /api/articles`                           | server/  | 文章元信息列表（无 content）                                                            |
| `GET /api/articles/:slug`                     | server/  | 指定文章（所有语言版本）                                                                |
| `GET /api/health`                             | backend/ | `{ days: [{ date, data }], updatedAt }`，默认最近 7 天（`?days=` 1–31），读 KV `health:<date>`；`updatedAt` 取 `health:meta`（最近一次上传的服务端接收时间，无上传为 `null`）；旧单键 `health` 作回退 |
| `POST /api/health`                            | backend/ | 需 `X-Auth-Key`：请求体按样本自身时间（`steps`/`active_calories` 取 `start_time`、`heart_rate` 取 `time`、`sleep` 取 `session_end_time`，其余落到 `date`/`timestamp` 那天）拆到各 UTC 日期后增量合并（采样按时间键去重），`?mode=replace` 按日期整日覆盖；KV 保留 8 天（读取 7 天 + 时区余量，写入设 TTL + 清理旧键），窗口外的日期跳过，全部超出返回 400；成功时刷新 `health:meta` |
| `GET /api/city`                               | backend/ | `{ resident, current }`（含 name/adcode/map/weather，天气按各自 adcode 查，相同则复用），读 KV `city:maps`，缺失回退杭州 |
| `GET /api/city/amap?<参数>`                   | backend/ | 高德代理（需 `X-Auth-Key`）：注入 `AMAP_KEY`，KV 缓存 30 天；`?nocache=1` 只绕过读取    |
| `GET /api/city/map/upload-url?adcode=`        | backend/ | R2 预签名 PUT 地址，键 `img/site/map/<adcode>.svg`                                      |
| `PUT /api/city`                               | backend/ | 写 KV `city:maps`（只存 `{ name, adcode }`）                                            |
| `GET /api/status`                             | backend/ | 状态页一次性数据：`{ city, devices, music }`；设备只含白名单应用，窗口标题不出接口 |
| `POST /api/status-neko/status/v1`             | backend/ | Status Neko 客户端上传（`X-Auth-Token` 用 `AUTH_KEY`）；merge / overwrite，D1 保留 7 天 |
| `GET /api/apps`                               | backend/ | 管理端：7 天观测应用 + 白名单 + 别名 + 时长（`X-Auth-Key`）                          |
| `PUT /api/apps`                               | backend/ | body `{ app, alias?, enabled? }`，写白名单 / 别名（`X-Auth-Key`）                     |
| `DELETE /api/apps?app=`                       | backend/ | 移出白名单（`X-Auth-Key`）                                                             |
| `/api/ask-box`、`/api/r2/*`、`/api/turnstile` | backend/ | 经 `fetchApi`（前缀 `/api`）调用                                                        |
| `PUT /api/ask-box/admin/:id/answer`           | backend/ | body `{ answer }`                                                                       |
| `GET /api/r2/list?prefix=&delimiter=`         | backend/ | `{ prefix, folders, files, truncated }`，根固定 `static/`                               |
| `GET /api/music/playlist`                     | backend/ | `{ tracks: [{ id, name, artists[], coverUrl, duration }] }`；KV 6h + 浏览器 1h；播放地址前端直连网易 outer |
| `GET /api/music/lyric?id=`                    | backend/ | `{ lines: [{ time, text, translation? }] }`；KV 永久缓存，响应 `immutable`；缺 `id` 返回 400 |
| `POST /api/music/cache/purge`                 | backend/ | body `{ target: 'playlist'\|'lyric' }` → 删对应 KV                                    |
| `GET /api/cache/zones`                        | backend/ | 列出 `CLOUDFLARE_CACHE_TOKEN` 可见的 zone                                                         |
| `POST /api/cache/purge`                       | backend/ | body `{ zone, type, targets[] }` → `purge_cache`；单次上限 100 条                       |

## Search (PageFind)

`app/utils/pagefind.ts` 用 `new Function()` 包 JS API 绕过打包器；`app/composables/useSearch.ts` 为单例状态；UI 在 `SearchModal.vue`，`Ctrl+K` 或顶栏按钮触发。

- **开发**：先 `pnpm generate && pnpm index` 再 `pnpm dev`。索引落 `.cache/pagefind` 并复制到 `dist/pagefind`（部署用）。索引不能只放 `dist/`：dev 启动 `rm -rf dist` 会删光，dev 靠 `pagefind-dev` 插件从 `.cache/pagefind/` 提供。
- **生产**：`pnpm build` = `generate` + `index`。
- **索引范围**：
  - 整列：`/`、`/trans`、`/devices`、`/friends-and-links`、`/timeline`（根 `<AppPage data-pagefind-body>`）。
  - 只正文：`/blog/:slug`（仅 `div.markdown-body` 带 body；标题走 `<h1>` metadata）。
  - 不索引：`/blog`、`/ask-box`、`/status`（均 `server: false`）、`/admin`、404/200。
  - `AppPage` 的右侧 `aside.sidebar` 固定 `data-pagefind-ignore="all"`。
- **新页面接索引**：内容页在根 `<AppPage>` 加 `data-pagefind-body`；重复/装饰内容包 `data-pagefind-ignore="all"`（别用 `="index"`）；需搜的正文别放进 `sidebar` 插槽；客户端取数页无法索引；自定义标题加 `data-pagefind-meta="title"`。
- **构建**：`pnpm index` 先 `rm -rf .cache/pagefind`，Pagefind 不清理输出目录，重跑会累积旧 fragment。切语言时等 `<html lang>` 更新后再 `pagefindReinit()`。
- **验证**：`pagefind-entry.json` 的 `languages.*.page_count`；`fragment/*.pf_fragment` 解包检查是否混入导航文本。

## OG 图

**站点默认图** `img/site/og/default.jpg`（除博客详情页全站）与**博客详情页图** `img/site/og/<slug>/<lang>.jpg`，均 1200×630、JPEG 质量 80（不用 WebP）。

```bash
bun scripts/download-fonts.ts           # 字体 → .cache/fonts（--force 重下）
bun scripts/generate-blog-og.ts         # 站点默认图
bun scripts/generate-blog-og.ts <slug>  # 文章图
bun scripts/upload-blog-og.ts           # 上传（--dry-run 只打印键）
```

- **渲染**：`@kuriyona/svg-toolkit` 排版 SVG，`@resvg/resvg-js` 光栅化 PNG，`Bun.Image` 编码 JPEG；`loadSystemFonts: false`，只用 `.cache/fonts` 里显式列出的字体。上传显式 `Content-Type: image/jpeg`。
- **字体**：`Maple Mono NF CN`，Regular + Bold 都要。
- 默认图靠 `alignItems: center` + `textAnchor: 'middle'` 居中。
- **meta**：`og:url` 用绝对地址；`twitter:*` 与 `og:*` 写同一组值；站点描述取 i18n `about.description`。
- 改版式或字体后重新出图并上传。

## Key Conventions

### 工程与构建

- **Path aliases**: `@/` 与 `~/` 均可用。
- **`"type": "module"`**: 消除 `nuxt.config.ts` 的 `MODULE_TYPELESS_PACKAGE_JSON` 警告。
- **Compile-time globals**: `GIT_HASH` / `BUILD_TIME` 在 `nuxt.config.ts` `define`（`vite-env.d.ts` 声明）。
- **`dist/` 会被 dev 启动清空**: `nitro.output.publicDir = 'dist'`（同时是 wrangler `assets.directory` 与 SSG 输出），别放需跨 dev 重启保留的产物；PageFind 索引因此落 `.cache/pagefind`。本地 `api:dev` / `api:run` 用 `--assets .dev-assets` 覆盖为空的跟踪目录，后端开发不依赖、也不锁 `dist`；部署仍用 `wrangler.jsonc` 的 `./dist`。
- **404 页（`app/error.vue`）**: 替换 app.vue 独立渲染，字体 link、`<html lang>`、`noindex`、`SearchModal` 与 `Ctrl+K` 都要自己挂。页内跳转必须 `clearError({ redirect })`。`not_found_handling: "404-page"`，请求路径只能客户端从 `window.location` 读；文案 key `not-found.*`，标题取 `global.not-found`。
- **Env vars**: Worker 从 `c.env` 读，每请求校验必需项。本地模板 `.dev.vars.example`（复制为 `.dev.vars`），生产 `wrangler secret put`。必需 7 项：`AUTH_KEY`、`CLOUDFLARE_R2_ACCESS_KEY_ID`、`CLOUDFLARE_R2_BUCKET_NAME`、`CLOUDFLARE_R2_ENDPOINT`、`CLOUDFLARE_R2_SECRET_ACCESS_KEY`、`CLOUDFLARE_TURNSTILE_SECRET_KEY`、`JWT_SECRET`（`DB`/`STATUS_KV` 由 binding 提供）。可选：`AMAP_KEY`、`CLOUDFLARE_CACHE_TOKEN`（需 Zone:Read + Cache Purge）、`CLOUDFLARE_TURNSTILE_DEV_SECRET_KEY`（仅本地覆盖，本机域名未设时自动用 Always passes 测试 secret）。
- **API client**: `app/utils/api.ts` 导出 ky 的 `fetchApi`，注入 `X-Auth-Key`（`localStorage.API_KEY`）。开发 host `https://kuriyona-api.localhost/api`，生产同源 `/api`。
- **Admin auth**: `useStorage('API_KEY')`，每请求现读。必须用 `X-Auth-Key`，不能用 `Authorization`（JWT 通道）。
- **本地开发（portless）**: `pnpm dev` 由 portless 托管（`https://kuriyona.localhost`）。`pnpm api:dev` 先用 `portless alias kuriyona-api 62802` 注册静态路由（`https://kuriyona-api.localhost`），再起 `wrangler dev --ip 0.0.0.0 --port 62802 --assets .dev-assets`——后端不经 portless，不触发其参数/LAN 判定；默认对局域网开放（纯 HTTP，key/JWT 明文，仅限可信网络）。首次 `portless trust`；代理默认 443（需 sudo，否则 `portless proxy start --port 1355 --https`）。别名要等代理运行（`pnpm dev`）后才可访问，`portless clean` 后需重跑 `api:dev`。不经 portless：`pnpm dev:plain`（3000）/ `pnpm api:run`（62802）/ `PORTLESS=0 pnpm dev`。

### i18n 与内容

- **I18n**: `useI18n` / `$t()` 自动导入；客户端共享类型放 `app/types/`（显式 import，不自动导入）。
- **I18n key 约定**: kebab-case，全局通用归 `global.*`；页面级文案按路由命名空间，标题一律 `<路径各段以 . 连接>.title`，其余同前缀，顶栏面包屑据此取标题；4 个语言文件 key 集合必须一致，改动后 `pnpm fmt` 排序。
- **首页介绍文案**: 在 `i18n/locales/intro.<locale>.json`，经 `nuxt.config.ts` 里各 locale 的 `files` 与主语言文件合并；info chips 直接写在 `pages/index.vue` 模板里，技能结构在 `app/data/profile.json`（`tech_stack`、`languages`，语言名用 `i18nKey`）。城市 chip 只在客户端读取 `/api/city` 的 `resident`，悬浮面板展示地图 SVG 与天气。
- **Dayjs locale sync**: `setDayjsLocale(locale)` 在 locale 变化时调用（app.vue watcher 已做）；另提供 `formatRelativeTime`。别叫 `setLocale`（与 vue-i18n 自动导入同名）。
- **文章语言与站点语言解耦**: 博客详情用 `?lang=<code>` 选正文版本，不调用 `setLocale`；语言切换用 `<button>`，路径固定当前站点 locale，静态 HTML 里不能出现带 `?lang` 的 `<a>`。详情页只列实际存在的版本，canonical 指向所选版本正式路由；切换后重新初始化代码块复制、标题锚点与目录滚动监听。
- **博客 AI 标注**: `aiGenerated: true` 表示含 AI 内容；`aiReview` 仅在含 AI 内容时填，取值 `rough` / `basic` / `full`；`aiTranslated: true` 表示 AI 翻译。经 `server/utils.ts` 白名单透传，缺省 false。列表与详情按需显示徽标。
- **文章日期**: `date` 首次发布、`edit` 最后修改正文；每次修改文章都要把 `edit` 更新为当天。`bun scripts/check-blog-dates.ts` 校验两者与 git 提交日期，机械提交经 `IGNORED_COMMIT_PATTERNS` 排除。
- **zh-Hant 由 zh-Hans 生成**: `pnpm gen:zh-hant [slug...]` 用 OpenCC 转换，生成结果直接提交，不要手改。行内代码原样保留；`date` / `edit` / `aiGenerated` / `aiReview` 保持原值。

### 字体、样式与布局

- **字体**: 全部来自 `fonts-cdn.sharpdotnut.com`。`fonts.css` 定义 `--font-family`（Inter + Source Han Sans CN/TW/JP，按 `:lang()` 切字形）与 `--font-family-monos`（Maple Mono + Resource Han Rounded CN/TW/JP）。`app.vue` 按 locale 注入对应 CSS。博客正文带 `:lang="article.lang"`。新增字体家族需确认 CDN 的 `.woff2` 带 CORS 头。
- **Styling**: Tailwind v4，无 `tailwind.config.*`。`vite.ssr.noExternal: ['tailwindcss']` 必须保留（Vite 8 回归 workaround）。`build.transpile: ['reka-ui']` 必须保留，否则 SSR 下两份 `@vue/runtime-core`，async/Suspense 页面 `renderSlot` 报 `reading 'ce'`。
- **视觉令牌**: 颜色 / 层级只用 `base.css` 的 `--color-*`/`--card-*`/`--shadow-*` + `surface.css` 的 5 个类；层级由 `KSurface`/`KCard` 的 `level` 落 `data-level`。禁止一次性透明度 / 模糊类（`bg-black/*`、`bg-white/*`、`text-white/*`、`backdrop-*`）。顶栏用 `.k-glass-bar`，改 `--glass-filter-bar` brightness 或 alpha 必须重算补色与对比度。控件用 `--color-control-bg`/`--color-control-border`，控件内文本只用 `--color-text-1`/`-2`。改颜色令牌后跑 `bun scripts/check-contrast.ts`。别在组件里写 `cursor-*`（base.css 未分层规则优先）。`--color-trans-*` / `.trans-*` 只做旗面装饰。
- **最外层容器只用 `overflow-x-clip`**: 不要写 `overflow-x: hidden`（单轴 hidden 会变滚动容器，使其内 `position: sticky` 失效）。
- **版式宽度**: 正文 `--content-width`（800px）、右侧边栏 `--sidebar-width`（256px），定义在 `base.css`。边栏左侧与正文间距 16px、右侧留白 16px，`sidebar:` 变体在 `main.css` 取 1088px。`sidebar:` 只在 ≥1088px 生效；≥1376px（两侧都能对称留出「边栏 + 左右留白」）时正文绝对居中，1088–1375px 时左侧压缩、正文右移，更窄时整栏隐藏。改宽度令牌必须同步重算断点。`--app-bar-height` 同时用于正文 `mt-`、边栏 sticky `top` 与 `scroll-padding-top`。`AppBar` 复用同一套「左压缩区 + 800 内容列 + 虚拟边栏占位」分区，标题始终与正文列左右对齐。
- **响应式三档**: 只有三档，分界为 `md`（768px）与 `sidebar:`（1088px）；`sm`/`lg` 只用于正文内部细节。

  | 档   | 视口       | 顶栏                                  | 音乐入口          | 搜索入口            | 右侧边栏         |
  | ---- | ---------- | ------------------------------------- | ----------------- | ------------------- | ---------------- |
  | 狭窄 | <768px     | 标题 + 「更多」（文章页另有目录按钮） | 无                | 抽屉里的搜索行      | 无               |
  | 中等 | 768–1087px | 标题 + 搜索图标 + 音乐胶囊 + 「更多」 | 胶囊 → MusicPanel | 顶栏图标 / `Ctrl+K` | 无               |
  | 完整 | ≥1088px    | 标题 + 搜索图标 + 音乐胶囊 + 「更多」 | 胶囊 → MusicPanel | 顶栏图标 / `Ctrl+K` | 右侧 256px sticky |

  搜索只在 <768 收进抽屉（`AppMenu.vue` 用 `v-if="narrow"`）；音乐无 <768 入口；「更多」只画 `menu` 图标，语言只走抽屉 KSelect。管理端 `layouts/admin.vue` 在 `lg` 切侧栏 / 顶部 KSelect，独立于三档。
- **顶栏面包屑**: 非首页两行 —— 面包屑（`NuxtLinkLocale` 链接）+ 大字标题；首页只有站名。正文里不放返回按钮。层级按路径段生成，文案按 `<路径各段>.title` 查 i18n；文章详情末级用文章标题（经 `useAppBar`，SSR 用不换行空格占位）；查不到退回 `adminNav` 标签，仍没有则跳过。`aria-label` 取 `global.breadcrumb`。
- **hero 高度**: 首块用 `min-h-(--hero-height)`（当前 30svh）并给 `<AppPage hero>`。边栏 `mt-(--sidebar-hero-offset)`（= hero + 1rem）与正文列 `:class` 必须一致；hero 与下一块之间只允许一个列间距（hero 别写 `mb-*`、下一块别写 `mt-*`）；偏移加在 sticky 元素 `margin-top` 上，不用滚动监听。`.sidebar` 的 `padding-top: 4rem` 保证边栏与正文首卡齐平。
- **动画（GSAP）**: 唯一使用处 `pages/trans/index.vue`。`gsap` 与 `ScrollTrigger` 静态 import，`registerPlugin` 与 `matchMedia` 放 `onMounted`；`onUnmounted` 必须在 setup 同步阶段注册。补间初值取最终值，SSR 渲染真实数值。

### 组件

- **组件目录**: `app/components/` 按用途分组；`components: [{ path: '~/components', pathPrefix: false }]` —— 组件名等于文件名，别在不同目录放同名文件。
- **UI components**: `K*` 在 `app/components/ui/`；交互组件基于 Reka UI。Toast 用 `useToast` + `ToastHost`。`KCardLink` 根 `<a>` 的 `block` 类必须保留。
- **图标（Iconify）**: 只用 `material-symbols` 与 `simple-icons`。尺寸用字号类，单色随 `currentColor`。图标名必须是 `prefix:name` 完整字面量（小写 kebab-case），数据层也存全名，禁止拼接。`generate-icons.ts` 扫源码 → `icons.gen.ts`，由 `dev`/`gen:icons`/`generate` 前置执行；拼错 / 缺失 / 动态拼接会构建失败。加图标 = 在调用点写出即可。天气图标经 `weatherIcon.ts` 映射。

### 数据与外部服务

- **`app/data/`**: `useAppConfig()` 数据的唯一来源，`app.config.ts` 只做组合。`profile.json` · `links.json` · `nav.ts`（`NavEntry`）· `timeline.ts`（`TimelineEntry`）· `devices.json`（页面直接 import）· `adminNav.ts`。纯数据用 `.json`，需类型用 `.ts`。类型属于数据层，别反向依赖 `app/composables/`。
- **`app.config.ts`**: 派生 `aboutNav = nav.filter(onAbout)`。`nav` 顺序即展示顺序；`shortTitleKey` 缺省回退 `titleKey`；`useNav()` / `useAboutNav()` 解析为 `ResolvedNavEntry`。`timeline` 条目可带 `link` 与 `tag`，`/trans` 按 `tag === '性别认同'` 过滤同一份数据。
- **城市地图与天气**: `GET /api/city` 读 KV `city:maps`，缺失回退杭州 `330100`；`map` 指向 R2 静态 SVG。出图在管理端浏览器（`/admin?tab=city` 动态 `import('@kuriyona/amap-box')`），Worker 只做代理、签发上传地址、写 KV。首页城市 chips 用 `resident` + `current`（同城时合并为一个 chip）；`/status` 通过 `/api/status` 的 `city` 字段一次取回（`loadCityPayload` 与 `/api/city` 共用），预渲染阶段无数据；边界缓存是 `boundaryCache.ts`（IndexedDB）。`weather`：`cityCenter()` 取高德中心点（KV 30 天）→ QWeather（KV 30 分钟，按 adcode 分键）。详见 `backend/docs/city-map.md`。
- **缓存清除（Cloudflare）**: `/admin?tab=cache` → `router/cache.ts` 两个端点（需 `X-Auth-Key`）。token 只存 Worker（Zone:Read + Cache Purge）。返回 200 只代表请求被收下，是否清掉看 `CF-Cache-Status`。详见 `backend/docs/cache-purge.md`。
- **管理页**: 单路由 `/admin`，`?tab=` 切换（KeepAlive + ClientOnly），侧栏/顶部菜单共用 `layouts/admin.vue`。预渲染只保留默认语言，`prerender.ignore` 排除 `/en|/ja|/zh-Hant/admin`。失败文案统一经 `adminErrorText` / `adminErrorMessage`。
