import tailwindcss from '@tailwindcss/vite';
import child_process from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { resolve, extname } from 'path';

const gitHash = child_process.execSync('git rev-parse --short HEAD').toString().trim();

const locales = [
  { code: 'zh-Hans', name: '简体中文', files: ['zh-Hans.json', 'intro.zh-Hans.json'] },
  { code: 'zh-Hant', name: '繁体中文', files: ['zh-Hant.json', 'intro.zh-Hant.json'] },
  { code: 'en', name: 'English', files: ['en.json', 'intro.en.json'] },
  { code: 'ja', name: '日本語', files: ['ja.json', 'intro.ja.json'] },
];

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  build: {
    transpile: ['reka-ui'],
  },
  ssr: true,
  // 组件按用途分目录（ui/ 通用原语 · layout/ 全站骨架 · blog / home / sidebar / timeline 按页面），
  // 但组件名只取文件名：分组不改变 `<KCard>` / `<AppBar>` / `<SidebarClock>` 这些调用名，
  // 也避免 `layout/AppBar.vue` + `layout/AppMenu.vue` 之类被拼成 `LayoutAppBar` 这种前缀名。
  components: [{ path: '~/components', pathPrefix: false }],
  modules: ['@vueuse/nuxt', '@nuxtjs/i18n', '@nuxtjs/sitemap', '@pinia/nuxt'],
  nitro: {
    output: {
      dir: '.output',
      publicDir: 'dist',
    },
    prerender: {
      // Nitro 对字符串形式的 ignore 用 startsWith 前缀匹配（不是 glob），`/admin/**` 永远匹配不到。
      // 管理端收口为单路由 /admin，只预渲染默认语言；带语言前缀的 admin 不生成（直接访问 404）。
      ignore: [
        ...locales.filter((l) => l.code !== 'zh-Hans').map((l) => `/${l.code}/admin`),
        // 状态页暂时禁用（`app/data/nav.ts` 的 `statusPageEnabled`）：不预渲染，访问走 404。
        '/status',
        ...locales.filter((l) => l.code !== 'zh-Hans').map((l) => `/${l.code}/status`),
      ],
    },
  },
  i18n: {
    defaultLocale: 'zh-Hans',
    locales,
    strategy: 'prefix_except_default',
  },
  vite: {
    // Vite 8 回归：SSR build 会把裸 CSS `@import 'tailwindcss'` 当外部依赖返回原
    // specifier，postcss-import 于是尝试打开 <root>/tailwindcss 并 ENOENT。
    // 上游：vitejs/vite#23096（修复 PR vitejs/vite#23099）。修复发布后可移除。
    ssr: {
      noExternal: ['tailwindcss'],
    },
    plugins: [
      tailwindcss(),
      {
        name: 'pagefind-dev',
        configureServer(server) {
          // dist/ 不能放索引：Nitro 的 prepare() 在每次 dev 启动时 rm -rf output.publicDir
          // （本仓 publicDir = dist），索引会被删掉、/pagefind/* 全 404。
          // `pnpm index` 把索引写到 .cache/pagefind，再复制一份到 dist/pagefind 供部署。
          const pagefindDir = resolve('.cache/pagefind');
          const mimeMap: Record<string, string> = {
            '.js': 'application/javascript',
            '.css': 'text/css',
            '.wasm': 'application/wasm',
            '.json': 'application/json',
            '.html': 'text/html',
            '.pf_meta': 'application/octet-stream',
            '.pf_fragment': 'application/octet-stream',
          };
          server.middlewares.use((req, res, next) => {
            const url = new URL(req.url || '/', 'http://localhost');
            if (!url.pathname.startsWith('/pagefind/')) return next();
            const filePath = resolve(pagefindDir, '.' + url.pathname.replace('/pagefind/', '/'));
            if (!filePath.startsWith(pagefindDir)) return next();
            if (!existsSync(filePath)) return next();
            const ext = extname(filePath);
            if (mimeMap[ext]) res.setHeader('Content-Type', mimeMap[ext]);
            res.statusCode = 200;
            res.end(readFileSync(filePath));
          });
        },
      },
    ],
    define: {
      GIT_HASH: JSON.stringify(gitHash),
      BUILD_TIME: JSON.stringify(new Date().toISOString()),
    },
    optimizeDeps: {
      include: [
        '@iconify/vue',
        '@kuriyona/amap-box',
        'dayjs',
        'dayjs/plugin/duration',
        'dayjs/plugin/relativeTime',
        'dayjs/locale/zh-cn',
        'dayjs/locale/zh-tw',
        'dayjs/locale/ja',
        'ky',
        'es-toolkit',
        'markdown-exit',
        'vue-turnstile',
        'gsap',
      ],
    },
  },
  css: ['~/assets/css/main.css'],
  devtools: { enabled: true },
  site: {
    url: 'https://kuriyona.com',
    name: "Kuriyona's Space",
  },
  sitemap: {
    // `/status` 暂时禁用，同 `nitro.prerender.ignore`；恢复时一并移除。
    exclude: ['/admin/**', '/status', '/*/status'],
  },
});
