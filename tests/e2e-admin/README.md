# 后台 E2E（`tests/e2e-admin/`）

FEAT-003 第一期新增的后台管理界面 E2E 套件：**真实 Payload CMS + 嵌入式 PostgreSQL**，与前台套件（`tests/e2e/`，stub CMS + Astro dist）完全独立。

## 快速开始

```bash
# 首次需安装 Playwright Chromium（仓库已有 @playwright/test 1.66.1）
pnpm exec playwright install chromium

# 运行后台 E2E（自动拉起嵌入式 PG + next dev，无需先 pnpm dev）
pnpm test:admin
```

- 只运行登录冒烟：`pnpm exec playwright test --config tests/playwright.admin.config.ts login.spec.ts`
- 只运行某个视口项目：追加 `--project admin-desktop` / `--project admin-laptop`
- 查看 HTML 报告：`tests/.output/admin-html-report/index.html`（失败 trace 在 `tests/.output/admin-test-results/`）

无需任何环境变量即可运行：harness 自行注入测试专用配置，不会读写根 `.env` 中的真实凭据（见「测试隔离」）。

## 架构

| 文件 | 作用 |
|---|---|
| `tests/playwright.admin.config.ts` | 独立 Playwright 配置：`testDir: tests/e2e-admin`、`baseURL: http://127.0.0.1:3100`、三项目（`admin-setup` / `admin-desktop` 1440×900 / `admin-laptop` 1280×800）、`webServer` 指向 harness |
| `tests/helpers/serve-cms.mjs` | 真实 CMS harness：嵌入式 PostgreSQL（端口 **5433**，数据目录 `tests/.output/pgdata`，库 `site_admin_e2e`）+ `next dev -p 3100 -H 127.0.0.1`（cwd `apps/cms`，dev 模式 `push:true` 自动建 schema） |
| `tests/e2e-admin/auth.setup.ts` | `admin-setup` 项目：种子测试管理员（`POST /api/users/first-register`，幂等）→ 真实 UI 登录 `/admin/login` → 保存 `storageState` 到 `tests/.output/admin-auth.json` |
| `tests/e2e-admin/login.spec.ts` | T-001 登录冒烟：未登录访问 `/admin` 重定向登录页；登录表单登录成功进入 `/admin`；`storageState` 复用；`/api/users/me` 会话校验 |
| `tests/e2e-admin/tokens.spec.ts` | T-002 设计 token 与主题覆盖层（AC-001、AC-008 对比度基础）：FEAT token / Payload 变量覆盖（主色 `#0f766e`、正文 `#1a2623`、辅助文字 `#566863`、圆角 4/8/12px、CJK 字体栈）、登录页/首页/列表页/产品编辑页计算样式与对比度 ≥ 4.5:1、暗色模式冒烟 |
| `tests/e2e-admin/navigation.spec.ts` | T-003 导航分组与品牌（AC-002）：侧边栏 5 分组标题与顺序（概览/内容/素材/配置/系统）、各分组实体中文名与归属（文章/产品、媒体库、AI 供应商/图库供应商/站点设置、用户管理）、「概览 → 仪表盘」链接与 `aria-current`、从首页经侧边导航到 7 个功能页点击次数 ≤2（视口 ≤1440 时展开菜单 1 击 + 导航项 1 击）、后台顶栏品牌图标（`graphics.Icon`）、登录页 AICOGLAB 品牌标识（`graphics.Logo`，纯 CSS 渐变方块，无 `<img>`） |
| `tests/e2e-admin/sidebar.spec.ts` | CR-001 T-010 侧边导航原型化（AC-011，回归 AC-002/AC-008）：侧栏 272px 白底 + 1px 分隔线；顶部品牌块（`beforeNav` 注入 `.sidebar-brand`：36px 渐变「AC」方块 + AICOGLAB + 内容管理后台）位于分组之前且无外部图片；5 分组标签顺序与 12px/600/0.08em 样式（颜色 `--theme-elevation-500` 达标对比度）；8 个导航项（`#nav-dashboard`/`#nav-posts`/`#nav-products`/`#nav-media`/`#nav-ai-providers`/`#nav-stock-providers`/`#nav-global-site-settings`/`#nav-users`）的 18px 内联 SVG mask 图标（`::before`）+ 文案 + 8px 12px 内边距/8px 圆角/14px 字号；激活态（`--brand-50` 底 + 左侧 3px `--brand-700` inset + `--brand-800` 600 字重，当前页 `div.nav__link` 与 `:has(.nav__link-indicator)`）、悬浮态（`--gray-100` 底 + `--gray-900` 字）；无 `.nav__count` 计数徽标（Q-004）；分组折叠保留；≤1440px 展开与导航项键盘焦点轮廓可见；T-013 增补移动端行为用例（视口 390×844：顶栏 `.app-header__mobile-nav-toggler` 展开侧栏、宽约 84vw、品牌块/导航项可见、`.nav__mobile-close` 收起后 `aside.nav` 重新 `inert`） |
| `tests/e2e-admin/dashboard.spec.ts` | T-004 Dashboard 统计端点与首页视图（AC-003、AC-002 快捷入口）：未登录 `GET /api/dashboard-stats` → 401 且 `no-store`；`/admin` 自定义 Dashboard 统计数与 REST 实际计数一致（`/api/posts?limit=0&draft=true` 等）；API 新建草稿后刷新首页总数/草稿数 +1、待处理草稿数同步、最近更新含新草稿；待处理深链落到已筛选列表（草稿 `where[_status][equals]=draft`、缺 alt 媒体列表、未配 Key 供应商页）；快捷入口 1 击直达新建/列表/设置页 + 从 Dashboard 经侧边导航到 7 个功能页 ≤2 击；加载骨架、mock 500 错误重试、mock 全 0 空态渲染不崩（用例数据前缀 `e2e-dash-`，`afterEach` 经 API 清理） |
| `tests/e2e-admin/list-status.spec.ts` | T-005 文章/产品列表状态筛选与徽标（AC-004）：Posts 与 Products 列表 `.status-tabs`（全部/草稿/已发布，`role=tab` + `aria-selected`）点击过滤与全部恢复、方向键切换、tab 计数与 REST `limit=0&draft=true` 总数一致；`_status` 自定义 Cell 徽标 `.status-badge.is-draft/.is-published` 文案「草稿/已发布」与 FEAT 状态 token 计算色值；搜索命中、无结果中文空态（`.no-results` 文案来自 `i18n.translations.en` 局部覆盖）、筛选+搜索组合保留 `search`；已发布 >10 条时分页翻页与「共 / 每页 10 条」中文文案；计数请求 500 时隐藏计数且筛选仍可用（用例数据前缀 `e2e-list-`，`beforeAll` 创建 11 已发布 + 2 草稿文章、2+2 产品，`afterAll` 经 API 清理） |
| `tests/e2e-admin/list-header-toolbar.spec.ts` | CR-001 T-012 列表页头部与筛选工具栏原型化（AC-014、AC-015；回归 AC-004/AC-008）：文章/产品列表头部标题（`.list-header__title` 24px/700/`--gray-900`）+ `admin.description` 说明（`.list-page-head__desc` 13px/`--gray-600` max-width 72ch）+ 右侧品牌主色中文 CTA（`.list-page-head__create` 文案「新建文章/新建产品」、href `/admin/collections/{slug}/create`、`--brand-700` 白字 8px 圆角、加号 SVG、可访问名称唯一；默认 `.list-header__title-actions` 隐藏），标题文本与 CTA 间距 ≥24px/顶部对齐/不重叠；卡片容器（`.collection-list__wrap::before` 白底/`--gray-200` 描边/12px 圆角）、`.status-tabs-wrap` 与 `.search-bar` 同行工具栏（tab 在左、搜索框在右）、激活 tab 品牌色胶囊/未激活描边、`.status-tabs__result`「筛选出 N 条」与 REST 计数一致；搜索框 8px 圆角/`--gray-300` 描边/放大镜/focus-within `--brand-600` + `--brand-100` 环；「列/筛选」次级描边按钮（13px/500）且点击打开面板（`.pill-selector` / WhereBuilder 中文「未设置筛选条件」「添加筛选条件」）；产品列表同构 + 草稿 tab 过滤 + 搜索组合；双视口无页面级横向溢出；T-013 增补批量选择断言：未选中行时空 `.list-header__actions` 不渲染空批量条（`custom.scss` `:empty { display: none }`），勾选行后出现 `--brand-50` 底 + `--brand-200` 描边 8px 圆角批量条（`.list-selection` 含计数、位于标题下方），取消勾选后隐藏（数据前缀 `e2e-t12-`，beforeAll 建 1 已发布 + 1 草稿文章/产品，afterAll 经 API 清理） |
| `tests/e2e-admin/edit.spec.ts` | T-006 文章/产品编辑页分区与操作区（AC-005）：Products 新建/编辑页 tabs「产品信息 / 发布 / SEO」切换、`publishedAt` 位于「发布」tab（描述「首次发布自动填充」）、保存草稿 → 发布（`.status__value` Draft→Published、`publishedAt` 自动补齐）；校验负面（缺必填/非法 slug 行内 `.field-error` + toast + tab `.error-pill` 错误计数、已填内容保留、修正后可保存）；Posts 编辑页底层 DOM tabs「内容 / 发布 / SEO」与「发布」tab 内 `publishedAt`、`#preview-button` 含 `/blog/preview/<slug>?token=`；沉浸写作回归（自动打开、Markdown 正文、保存草稿、发布、再次编辑保存）；草稿预览 API（未登录 401、签发 token/previewUrl、`/api/preview?token=`、无效 token 403）（用例数据前缀 `e2e-edit-`，`afterAll` 按前缀查询 + 记录 id 清理草稿/已发布版本） |
| `tests/e2e-admin/visual-pages.spec.ts` | T-007 用户/媒体/供应商/站点设置视觉统一与不回归（AC-001、AC-006/AC-007 一期口径）：用户管理/媒体库/站点设置/供应商页关键元素计算样式与旧硬编码色扫描；AI 供应商列表徽标/能力标签/默认徽标/密钥掩码/未配置徽标 token 化与编辑页 Key 留空保持原值、密钥不回显；AI 默认文本唯一、图库供应商默认唯一（快照种子→临时 e2e-t7 记录→恢复原状）、Napkin 无 Key/非法能力组合 400；MediaPicker 上传测试 PNG → 元数据编辑 → 选中插入文章封面保存 → 媒体库列表渲染 + 非栅格上传 400；站点设置添加渠道保存并恢复原值；新建用户（Payload 默认校验）并清理（用例数据前缀 `e2e-t7-`，`afterAll` 按前缀 + 记录 id 清理与恢复） |
| `tests/e2e-admin/a11y-viewport.spec.ts` | T-008 双视口可访问性度量与弹层冒烟（AC-008）：登录页与 8 个关键后台页（仪表盘/文章列表/文章编辑/媒体库/AI 供应商/图库供应商/用户管理/站点设置）在 `admin-desktop` 1440×900 与 `admin-laptop` 1280×800 下 `documentElement.scrollWidth <= innerWidth`（无页面级横向溢出，表格容器内横滚允许）；可见文本对比度按 WCAG 2.1 计算（常规 ≥4.5:1、大号 ≥3:1，`tests/helpers/contrast.ts`，跳过禁用态/占位符/aria-hidden/sr-only/渐变背景文字）；键盘 Tab 可达侧栏展开按钮（Enter 展开）→ 侧边导航链接 → Dashboard「写文章」主操作，且 `:focus-visible` 焦点轮廓可见（computed outline/box-shadow）；登录页键盘可达邮箱/密码/提交按钮；弹层冒烟：Markdown 导入弹窗与媒体选择器打开时无页面横向溢出、对话框位于视口内且位于最上层、可关闭（数据前缀 `e2e-t8-a11y-`，beforeAll 建草稿文章/素材/AI 供应商，afterAll 清理） |
| `tests/e2e-admin/identity.spec.ts` | CR-001 T-011 默认头像与仅中文单语言（AC-012、AC-013；回归 AC-001/AC-010）：顶栏账号头像为自定义 `.avatar`（30px 圆形、`--brand-500 → --brand-800` 渐变、白色粗体首字母，`aria-hidden`），无 `img.gravatar-account`、无 gravatar.com 请求；账号链接可访问名称 `Account` 且可进入 `/admin/account`，侧栏 `a.nav__log-out` 仍可用；仪表盘/文章列表/产品编辑页无可见 `.localizer` / `.app-header__localizer` / `.localizer-button` 与可见 `Locale:` 文本；临时解除隐藏后 Localizer 下拉仅 1 个语言选项（简体中文，无 English）；`/api/posts` 默认/zh/en（回落 zh）均返回中文内容，`/api/preview-token` 与 `/api/preview` 正常 |
| `tests/e2e-admin/regression.spec.ts` | T-008 全链路回归（AC-010，复核 AC-003/AC-006 一期口径）：匿名上下文真实 UI 登录 → Dashboard 快捷入口「写文章」沉浸写作填标题/slug/正文 → 保存草稿 → `#preview-button` 预览令牌可经 `/api/preview?token=` 读取草稿、`/api/preview-token` 签发、未登录 401 → MediaPicker 上传 PNG 并选中插入封面 → 保存草稿落库 → 发布（`publishedAt` 自动补齐、封面保留）→ AI 供应商编辑页 Key 留空保存保持原掩码且密钥不回显；另复核 Dashboard「缺 alt」待处理深链落地媒体列表并仅展示缺 alt 素材（对照带 alt 素材不可见）。数据前缀 `e2e-t8-`，afterAll 按记录 id + 前缀兜底清理 |

### 测试账号（仅测试库）

- 邮箱 `admin@e2e.local` / 密码 `E2eTest123456!`（可用 `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` 覆盖）。
- 仅写入 `tests/.output/pgdata`（gitignored）中的测试库，不是真实凭据，不写入仓库其他位置。

### A-1 验证结论（首个管理员 REST 路径）

方案阶段待验证假设 A-1 已在本任务实测：

- `POST /api/users/create-first-user` → **404 Route not found**（不是有效路径）。
- 实际路径为 **`POST /api/users/first-register`**，请求体 `{ "email": "...", "password": "..." }`，成功返回 200（含 `user`/`token` 与 `Set-Cookie`）。`@payloadcms/next` 的 CreateFirstUser 表单 action 同样指向 `/api/users/first-register`，可作为旁证。
- `auth.setup.ts` 采用先 `first-register`、失败（如重复运行用户已存在）再 `/api/users/login` 校验的幂等策略；无需回退 UI `/admin/create-first-user` 流程。

## 端口、隔离与复用策略

- 端口：CMS `3100`、嵌入式 PostgreSQL `5433`（避开 `pnpm dev` 的 `3000`/`4321`/`5432`）。
- 数据目录：`tests/.output/pgdata` 持久化，首次需 initdb（约 5–10s），后续重启更快。**彻底重置测试库**：先确认无残留 harness/next/postgres 进程，再删除 `tests/.output/pgdata`。
- 测试隔离（harness 注入子进程 env）：`DATABASE_URL` 指向测试库、`PAYLOAD_SECRET` 为测试专用固定值、`SITE_URL`/`CORS_ORIGINS`/`CMS_PUBLIC_URL`/`PUBLIC_CMS_URL` 为 `http://127.0.0.1:3100`；`COS_*` 置空强制本地磁盘媒体（`apps/cms/media/`，gitignored）；`AI_TEXT_PROVIDER=mock`，外部 AI/图库 Key 置空。
- 复用策略：
  - `reuseExistingServer: !process.env.CI`：本地若 3100 上已有上次运行的 harness 会复用（残留进程可能复用旧代码，改动 `apps/cms` 后建议先停掉残留 `serve-cms.mjs`）；**CI 下为 `false`**。
  - harness 启动时若 5433 已有残留 PostgreSQL 在监听（上次被强杀遗留），复用该实例而不重新启动（退出时也不停止它）。
- 启动耗时（Windows 参考）：harness 约 30–60s（PG 启动 + next dev 首次按需编译 `/api/*` 与 `/admin*`），`webServer.timeout` 设 240s；单次完整 `pnpm test:admin` 冷启动约 1.5–2 分钟。
- 清理：Playwright 结束/中断时终止 harness（`webServer.gracefulShutdown` 在 POSIX 向 harness 进程组发 `SIGTERM`，15s 超时后回退 `SIGKILL` 整组；Windows 用 `taskkill /T /F`）；harness 收到 `SIGINT`/`SIGTERM` 或 CMS 子进程异常退出时向 `next dev` 发 `SIGTERM`（3s 未退则 `SIGKILL`）并等待嵌入式 PG 停止后退出。POSIX 下 `next dev` **不脱离进程组**（与 harness/Playwright webServer 同组），确保整组信号能一起终止，避免残留 `next` 占住 webServer 管道导致 Playwright teardown 挂起（CI 首跑曾出现）。

## 登录态（storageState）与视口项目

1. `admin-setup` 先运行一次：`POST /api/users/first-register`（幂等）→ 浏览器 UI 登录 `/admin/login` → 保存 `tests/.output/admin-auth.json`。
2. `admin-desktop`（1440×900）与 `admin-laptop`（1280×800）依赖 `admin-setup`，`use.storageState` 复用登录态。
3. 需要未登录上下文的用例用 `test.use({ storageState: { cookies: [], origins: [] } })`（见 `login.spec.ts` 第一个 describe），不要直接访问 `/admin`（已登录会被重定向）。
4. API 级断言可经 `request` fixture（与浏览器 context 共享 cookie，已带登录态）或 `POST /api/users/login` 取 `payload-token`（同 `scripts/regression-immersive-save.mjs`）。

## 给后续任务的约定

- 每个用例数据统一前缀 `e2e-<stamp>`（如 `e2e-${Date.now().toString(36)}`），`afterAll` 经 API `DELETE` 清理，避免污染持久化测试库。
- 媒体上传使用 `tests/fixtures/` 下小尺寸栅格 PNG（符合 `validateRasterImage`）。
- 用例必须依赖项目 `storageState`（默认已登录）；新增 setup 逻辑放 `auth.setup.ts`，不要在其他 spec 中重新种子管理员。
- `workers: 1` 串行执行（共享同一 CMS/测试库）。
- 文章新建/编辑页会自动进入沉浸写作（`body.immersive-writing-open`，底层后台表单被 `display: none` 隐藏，仅 `.immersive-overlay` 可见）；需要断言标准 Payload 编辑表单（`.doc-header` / `.field-description` / 发布按钮等）时，使用产品新建页 `/admin/collections/products/create`（见 `tokens.spec.ts`）。
- 侧边导航在视口宽度 ≤1440px（`admin-desktop` 1440×900 与 `admin-laptop` 1280×800 都命中 Payload 的 `l: (max-width: 1440px)` 断点）时默认折叠且 `aside.nav` 带 `inert`：断言/点击导航项前需先等 `aside.nav` 出现 `nav--nav-hydrated`，未带 `nav--nav-open` 时点击 `.template-default__nav-toggler-wrapper button.nav-toggler` 展开（见 `navigation.spec.ts` 的 `openAdminHome`）。导航结构：分组容器 `#nav-group-<分组名>`（含 `.nav-group__label`），分组内链接 `.nav__link` / `.nav__link-label`；「概览」分组由 `components/DashboardNav.tsx`（`beforeNavLinks`）渲染，其余分组由 Payload `groupNavItems` 按 collections 数组顺序生成。
- CR-001 T-010 起侧边导航原型化（`custom.scss`「侧边导航原型化」段，视觉基线 `prototypes/FEAT-003/styles.css` 111–170）：`--nav-width` 覆盖为 `272px`（`--sidebar-w`）；`beforeNav` 注入 `components/SidebarBrand.tsx`（`.sidebar-brand > .brand`），`beforeNavLinks` 仍为 `components/DashboardNav.tsx`（「概览」分组 + `a#nav-dashboard`）；原生分组链接 id 为 Payload 生成的 `#nav-<slug>` / `#nav-global-<slug>`。导航项图标用 `.nav__link::before` + `mask-image` 内联 SVG（`data:image/svg+xml`），按实体 id 绑定，无外部资源；激活态以 `.nav__link:has(.nav__link-indicator)` 与 `div.nav__link` 识别（Payload 当前页渲染 `div.nav__link`），左侧色条用 `box-shadow: inset 3px 0 0 var(--brand-700)`，原 `.nav__link-indicator` 隐藏；分组标签颜色沿用 `--theme-elevation-500`（`#566863`，≥4.5:1，不直接用原型 `--gray-500` 以免低对比度，`tokens.spec.ts` 断言 `.nav-group__toggle` 颜色即此值）；导航项 `:focus-visible` 使用 `--accessibility-outline`；本期不渲染计数徽标（Q-004，断言 `.nav__count` 为 0）。`sidebar.spec.ts` 依赖上述 id 与计算样式，改动侧栏样式时同步更新。
- CR-001 T-011 起顶栏身份区约定（`identity.spec.ts` 依赖）：`payload.config.ts` 配置 `admin.avatar: { Component: '/components/UserAvatar#UserAvatar' }`（服务端组件 `components/UserAvatar.tsx`，接收 `RenderServerComponent` 传入的 `serverProps.user`，取邮箱本地部分首字母大写、缺失回退 `AC`），不再渲染 Payload 默认 Gravatar `img.gravatar-account`；`localization.locales` 仅保留 `{ label: '简体中文', code: 'zh' }`（`defaultLocale: 'zh'`、`fallback: true`，保留各集合 localized 字段与数据结构、无迁移），`payload-types.ts` 中 `Config.locale` 随之收窄为 `'zh'`；Payload 仍会渲染顶栏 Localizer，`custom.scss` 以 `display: none !important` 隐藏 `.app-header > .localizer` / `.app-header__localizer` / `.app-header__localizer-spacing` / `.localizer` / `.localizer-button` 以及编辑页 dots 菜单中的 `#copy-locale-data__button`（只隐藏不移除 DOM）；隐藏后如需验证语言列表，可在测试内注入样式临时解除隐藏并从 portal `.popup__content .popup-button-list__button` 读取选项。
- 文章/产品编辑页已由 T-006 重组 tabs（纯 admin UI 配置，无 DB 迁移、字段 name/type/校验不变）：Posts 为「内容 / 发布 / SEO」，Products 为「产品信息 / 发布 / SEO」，`publishedAt` 位于「发布」tab（描述「首次发布自动填充，可手动调整」）。DOM 约定：tab 按钮 `.tabs-field__tab-button`（激活 `.tabs-field__tab-button--active`，有错误 `.tabs-field__tab-button--has-error` + `.error-pill`）；操作区 `#action-save-draft`（Save Draft）、`#action-save`（Publish changes）；编辑页状态 `.status__value`（`Draft` / `Published`）；行内错误 `.field-error`；错误 toast `.payload-toast-item`。校验沿用 Payload 默认机制（行内错误 + toast + tab 错误计数，内容保留、修正后可保存）；服务端错误在下次成功保存/刷新前可能保留在对应字段。文章编辑页仍自动进入沉浸写作（`body.immersive-writing-open` 隐藏底层表单），如需断言底层 tabs/`publishedAt`/`#preview-button` 使用 `toBeAttached` 或 DOM click；`admin.preview` 预览链接 `#preview-button` 指向 `${SITE_URL}/blog/preview/<slug>?token=...`。沉浸写作选择器：`.immersive-overlay`、`.immersive-title-input`、`.immersive-btn.is-drawer-toggle`、`#immersive-meta-slug`、`select[aria-label="正文格式"]`、`.immersive-milkdown-root .ProseMirror`、`.immersive-topbar__actions button`（保存草稿 / 发布）、`.immersive-status-pill.is-published`、`.immersive-alert.is-success`（草稿已保存）。匿名 API 请求需显式 `playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } })`（否则会沿用项目登录态）。
- 文章/产品列表已由 T-005 注入状态筛选 tab（`components/StatusTabs.tsx`，容器 `.status-tabs-wrap` / `.status-tabs`，tab 为 `[role="tab"][data-status="all|draft|published"]`，计数 `.status-tabs__count[data-count]`，成功后展示；计数请求为 `GET /api/{slug}?limit=0&depth=0&draft=true[&where[_status][equals]=draft|published]`，失败时隐藏计数）与 `_status` 字段 `admin.components.Cell` 徽标（`components/StatusBadge.tsx`，`.status-badge.is-draft` / `.status-badge.is-published`，文案「草稿」「已发布」）。筛选经 `useListQuery().handleWhereChange` 写入 `where[_status][equals]`（「全部」清除 `_status` 但保留其他 where 与 `search`）。列表空态/分页/搜索/批量选择文案经 `payload.config.ts` 的 `i18n.translations.en.general` 局部中文覆盖（不整体切换后台 UI 语言，D-4）。
- CR-001 T-012 起列表页头部/工具栏约定（`list-header-toolbar.spec.ts` 依赖，改动列表结构/样式需同步）：Posts/Products 的 `admin.components.Description` 指向 `components/ListPageHeader.tsx`（渲染 `.list-page-head__desc` + 品牌主色中文 CTA `.list-page-head__create`「新建文章/新建产品」，使用 `useAuth().permissions` 判断新建权限，`isInDrawer` 时不渲染 CTA；不使用 `.btn--style-primary` 类，空态 `.no-results__actions` 的 `.btn--style-primary` 仍供 `tokens.spec.ts` 断言）；`StatusTabs` 注册在 `beforeListTable`（位于 `.collection-list__wrap` 内），并新增 `.status-tabs__result`（「筛选出 N 条」，来自 `useListQuery().data.totalDocs`，`aria-live="polite"`）。`.list-header` 保持可见盒子（既有 spec 作为列表页就绪哨兵），`custom.scss` 仅对 `.template-default :is(.collection-list--posts, .collection-list--products)` 覆盖：`.list-header` 内部 flatten 成 `title/desc/cta/bulk` 网格并隐藏默认 `.list-header__title-actions`（英文 pill Create New）；`.collection-list__wrap` 为 6 行 CSS Grid + `::before` 卡片（第 2～6 行，白底/`--gray-200`/12px 圆角/`--shadow-sm`）；`.list-controls { display: contents }` 后 `.status-tabs-wrap`（列 1）与 `.search-bar`（列 2）同行，`.search-bar .search-filter` 为原型搜索框（focus-within `--brand-600` + `--brand-100` 环，无过渡）、`.search-bar__actions .pill` 重绘为次级描边按钮；面板 `.list-controls__columns`/`.list-controls__where` 行 3/4，表格/`.no-results` 行 5（`tr:nth-child(odd)` 透明 + hover `--brand-50`），`.page-controls` 行 6（当前页 `--brand-700` 白字）；≤1024px 工具栏折两行、≤768px 头部 CTA 换行。`payload.config.ts` i18n 增补 `createNew: '新建'`、`createNewLabel: '新建{{label}}'`、`filters: '筛选'`、`filterWhere`/`noFiltersSet`/`addFilter`/`or`/`and` 中文；媒体/用户列表保持 Payload 默认布局（仅继承全局品牌色 pill）。
- `/admin` 首页已由 T-004 替换为自定义 Dashboard（`components/AdminDashboard.tsx`，`admin.components.views.dashboard`）：根容器 `.dash-view`，加载骨架 `.dash-skeleton`，错误态 `.dash-error` + `.dash-retry`，统计卡 `.dash-stat[data-stat="posts|products|media|providers"]`，待处理 `.dash-todo [data-todo="drafts|media-alt|ai-keys"]`，快捷入口 `.dash-quick .quick-link[data-quick]`，最近更新 `.dash-recent .recent-item`。数据来自 `GET /api/dashboard-stats`（仅登录管理员，`Cache-Control: no-store`，真实计数，禁止静态占位）。Payload 3.93 `DashboardView` 会把含 `toString` 的 `locale` 对象作为 `clientProps` 传给自定义视图，`payload.config.ts` 中以 `clientProps: { locale: undefined }` 覆盖剔除以避免 RSC 序列化错误；客户端用 `useConfig`/`useAuth` 取配置与用户。
- T-007 起 token 化约定（`visual-pages.spec.ts` 依赖）：列表页标题区「Create New」pill 按钮（`.list-create-new-doc__create-new-button`）已映射为品牌主色；`.table th` 表头使用辅助文字色 `--theme-elevation-500`；供应商列表 `.provider-list__table-wrap` 圆角 12px，状态徽标 `.provider-list__badge.is-on/.is-off/.is-default`、能力标签 `.provider-list__tag`（默认项 `.is-default`）、密钥掩码 `.provider-list__mask`（未配置 `.is-missing`）、供应商标识 `.provider-list__provider` 均取 FEAT 状态/品牌 token；站点设置渠道行 `#field-socialChannels .array-field__row` 使用 12px 圆角与 `--theme-border-color`；`.markdown-import-*` 弹窗旧调色板、编辑器选区与图片编辑按钮描边已全部收敛为 token/`color-mix`（`custom.scss` 仅剩 token 定义与阴影 rgba）。
- T-008 可访问性度量约定：对比度阈值与豁免（禁用态 `disabled`/`aria-disabled`/`.is-disabled`/`.btn--disabled`、`aria-hidden`、`inert`、`sr-only`、占位符非文本节点不采集、渐变/图片背景上的文字无法静态计算故跳过并记录）见 `a11y-viewport.spec.ts`；键盘用例在 Dashboard 从初始焦点 Tab 遍历，先命中 `button.nav-toggler` 按 Enter 展开（≤1440px 折叠），再命中 `aside.nav a` 导航项，最后命中 `.dash-hello a.btn--style-primary`（写文章），焦点可见性按 `:focus-visible` + computed outline/box-shadow 断言（全局 `--accessibility-outline: 2px solid var(--brand-600)` 由 Payload `:focus-visible` 规则应用）。媒体缺 alt 深链（`.dash-todo [data-todo="media-alt"] a`）目标为 `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`；造数据可用 `POST /api/media-tools/upload`（`multipart: { file: {...}, alt? }`），不带 `alt` 字段即为缺 alt 素材（响应 `{ media: serializeMedia }`）。
- 媒体选择器（`MediaPicker`）回归入口：文章编辑页自动进入沉浸写作（`.immersive-overlay`）→ 点 `.immersive-btn.is-drawer-toggle` 打开元数据抽屉 → `.immersive-cover-actions` 内「从媒体库选择」按钮打开 `.media-picker-overlay`；上传用 `.media-picker input[type="file"]` + `setInputFiles({ name, mimeType, buffer })`（无需落盘 fixture）；元数据编辑弹窗 `.media-picker-edit`（保存按钮 `.is-primary`，成功提示 `.media-picker-alert.is-notice`）；选中后点 `.media-picker-selected button.is-primary` 插入封面，`coverUrl`/`coverAlt` 随草稿保存落库。测试 PNG 为 16×16 内联 base64（可过 `validateRasterImage`）；上传文件名带 `e2e-t7-` 前缀，`afterAll` 按 `originalName` 前缀 + 记录 id 删除。
- 站点设置回归：`POST /api/globals/site-settings` 更新（字段 `socialChannels`，必填 `platform`/`label`）；页面点击 `.array-field__add-row` 后行容器 `#socialChannels-row-0`、字段 id `field-socialChannels__0__label/__handle`，保存按钮 `#action-save`；用例先记录原值，保存验证后恢复原值，`afterAll` 再次兜底恢复。图库供应商默认唯一性回归需临时占用 `pexels`/`unsplash` 唯一 `provider` 槽位：先快照 `/api/stock-providers`（种子 3 条无 Key），删除对应无 Key 种子 → 创建 `e2e-t7-` 临时记录（`apiKeyInput` 测试占位）验证默认自动取消与负例，`afterAll` 删除临时记录并按快照重建种子；不要对真实/带 Key 记录做该操作。
- AI 供应商列表视觉测试需先创建带 Key（`apiKeyInput` 测试占位，掩码取后 4 位）与不带 Key（`.provider-list__mask.is-missing`）的 `e2e-t7-` 记录；编辑页 `#field-apiKeyInput` 恒为空（afterRead 永不回显），保存按钮为自定义 `ProviderSaveButton`（`#action-save`，保存成功跳回列表页 `/admin/collections/ai-providers?depth=1&limit=10`）。

## CI

`.github/workflows/ci.yml` 的独立 job `admin-e2e`（与 `verify` 并行）：ubuntu-latest、pnpm 10.12.4、Node 22.23.4、`pnpm install --frozen-lockfile`、缓存/安装 Playwright Chromium（`--with-deps`）、`pnpm test:admin`，`timeout-minutes: 25`。

- 实测首跑（2026-12-29，run 52466233437）：安装/初始化/7 个用例约 1.2 分钟即跑完；首次因 teardown 挂起被 25 分钟 job 超时取消，修复见下：
  - 根因：Playwright 默认对 webServer 进程组 `SIGKILL`，`detached` 的 `next dev` 不在组内且继承/占住 webServer 的 stdout/stderr 管道，导致 `close` 不触发、Playwright 等待挂起；同时 PG 被强杀出现 `unexpected postmaster exit`。
  - 修复：`tests/playwright.admin.config.ts` 增加 `webServer.gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 }`；`serve-cms.mjs` 在 POSIX 不再 `detached`，按 `SIGTERM` → 等 `next dev` 退出（3s）→ 必要时 `SIGKILL` → 停嵌入式 PG（含 PG 自行退出时的竞态兜底）→ 退出，并设强制退出兜底定时器。
- `@site/shared` 无需预构建（exports 直指 TS 源码，Next dev 直接转译）。
- `embedded-postgres` 的 Linux 平台包（`@embedded-postgres/linux-x64`）由 optionalDependencies 提供；其 `postinstall` 符号链接脚本可能被 pnpm 构建脚本白名单跳过，harness 以 `autoRehydrateSymlinks: true` 在运行时自动重建符号链接，无需修改依赖或白名单；GitHub ubuntu runner 以非 root 用户运行，满足 PostgreSQL 不能以 root 运行的要求。

## 常见问题

- **3100/5433 被占用**：`netstat -ano | findstr :3100`（或 `:5433`）查 PID；残留的 `node tests/helpers/serve-cms.mjs` / `next dev` / `postgres` 结束掉后重跑。
- **`apps/cms/next-env.d.ts` 被 `next dev` 改写**（`./.next/types` ↔ `./.next/dev/types`）：这是 Next dev 的自动生成行为，属开发期噪声；**不要提交该改动**，本地跑完 `pnpm test:admin` 后 `git restore -- apps/cms/next-env.d.ts` 即可。
- **想复现 A-1 红测**：把 `auth.setup.ts` 的 `FIRST_REGISTER_PATH` 改回 `/api/users/create-first-user` 会看到 404 与注册失败（记录见 `docs/features/FEAT-003/05-delivery/T-001-report.md`）。
