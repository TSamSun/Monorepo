# 媒体库 / COS / 图库 / SVG 工具配置说明

本文档覆盖文章配图与素材工具的生产配置、密钥管理、图库 API Key、SVG 转 PNG 用法与故障排查。

> 脱敏说明：文中以 `<DEPLOY_PATH>`、`<COS_BUCKET>`、`<COS_REGION>` 作为占位符，仓库不写入真实部署路径与 COS 桶名（含 APPID）；真实值见服务器 `deploy/.env` 与 GitHub Secrets，见 [README.md](./README.md) 第 0 节「脱敏 / 敏感信息说明」。

## 1. 架构与存储策略

- Payload 集合：`media`（后台「内容 → 媒体库」）。
- 生产环境：通过 `@payloadcms/storage-s3`（S3 兼容协议）写入腾讯云 COS，**不写服务器本地磁盘**。
- 本地开发：未配置 COS 时回退 `apps/cms/media/`（已加入 `.gitignore`）。
- 生产环境若缺少 COS 凭据：上传会在 `beforeOperation` 阶段明确报错「媒体存储未配置」，不会回退本地磁盘。
- 媒体 URL 由 `COS_PUBLIC_BASE_URL` 拼接，例如：
  `https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com/media/<random>.jpg`（`<COS_BUCKET>` 为含 APPID 的真实桶名，`<COS_REGION>` 如 `ap-nanjing`）
- 数据库迁移：`apps/cms/src/migrations/20261218_025305_media_library.ts`，`cms` 容器启动时自动执行 `payload migrate`。

## 2. 创建腾讯云 COS 桶

1. 登录腾讯云控制台 → **对象存储 COS** → 创建存储桶：
   - 桶名：`<COS_BUCKET>`（形如 `<bucket>-<APPID>`，桶名含 APPID；真实值见服务器 `deploy/.env`，不写入仓库）
   - 地域：`ap-nanjing`（南京）
   - 访问权限：**公有读私有写**
   - 不需要开启静态网站、CDN 或跨域 CORS（图片由服务端上传，浏览器只通过 `<img>` GET 读取；不需要浏览器直传）。
2. 确认桶内可创建 `media/` 前缀对象。
3. 建议为媒体库创建子账号 / CAM 用户并只授予该桶的读写权限，避免使用主账号密钥：
   - 权限示例：`QcloudCOSDataFullControl` 仅绑定该桶资源，或自定义策略允许 `cos:PutObject`、`cos:GetObject`、`cos:DeleteObject`、`cos:HeadObject`、`cos:ListParts`、`cos:AbortMultipartUpload` 等。
4. 记录：
   - SecretId / SecretKey
   - Bucket：`<COS_BUCKET>`
   - Region：`<COS_REGION>`（如 `ap-nanjing`）
   - Endpoint：`https://cos.<COS_REGION>.myqcloud.com`
   - Public Base URL：`https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com`

> 腾讯云 COS 默认使用虚拟主机风格（`<bucket>.cos.<region>.myqcloud.com`）。仅在使用 MinIO / 本地 S3 mock 等需要路径风格的场景设置 `COS_FORCE_PATH_STYLE=true`。

## 3. 服务器 `.env` 配置

编辑服务器上的 `<DEPLOY_PATH>/deploy/.env`（权限保持 `600`），追加（`COS_BUCKET` 填含 APPID 的真实桶名，`COS_REGION` 填实际地域）：

```dotenv
# 腾讯云 COS（生产必填）
COS_SECRET_ID=你的SecretId
COS_SECRET_KEY=你的SecretKey
COS_BUCKET=<COS_BUCKET>
COS_REGION=<COS_REGION>
COS_ENDPOINT=https://cos.<COS_REGION>.myqcloud.com
COS_PUBLIC_BASE_URL=https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com
# COS_FORCE_PATH_STYLE=false

# 免费图库（可选）
PEXELS_API_KEY=你的PexelsKey
UNSPLASH_ACCESS_KEY=你的UnsplashAccessKey
PIXABAY_API_KEY=你的PixabayKey
```

说明：

- `deploy/docker-compose.yml` 已把上述变量透传给 `cms` 容器；`deploy/.env` 不入库、不随源码包分发。
- 修改 `.env` 后重启 CMS 即可生效：
  ```bash
  cd <DEPLOY_PATH>/deploy
  docker compose up -d cms
  docker compose logs --tail=80 cms
  ```
- 不要将真实密钥写入仓库、README、Dockerfile 或 Git 提交；`.env` 已被 `.gitignore` 忽略。

## 4. GitHub Secrets（可选，仅首次生成服务器 `.env` 时使用）

仓库 **Settings → Secrets and variables → Actions** 可选添加：

| Secret | 说明 |
|---|---|
| `COS_SECRET_ID` | 腾讯云 SecretId |
| `COS_SECRET_KEY` | 腾讯云 SecretKey |
| `COS_BUCKET` | `<COS_BUCKET>`（含 APPID 的真实桶名，见服务器 `deploy/.env`） |
| `COS_REGION` | `<COS_REGION>`（如 `ap-nanjing`） |
| `COS_ENDPOINT` | `https://cos.<COS_REGION>.myqcloud.com` |
| `COS_PUBLIC_BASE_URL` | `https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com` |
| `PEXELS_API_KEY` | Pexels API Key（可选） |
| `UNSPLASH_ACCESS_KEY` | Unsplash Access Key（可选） |
| `PIXABAY_API_KEY` | Pixabay API Key（可选） |

工作流只在服务器**尚无** `deploy/.env` 时用这些 Secrets 生成文件；服务器已存在 `.env` 时不会覆盖。因此已有环境请直接按第 3 节编辑服务器 `.env`。

## 5. 图库 API Key

- **Pexels**：在 <https://www.pexels.com/api/> 注册应用获取 API Key，配置 `PEXELS_API_KEY`。搜索接口服务端调用 `https://api.pexels.com/v1/search`，导入时按图片 ID 重新获取原图地址。
- **Unsplash**：在 <https://unsplash.com/developers> 创建应用获取 Access Key，配置 `UNSPLASH_ACCESS_KEY`（兼容 `UNSPLASH_API_KEY`）。搜索接口服务端调用 `https://api.unsplash.com/search/photos`，导入时调用 `https://api.unsplash.com/photos/:id` 获取原图信息，并按 API 规范触发 `links.download_location` 标记下载；下载原图时按博客展示需求请求 `w=1280&q=80&fm=jpg&fit=max` 的 JPEG（避免跨境下载数 MB 原图超时），仍受 15MB 上限与图片类型/尺寸校验约束；保存 `author`、`authorUsername`、`authorUrl`（profile）、`sourceUrl`、`license`（Unsplash License）与 `providerId`。
- **Pixabay**：在 <https://pixabay.com/api/docs/> 获取 API Key，配置 `PIXABAY_API_KEY`。搜索接口服务端调用 `https://pixabay.com/api/?key=...&q=...&image_type=photo&per_page=12&safesearch=true&lang=zh`；导入时按图片 ID 获取 `largeImageURL` 或 `fullHDURL`，下载后上传 COS；保存 `author`（user）、`authorUrl`、`sourceUrl`（pageURL）、`license`（Pixabay Content License）与 `providerId`。
- 未配置时，后台「图库」标签状态行分别显示 Pexels / Unsplash / Pixabay「已配置 / 待配置」，搜索返回 503 和明确的缺失环境变量名；不会影响其他标签使用。
- 导入原图时服务端只允许下载 Pexels / Unsplash / Pixabay 官方域名（`images.pexels.com`、`images.unsplash.com`、`plus.unsplash.com`、`cdn.pixabay.com`、`pixabay.com/get/`）的 HTTPS 地址，拒绝任意 URL 与不安全重定向（防 SSRF），并限制单图 15MB、图片类型与尺寸。
- 上游 401/403（或 Pixabay 无效 key 的 400）、429 会返回明确的鉴权失败/限流提示，错误信息与日志均不包含 API Key。
- 导入后会保存 `author`、`authorUsername`、`authorUrl`、`sourceUrl`、`license`、`providerId`、`alt`、`caption`、`credit`。

## 6. AI 生图

- 当前仅提供 **Mock 演示**：不调用外部厂商，在服务端用 sharp 生成占位 PNG 并保存到媒体库，便于验证抽屉与编辑器插入流程。
- 真实厂商尚未选定，抽屉中显示「真实厂商（待接入）」且不可选。
- Provider 抽象位于 `apps/cms/src/lib/ai-image.ts`：选定厂商后实现 `generate()`，密钥只从服务端环境变量读取（示例占位 `AI_IMAGE_API_KEY`），接口与前端不接触密钥。
- 相关接口：`GET /api/media-tools/ai/status`、`POST /api/media-tools/ai/generate`（仅管理员）。

## 7. SVG 转 PNG 工具

后台文章编辑页：

- Markdown 编辑器工具栏点击 **「SVG 转 PNG」**（或「插入图片」后切到该标签）；
- Lexical 编辑器工具栏点击 **「图片」** 后切到 **「SVG 转 PNG」** 标签；
- 可粘贴 SVG 代码，或点击「上传 .svg 文件」选择本地文件（≤ 200KB）；
- 填写 `alt` / `caption` / `credit` 后点击「转换为 2x PNG 并插入」，会直接插入当前编辑器（Markdown 插入光标处，Lexical 插入图片节点）；也可「仅转换预览」后复制 URL / Markdown。

安全限制（服务端 `apps/cms/src/lib/svg-sanitize.ts`）：

- 拒绝 DOCTYPE / ENTITY；
- 元素白名单（`svg`、`g`、`path`、`rect`、`circle`、`text`、`linearGradient` 等），自动移除 `script`、`foreignObject`、`image`、`iframe`、`object`、`embed` 等；
- 属性白名单，自动移除所有 `on*` 事件、`style`、外部 `href` / `xlink:href`、外部 `url(...)`、`javascript:` / `data:` 等；
- 限制：SVG 最大 200KB、2000 节点、64 层嵌套、50,000 字符文本、基准尺寸 ≤ 2000px 且 ≤ 4,000,000 像素；
- 输出 2x PNG，再经统一位图校验（大小、真实格式、尺寸）后写入媒体库。

## 8. 编辑器集成与插入格式

- Markdown 工具栏：**插入图片**（打开媒体库标签）、**SVG 转 PNG**（打开 SVG 标签）。
- Lexical 固定工具栏：**图片** 按钮（打开同一个媒体选择抽屉，包含四个标签）。
- 抽屉标签：**媒体库 / 图库 / AI 生图 / SVG 转 PNG**。
- 插入后保留 `alt`、`caption`、`credit`：
  - Markdown 无说明/署名时插入 `![alt](url)`；有说明或署名时插入 `<figure class="article-figure"><img …><figcaption>…<span class="figure-credit">图源：…</span></figcaption></figure>`；
  - Lexical 插入 `upload` 节点，节点 `fields` 保存 `alt`、`caption`、`credit`、`url`、`width`、`height`，前端渲染为相同 `<figure>` 结构。
- 所有素材管理接口（媒体库列表/上传/删除、图库搜索/导入、AI 生图、SVG 转 PNG）仅管理员登录态可访问（未登录返回 401）；Payload `media` 集合的创建/更新/删除要求管理员，读取作为文章公开资源开放（生产文件本身由 COS 公有读提供）。

## 9. 本地开发与 S3 mock

- 不配置任何 `COS_*` 时，本地开发直接写入 `apps/cms/media/`，无需 Docker 或云服务。
- 若要验证 S3 兼容链路，可启动本地 S3 mock / MinIO，并设置：

```dotenv
COS_SECRET_ID=test
COS_SECRET_KEY=test
COS_BUCKET=test-media
COS_REGION=us-east-1
COS_ENDPOINT=http://127.0.0.1:9000
COS_PUBLIC_BASE_URL=http://127.0.0.1:9000/test-media
COS_FORCE_PATH_STYLE=true
```

> 本地 mock 仅用于开发测试；生产环境请使用腾讯云 COS 的真实 HTTPS Endpoint。

## 10. 故障排查

| 现象 | 排查 |
|---|---|
| 上传返回 500「媒体存储未配置」 | 生产环境缺少 `COS_*` 核心变量；检查 `deploy/.env` 并 `docker compose up -d cms` |
| 上传返回 403 / AccessDenied | 检查 CAM 子账号是否具备该桶 PutObject/GetObject/DeleteObject 权限，Bucket/Region/Endpoint 是否匹配 |
| 上传成功但图片 URL 404 | 检查 `COS_PUBLIC_BASE_URL` 是否为公有读域名；确认桶权限为「公有读私有写」；确认对象前缀 `media/` 已上传 |
| 上传返回 413 | 图片超过 15MB、单边超过 8000px 或像素超过 4000 万；SVG 超过 200KB |
| 上传返回 400「无法解析图片文件」 | 文件损坏或并非真实 JPEG/PNG/WebP/GIF/AVIF；SVG 请使用「SVG 转 PNG」工具 |
| 图库显示待配置 / 503 | 设置 `PEXELS_API_KEY`、`UNSPLASH_ACCESS_KEY` 或 `PIXABAY_API_KEY` 后重启 CMS；确认 key 未过期、额度未耗尽 |
| 图库鉴权失败 / 限流 | 检查对应 API Key 是否有效（Unsplash demo 配额约 50 次/小时）；稍后重试，服务端不会回显 key |
| 图库导入返回「不在白名单」 | 只允许 Pexels/Unsplash/Pixabay 官方 CDN 地址（含 `pixabay.com/get/`）；如厂商调整 CDN 域名，需要更新 `stock-providers.ts` 白名单 |
| SVG 转换返回 400 | 检查是否为有效 XML、根节点 `<svg>`、是否含 DOCTYPE/ENTITY、尺寸/节点数是否超限 |
| 后台看不到「图片」按钮 | 确认已运行 `pnpm --filter @site/cms generate:importmap`（已提交 importMap.js）；生产需重新构建镜像 |
| 图片插入后预览不显示 | 生产检查 COS 公网 URL；本地检查 `CMS_PUBLIC_URL` 或直接访问 `http://localhost:3000/api/media/file/...` 并确认已登录后台 |
| 数据库缺 `media` 表 | 执行 `docker compose run --rm cms pnpm exec payload migrate`，或重启 `cms` 容器触发自动迁移 |

## 11. 快速验证

```bash
# 未登录访问素材接口应为 401
curl -i https://aicoglab.com/api/media-tools/media

# 健康检查
curl -s https://aicoglab.com/api/health
```

登录后台后：进入任意文章编辑页 → 点击 Markdown「插入图片」或 Lexical「图片」→ 依次验证媒体库上传/删除、图库搜索与下载原图、AI Mock 生成、SVG 转 PNG 并插入；保存文章后访问文章详情确认图片、说明与署名正常显示。
