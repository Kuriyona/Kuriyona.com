# 生产部署（Cloudflare Workers + D1 + KV）

单 Worker `kuriyona-web` 同时提供 Nuxt 静态站点（`assets.directory = ./dist`）与 API（`/api/*`，`run_worker_first`）。数据库为 D1（仅 `ask_table`），`/api/city` 的实时天气与上游缓存存 Workers KV，R2 通过 S3 API（aws4fetch）访问，不使用 R2 binding。

## 0. 前置

- Cloudflare 账号。认证二选一（`wrangler` 在仓库根目录运行）：
  - `wrangler login`（OAuth，权限足够）；
  - 或在使用环境变量 `CLOUDFLARE_API_TOKEN` 时，确保该 Token 具备 **Workers Scripts:Edit**、**D1:Edit** 与 **Workers KV Storage:Edit** 权限。
- ⚠️ 仓库根 `.env` 若包含 `CLOUDFLARE_API_TOKEN`，wrangler 会自动加载它，**会覆盖 OAuth 登录**。若该 Token 权限不足，`pnpm deploy` 会报 `Authentication error [code: 10000]` / `No access to the specified resource`。此时要么给该 Token 补齐权限，要么从根 `.env` 移除该行（改用 OAuth 登录）。
- 本机 Node ≥ 22、已 `pnpm install`。

> 开发机的 `~/.wrangler/config/default.toml` 保存 OAuth 凭证；仅当工作目录不在仓库根（避免加载根 `.env` 的 Token）时才走 OAuth。本次部署即从 `backend/` 目录用 `wrangler -c ../wrangler.jsonc …` 完成。

## 1. 创建 D1 数据库

```bash
pnpm exec wrangler d1 create kuriyona-db
```

把输出的 `database_id` 填入仓库根 `wrangler.jsonc` 的 `d1_databases[0].database_id`（替换占位值 `00000000-0000-0000-0000-000000000000`）。

## 2. 创建 KV 命名空间

`/api/city` 的实时天气与上游缓存存在 Workers KV：

```bash
pnpm exec wrangler kv namespace create kuriyona-kv
```

把输出的 `id` 填入仓库根 `wrangler.jsonc` 的 `kv_namespaces[0].id`（binding `STATUS_KV`）。**当前仓库里已填好**（命名空间 `kuriyona-kv`），除非换账号/重建命名空间，否则不需要再执行。

## 3. 写入生产密钥

生产环境变量用 `wrangler secret put` 写入（值取自本地密钥存储，本地开发可用仓库根 `.dev.vars`；**不要**提交任何密钥）：

```bash
for K in AMAP_KEY AUTH_KEY CLOUDFLARE_CACHE_TOKEN CLOUDFLARE_R2_ACCESS_KEY_ID CLOUDFLARE_R2_BUCKET_NAME CLOUDFLARE_R2_ENDPOINT CLOUDFLARE_R2_SECRET_ACCESS_KEY CLOUDFLARE_TURNSTILE_SECRET_KEY JWT_SECRET QWEATHER_API_KEY; do
  printf '%s' "$(grep -m1 "^$K=" .dev.vars | cut -d= -f2-)" | pnpm exec wrangler secret put "$K"
done
```

必需 7 项：`AUTH_KEY`、`CLOUDFLARE_R2_ACCESS_KEY_ID`、`CLOUDFLARE_R2_BUCKET_NAME`、`CLOUDFLARE_R2_ENDPOINT`、`CLOUDFLARE_R2_SECRET_ACCESS_KEY`、`CLOUDFLARE_TURNSTILE_SECRET_KEY`、`JWT_SECRET`。**不要设置 `CLOUDFLARE_TURNSTILE_DEV_SECRET_KEY`**（那是本地测试用）。

可选：`AMAP_KEY`（高德 Web 服务 key，两处用它：管理端 `/admin/city` 出图取边界走 `/api/city/amap` 代理，以及 `/api/city` 按常住城市查天气中心点）。**不设它不会让接口 500**：出图那条链路自己报 500，天气则回退默认城市（杭州）的固定中心点。

可选：`CLOUDFLARE_CACHE_TOKEN`（管理端 `/admin/cache` 清 Cloudflare 边缘缓存走 `/api/cache/*`）。需要 **Zone:Read**（列域名 / 用域名换 zone id）与 **Cache Purge**（`POST /zones/{id}/purge_cache`）两个权限，Zone Resources 选全部域名才能清「名下其他域名」；权限与限流见 `docs/cache-purge.md`。不设它只有清缓存那条链路 500，其余接口不受影响。

Status Neko 客户端上传 `/api/status-neko/status/v1` 时，`X-Auth-Token` 直接使用 `AUTH_KEY`；上传数据落 D1，保留 7 天，并按 `wrangler.jsonc` 的 cron 每小时清理。

### R2 凭据从哪来

`CLOUDFLARE_R2_ACCESS_KEY_ID` / `CLOUDFLARE_R2_BUCKET_NAME` / `CLOUDFLARE_R2_ENDPOINT` / `CLOUDFLARE_R2_SECRET_ACCESS_KEY` 对应 Dashboard → R2 → *Manage API tokens* 建一个 scoped 到桶 `kuriyona-r2`（Object Read & Write）的 token 时展示的那几行；过期/被删时整条链路（`/api/r2/*`、城市地图出图上传、`scripts/upload-blog-og.ts`）都会 `Unauthorized` 或 502。

|Dashboard 展示|落点|
|---|---|
|`cfat_…`（API token，**只显示这一次**）|仓库里没用它；它等价于私钥，见下|
|Access Key ID|`CLOUDFLARE_R2_ACCESS_KEY_ID`，值 = 该 token 的 **token id**（`GET /accounts/{account_id}/tokens/verify` 返回的 `result.id`）|
|Secret Access Key|`CLOUDFLARE_R2_SECRET_ACCESS_KEY`，值 = **`sha256(cfat_…)` 的 64 位 hex**（2026-10 实测）|
|S3 API 端点|`CLOUDFLARE_R2_ENDPOINT`|

所以 Secret 丢了不必重建 token，反推即可：

```bash
bun -e 'import {createHash} from "node:crypto"; const s=process.argv[1]; process.stdout.write(createHash("sha256").update(s).digest("hex")+"\n")' 'cfat_…'
```

⚠️ 反过来说 `cfat_…` 本身等同于私钥（能反推 Secret Access Key）：**不要写进任何会入库的文件**，跟 `CLOUDFLARE_R2_SECRET_ACCESS_KEY` 一样只放 `.env` / `.dev.vars` / 密码管理器。

注意 `CLOUDFLARE_CACHE_TOKEN` 是**另一个** token（清缓存专用，需 Zone:Read + Cache Purge），与 R2 这套 S3 凭据互不通用 —— 别用 R2 那个 token 去填 `CLOUDFLARE_CACHE_TOKEN`，反之亦然。

## 4. 应用迁移

```bash
pnpm exec wrangler d1 migrations apply kuriyona-db --remote
```

迁移里包含删除 `status_data`（Status 数据已迁到 Workers KV，该表不再使用）。注意顺序：**先部署新 Worker 再删表**，或在删表后立即部署 —— 旧代码仍会查该表，删表到部署之间的旧状态接口会 500。

## 5. 部署

```bash
pnpm run deploy                 # = pnpm build（generate + pagefind index）+ wrangler deploy
```

验证：

```bash
curl -s https://kuriyona-web.<sub>.workers.dev/api          # This API site of Kuriyona.com
curl -s https://kuriyona-web.<sub>.workers.dev/api/ask-box   # []
curl -s -o /dev/null -w '%{http_code}\n' https://kuriyona-web.<sub>.workers.dev/          # 200
curl -s -o /dev/null -w '%{http_code}\n' https://kuriyona-web.<sub>.workers.dev/pagefind/pagefind.js  # 200
```

## 6. 自定义域（本次未执行）

当前 `kuriyona.com` 仍指向 Cloudflare Pages，未绑定到 Worker。切换步骤：

1. 在 Cloudflare Pages 项目里移除 `kuriyona.com` 自定义域。
2. 打开 `wrangler.jsonc` 中的 `routes` 注释：
   ```jsonc
   "routes": [{ "pattern": "kuriyona.com", "custom_domain": true }]
   ```
3. `pnpm run deploy`。若报 DNS 记录冲突，先在 DNS 面板删除/调整旧记录。

回滚：移除 `wrangler.jsonc` 的 `routes` 后重新 deploy，并在 Pages 项目重新加回 `kuriyona.com` 自定义域。

## 附：旧数据

本次未迁移旧的 MySQL 数据（D1 从空库开始），旧数据仍留在原服务器的 MySQL 中。
