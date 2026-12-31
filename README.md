# 个人站（M1 骨架）

从零重建的个人站 Monorepo，全 TypeScript 技术栈：

- **前端**：Astro + React Islands + Tailwind CSS（`apps/web`）
- **后台**：Payload 3 + PostgreSQL（`apps/cms`）
- **共享包**：类型、常量、校验（`packages/shared`）
- **部署**：Nginx + Docker Compose（`deploy/`），GitHub Actions（`.github/workflows/`）

当前为 **M1 骨架阶段**：只包含可运行的最小骨架（首页、SSR 占位页、Payload 后台与 `/api/health`、PostgreSQL 迁移）。
内容模型、搜索、多语言、表单、会员、License、支付均在后续里程碑实现。

## 项目进度

**在线进度看板**：[monorepo-progress.vercel.app](https://monorepo-progress.vercel.app/)（交互式，`progress/` 更新后自动同步）

- 总览（GitHub 直接可读）：[PROGRESS.md](./PROGRESS.md)
- 离线备用：[progress/index.html](./progress/index.html)（单文件看板，下载后用浏览器打开）
- 数据源与维护方式：[progress/README.md](./progress/README.md)（修改 `progress/progress-data.json` 后运行 `pnpm progress:generate`）

## 目录结构

```text
.
├─ apps/
│  ├─ web/                 # Astro 前端（首页 SSG，/blog 与 /healthz 为 SSR）
│  └─ cms/                 # Payload 3 后台（Next.js）
├─ packages/shared/        # 前后端共享类型、常量、校验
├─ scripts/dev.mjs         # 本地开发编排（嵌入式 PostgreSQL + CMS + Web）
├─ deploy/
│  ├─ docker-compose.yml   # postgres + cms + web + nginx
│  ├─ nginx/nginx.conf     # 统一入口与路径分流
│  ├─ .env.example
│  └─ README.md            # 云服务器部署说明
└─ .github/workflows/      # CI 与自动部署流水线
```

## 本地开发（Windows / macOS / Linux）

前置条件：

- **Node.js 22.23.4**（Payload 3.93 要求 `^22.23.4 || >=24.22.1`，见 `.nvmrc`）
- **pnpm 10**：`corepack enable` 或 `npm i -g pnpm@10.12.4`
- 不需要 Docker；也不需要单独安装 PostgreSQL（脚本会自动启动嵌入式 PostgreSQL）

步骤：

```powershell
pnpm install
pnpm dev
```

启动后：

| 地址 | 说明 |
|---|---|
| http://localhost:4321 | Astro 前端首页（本地直连） |
| http://localhost:3000/admin | Payload 后台（首次访问会引导创建管理员） |
| http://localhost:3000/api/health | Payload 健康检查 |

`pnpm dev` 会自动：

1. 在 `.pgdata/` 初始化并启动嵌入式 PostgreSQL（端口 5432，数据库 `site`）；
2. 启动 `apps/cms`（Next.js，端口 3000）；
3. 启动 `apps/web`（Astro，端口 4321）。

可选配置：复制 `.env.example` 为 `.env` 后修改。若已有 PostgreSQL（本机安装或 Docker），在 `.env` 中设置 `DATABASE_URL` 即可跳过嵌入式数据库。首次连接空库需执行迁移：

```bash
pnpm --filter @site/cms migrate
```

### 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 启动本地数据库 + CMS + Web |
| `pnpm dev:web` / `pnpm dev:cms` | 单独启动前端 / 后台（需先有可用数据库） |
| `pnpm db:up` | 仅启动嵌入式 PostgreSQL（前台） |
| `pnpm build` | 构建 web 与 cms |
| `pnpm typecheck` | 类型检查（Astro check + tsc） |
| `pnpm --filter @site/cms migrate` | 执行 Payload 数据库迁移 |
| `pnpm --filter @site/cms migrate:create <name>` | 生成新的数据库迁移 |
| `pnpm generate:types` | 生成 Payload TypeScript 类型 |

> `pnpm build` 构建 Payload 时需要 `PAYLOAD_SECRET`：本地可先复制 `.env.example` 为 `.env`，或直接运行 `pnpm dev`（脚本自带开发默认值）。

### 内容与草稿预览（M2）

- Payload 集合：`posts`（文章，Lexical 正文、草稿/发布、发布时间、标签、封面 URL、SEO）、`products`（产品，功能/截图 URL/视频/价格引用）；内容字段已开启 Payload localization（`zh` 默认、`en` 预留），本轮前端只输出 `zh`。
- 文章列表 `/blog` 与详情 `/blog/[slug]` 使用 Astro SSR（`prerender = false`），发布后刷新即见，无需重新构建。
- 草稿预览：后台登录用户在文章编辑页点击预览会获得带签名令牌的 `/blog/preview/<slug>?token=...` 链接；也可调用 `GET /api/preview-token?slug=<slug>`（需后台登录态）。预览页 SSR 且 `noindex`，无令牌返回 401、无效/过期令牌返回 403，不泄露草稿内容。令牌默认 1 小时有效，使用 `PAYLOAD_SECRET` 做 HMAC-SHA256 签名。
- 产品页 `/products`、`/products/[slug]` 为构建时静态生成（SSG）；构建环境无法访问 CMS 时回退为空列表占位。
- 媒体库与素材工具已接入：Payload `media` 集合、腾讯云 COS（S3 兼容）存储、Pexels/Unsplash/Pixabay 图库、AI 生图 provider 抽象（当前 Mock）、SVG 清洗转 2x PNG，以及 Markdown / Lexical 共用的媒体选择抽屉。详见下文「媒体库与素材工具」与 [deploy/media.md](./deploy/media.md)。封面、截图仍可使用 URL 字段，历史内容不受影响。
- **Markdown 双格式**：`posts.contentFormat` 支持 `lexical`（默认）/ `markdown`；`contentMarkdown` 仅在 Markdown 格式下生效，已有内容不自动转换。后台提供等宽编辑区与服务端清洗后的预览（`POST /api/markdown-preview`，需登录）；Astro 端 `renderMarkdown` 使用 marked + sanitize-html 白名单清洗（禁用脚本、事件属性与 `javascript:`/`data:` 等危险协议），预览页与详情页共用同一套渲染分支。
## 媒体库与素材工具

- **存储**：新增 Payload `Media` 集合（`media`，媒体库）。生产环境通过 `@payloadcms/storage-s3` 写入腾讯云 COS（S3 兼容），**不写服务器本地磁盘**；本地开发未配置 COS 时回退到 `apps/cms/media/`（已 gitignore）。生产环境未配置 COS 时上传接口会明确报错，不会静默落盘。
- **环境变量**：`COS_SECRET_ID`、`COS_SECRET_KEY`、`COS_BUCKET`、`COS_REGION`、`COS_ENDPOINT`、`COS_PUBLIC_BASE_URL`（可选 `COS_FORCE_PATH_STYLE`）；图库 `PEXELS_API_KEY`、`UNSPLASH_ACCESS_KEY`、`PIXABAY_API_KEY`；AI 生图真实厂商尚未接入，当前仅 Mock，无需密钥。密钥只走环境变量，不写入仓库。
- **管理员素材抽屉**：Markdown 编辑器工具栏新增「插入图片」「SVG 转 PNG」；Lexical 固定工具栏新增「图片」按钮。两者复用同一个 `MediaPicker` 抽屉，标签为 **媒体库 / 图库 / AI 生图 / SVG 转 PNG**，插入后保留 `alt`、`caption`、`credit`。
- **图库**：Pexels + Unsplash + Pixabay 搜索仅在服务端调用，选中后由服务端按 provider ID 重新获取原图信息并下载原图（限制 HTTPS、单图 15MB、图片类型与尺寸校验），保存作者、作者用户名、作者主页、来源页面链接、许可信息与 `providerId` 到 Media；Unsplash 导入时按 API 规范调用 `links.download_location` 标记下载；下载地址严格限制为 Pexels / Unsplash / Pixabay 官方 CDN 域名（`images.pexels.com`、`images.unsplash.com`、`plus.unsplash.com`、`cdn.pixabay.com` 与 `pixabay.com/get/`），禁止客户端传入任意 URL（防 SSRF）。
- **AI 生图**：`src/lib/ai-image.ts` 定义 provider 抽象，当前提供 Mock 演示与「真实厂商（待接入）」占位；后续接入真实厂商时在服务端实现 `generate()` 并读取服务端密钥。
- **SVG 转 PNG**：后台支持粘贴 SVG 或上传 `.svg`，服务端使用 `@xmldom/xmldom` 白名单清洗（移除 `script`、`foreignObject`、`on*` 事件、`style`、外部引用等），限制 200KB / 2000 节点 / 64 层 / 50k 文本 / 尺寸，再用 `sharp` 转为 2x PNG 上传媒体库，返回 URL 与 Markdown。
- **接口（全部需管理员登录）**：`GET /api/media-tools/media`、`POST /api/media-tools/upload`、`DELETE /api/media-tools/media`、`GET /api/media-tools/stock/status`、`GET /api/media-tools/stock/search`、`POST /api/media-tools/stock/import`、`GET /api/media-tools/ai/status`、`POST /api/media-tools/ai/generate`、`POST /api/media-tools/svg-to-png`。Payload `media` 集合写操作仅管理员，读取作为文章公开资源开放。
- **文章渲染**：Markdown 的 `<figure class="article-figure">` 与 Lexical 的 `upload` 节点均渲染为带说明与署名的图片；`packages/shared` Markdown 清洗白名单已补充 `figure` / `figcaption` / `span`。
- **数据库迁移**：`apps/cms/src/migrations/20261218_025305_media_library.ts`（`cms` 容器启动时自动执行）。
- **完整配置、COS 桶创建、密钥、图库 key、故障排查**：见 [deploy/media.md](./deploy/media.md)。

## 沉浸写作与 AI 元数据

- **入口**：文章新建/编辑路由默认直接进入沉浸写作全屏页；顶部「返回」直接回到文章列表 `/admin/collections/posts`。
- **全屏写作页**：
  - 顶部栏：返回、正文格式切换（Lexical / Markdown）、状态（草稿 / 已发布）、字数、保存状态、保存草稿、预览、发布、元数据抽屉开关。
  - 正文画布：居中约 840px 宽；Markdown 模式提供格式工具栏、插入图片、SVG 转 PNG、服务端清洗后的 Markdown 预览；Lexical 模式复用原有 Lexical 编辑器与固定工具栏（含媒体库图片按钮）。
  - 自动保存：停止输入约 2.5 秒后自动保存草稿；支持 `Ctrl/Cmd + S` 保存草稿；新建文章可直接写标题或正文，缺失标题/Slug 时自动补默认值并创建草稿。
  - 默认入口：`/admin/collections/posts/create` 与 `/admin/collections/posts/:id` 默认直接进入沉浸写作；不提供旧版默认编辑页入口，旧 `?defaultEdit=1` 参数会自动清理并进入沉浸写作。
  - 右侧可折叠抽屉：标题、Slug、摘要、标签、封面（可手动填 URL 或从媒体库选择）、发布时间、正文格式、SEO（metaTitle / metaDescription / OG 图片 / noindex）；移动端自动变为底部面板。
  - 复用现有草稿预览令牌（`/api/preview-token`）、媒体库、SVG 转 PNG 与社交渠道，不改变 Lexical / Markdown 双格式与前台渲染逻辑。
- **AI 生成元数据**：
  - 抽屉内「AI 生成」按钮调用服务端接口，根据当前正文生成标题、英文短 Slug、摘要、标签、metaTitle、metaDescription；正文检测到图片时建议第一张作为封面，否则封面留空。
  - 生成结果先进入预览区，逐项勾选并可在应用前手动修改（含 Slug），点击「应用所选」后才写入表单，不直接覆盖已有内容。
  - 服务端 provider 抽象：`apps/cms/src/lib/ai-text.ts`（OpenAI-compatible `/chat/completions`），环境变量 `AI_TEXT_BASE_URL`、`AI_TEXT_API_KEY`、`AI_TEXT_MODEL`（可选 `AI_TEXT_TIMEOUT_MS`）；带超时、上游错误处理与严格 JSON 校验。密钥只在服务端读取，不下发浏览器。
  - 未配置时按钮显示「未配置」并禁用，不会伪造生成结果；本地联调可设置 `AI_TEXT_PROVIDER=mock` 使用 mock provider（界面显示 Mock 标记，不调用外部 API）。
  - 仅管理员可用接口：`GET /api/ai-metadata/status`、`POST /api/ai-metadata/generate`。
  - 图片 AI 保持原状（仍为 Mock / 待接入），本次未改动。
- **选中文字 AI 配图**：
  - 沉浸写作的 Markdown 与 Lexical 编辑器中，选中文字后出现浮动「AI 配图」动作（Lexical 固定工具栏同时提供按钮）；菜单包含可用的「DeepSeek 生成 SVG」和禁用的「Napkin AI（待接入）」。
  - 服务端接口 `GET /api/ai-figure/status`、`POST /api/ai-figure/generate`（仅管理员），复用 `AI_TEXT_BASE_URL` / `AI_TEXT_API_KEY` / `AI_TEXT_MODEL` 生成 SVG；Prompt 要求 16:9 或 4:3、带 `viewBox`、中文标签简洁、无脚本/外链/外部字体。
  - 生成后严格走现有 `svgToPng`（SVG 清洗 → 2x PNG）→ 上传 COS；前端先预览，可编辑 alt / caption / credit，确认后插入当前光标位置（保留选中原文）；失败不插入。
  - CMS 运行时镜像安装 `fonts-noto-cjk`，确保 SVG 中的中文标签转换 PNG 时正常渲染。
  - Napkin AI：服务端异步 `POST /v1/visual`（`format=png`、`language=zh-CN`、`number_of_visuals=1`）→ 轮询状态 → 下载并校验 PNG → 上传 COS；接口 `POST /api/ai-figure/napkin`（仅管理员），90 秒超时，401/402/429 等错误明确提示；未配置时菜单禁用并显示「未配置」。
- **图片灯箱与暗色模式**：
  - 文章图片灯箱支持适配屏幕、按钮/滚轮/双击缩放（最大 300%）、拖动平移、重置，移动端支持双指缩放；内联 SVG 与 PNG 均可用，不影响公众号二维码灯箱。
  - 页头与移动菜单提供亮色 / 暗色 / 跟随系统主题切换，`localStorage` 记忆并在首屏前应用，覆盖首页、产品、博客、文章、预览、404、搜索弹层、二维码、页脚、代码块、表格、表单与灯箱；文章内透明底 SVG/图片在暗色模式下加浅色衬底。

### Docker Compose（可选）

本地也可以用 Docker 只起 PostgreSQL：

```bash
docker run -d --name site-postgres -p 5432:5432 \
  -e POSTGRES_DB=site -e POSTGRES_USER=site -e POSTGRES_PASSWORD=site \
  postgres:17-alpine
```

然后在根目录 `.env` 设置 `DATABASE_URL=postgres://site:site@127.0.0.1:5432/site`，再执行 `pnpm dev`。

## 生产部署

- **GitHub Actions 自动部署（推荐）**：见 [deploy/github-actions.md](./deploy/github-actions.md)。工作流 `.github/workflows/deploy.yml` 在 push `main` / `v*` 标签或手动触发时，通过 SSH 用 `git archive` 上传源码（约 130 KB）到服务器 `<DEPLOY_PATH>`（示例路径，真实值见 GitHub Secrets `DEPLOY_PATH`），在服务器本地执行 `deploy.sh`（Docker Compose 构建并启动）并完成健康检查。生产访问地址：`https://aicoglab.com`（HTTP 自动跳转 HTTPS，证书续期见部署文档第 9 节）。
  - 必填 Secrets：`DEPLOY_HOST`、`DEPLOY_USER`、`DEPLOY_SSH_KEY`、`DEPLOY_PATH`；可选 `DEPLOY_PORT`、`DEPLOY_KNOWN_HOSTS`。
  - 首次部署应用配置 Secrets：`SITE_URL`、`POSTGRES_PASSWORD`、`PAYLOAD_SECRET`（可选 `HTTP_PORT`、`POSTGRES_DB`、`POSTGRES_USER`）；服务器已有 `deploy/.env` 时自动保留。
  - 回滚：手动触发工作流并填写旧提交 SHA 作为 `git_ref`。
- **手动部署（Ubuntu + Docker）**：见 [deploy/README.md](./deploy/README.md)。上传并解压源码包后，在服务器执行：

```bash
cd personal-site/deploy
./deploy.sh
```

脚本会检查 Docker、按需从 `.env.example` 生成 `.env` 并提示必填项（`POSTGRES_PASSWORD`、`PAYLOAD_SECRET`、`SITE_URL`）、执行 `docker compose up -d --build` 并完成健康检查。也可手动 `cp .env.example .env` 填写后运行 `docker compose up -d --build`。

Nginx 统一入口按路径分流：

- `/products`：Astro 静态产物（SSG 产品页）
- `/`、`/blog`、`/blog/preview`、`/posts`、`/search`、`/preview`、`/healthz`：Astro Node SSR（首页「最近写下」与 `/blog` 实时读取同一个 CMS 已发布文章数据源）
- `/admin`、`/api`、`/_next/`：Payload 3

## 约束与约定

- 仅使用 TypeScript；文章类页面后续必须保持 `prerender = false`（SSR），不得改为构建时生成。
- 密钥只通过环境变量注入；`.env`、`.pgdata/` 已加入 `.gitignore`。
- 媒体统一走腾讯 COS（生产不落本地磁盘）；素材接口仅管理员可用，上传文件名随机化，图库下载做 CDN 白名单校验，SVG 严格清洗。
- 后台管理员与前台会员分离；会员与 License 两套权益在 M4 分开实现。

## 品牌规范

- 可见品牌名统一写作 **AICOGLAB**（全大写），不得使用其他大小写或拼写变体。
- 域名、URL 与邮箱等技术标识保持小写：`aicoglab.com`、`https://aicoglab.com`。
- 代码包名、容器名、环境变量、文件路径与 GitHub 仓库名等技术标识保持原样，不因品牌大小写调整而修改。

## 社交渠道扩展

- 后台入口：Payload Admin → **设置 → 站点设置（SiteSettings）→ 社交渠道（socialChannels）**。
- 每个渠道可配置 `platform`（wechat / bilibili / xiaohongshu / github / email / other）、`label`、`accountName`、`handle`、`url`、`qrCodeUrl`、`description`、`enabled`、`placements`（footer / article / about）与 `sortOrder`。
- `enabled` 控制是否展示，`placements` 控制展示位置：`footer` 全站页脚、`article` 文章详情底部、`about` 首页关于区；`sortOrder` 数字越小越靠前。
- 后续新增 B 站、小红书等渠道只需在后台添加数据并配置 `enabled` 与 `placements`，前端无需改代码：有 `qrCodeUrl` 的渠道渲染二维码卡片，有 `url` 的渠道渲染图标 + 链接；未配置的渠道不会产生空占位。
- 当前二维码使用仓库静态资源，例如 `/assets/social/wechat-qrcode.jpg`（文件位于 `apps/web/public/assets/social/`）；COS 媒体库接入后，直接把 `qrCodeUrl` 替换为 COS 地址即可。

## 字体规范

- 字体方案：A 宋黑经典，全部自托管，不使用 Google Fonts 等外链字体。
  - 标题：Noto Serif SC 700
  - 正文 / UI：Noto Sans SC 400 / 500 / 600
  - 技术标签 / 代码：Noto Sans Mono 400 / 500
- 通过 Fontsource npm 包按需引入字重：`@fontsource/noto-serif-sc/700.css`、`@fontsource/noto-sans-sc/400.css`、`500.css`、`600.css`、`@fontsource/noto-sans-mono/400.css`、`500.css`；由 Astro/Vite 打包为站内静态资源，`@font-face` 使用 `font-display: swap`。
- CSS 变量统一使用：
  - `--font-serif: "Noto Serif SC", serif;`
  - `--font-sans: "Noto Sans SC", sans-serif;`
  - `--font-mono: "Noto Sans Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;`
- 排版基线：hero `86px / 1.14 / 0.02em`，文章标题 `54px / 1.3 / 0.015em`，正文 `16.5px / 1.85`；标题 700，正文 400，强调 600。后续新增页面统一使用上述变量与字重，不再引入楷体、旧宋体或系统字体栈。
- 字体授权：Noto Serif SC、Noto Sans SC、Noto Sans Mono 均采用 SIL Open Font License 1.1（OFL-1.1）。Fontsource 仅负责 npm 分发与打包，字体版权归 Noto / Google 项目所有，许可证随依赖包一并分发。
