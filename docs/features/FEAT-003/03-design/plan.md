# FEAT-003 开发方案（plan.md）· 第一期

- 日期：2026-12-29　作者：architect　状态：用户已确认（2026-12-29「通过，按方案执行」；D-1 决定本期纳入 CI，D-2 接受，D-3/D-4 按推荐值）
- 依据：`00-intake/intake-sheet.md`（Q-001～Q-006 已确认）、`02-prototype/*`（首版，用户已选定）、`prototypes/FEAT-003/`（首版原型，视觉单一事实来源）
- 口径：方案 A（整体设计 + 第一期开发）；品牌青绿轻改（沿用 Payload 布局）；5 导航分组；用户管理仅视觉不改权限；媒体库（AC-006）与 AI/图库供应商（AC-007）深度改造放第二期，第一期仅统一视觉 + 不回归。
- 技术细节（接口契约 / token 映射表 / 测试策略 / ADR / Q-a～Q-g 定夺 / 路线图基线）见同目录 `details.md`。

## 1. 方案概述

**一句话目标**：在不改 Payload 布局骨架与权限模型的前提下，用统一设计 token 给 `/admin` 整体换肤（品牌青绿），落地 5 分组导航与真实数据 Dashboard，完成文章/产品列表与编辑页基础改造，并以新增后台 E2E 保证现有能力不回归。

推荐做法（4 条）：

1. **token 换肤走 Payload 官方 CSS 变量层**：在 `custom.scss` 建立 FEAT token 层，并覆盖 Payload 的 `--color-base-*`（中性）与 `--color-success-*`（主色，Payload 主色实为 success ramp，已核实本地 3.93 源码）两条色阶，让全部原生组件（按钮/输入/焦点/徽标/暗色映射）一次性跟随品牌；现有 2000+ 行局部组件样式收敛为引用 token。
2. **导航与 Dashboard 只用官方扩展点**：`admin.group` 改 5 分组 + 集合数组排序控制分组顺序；`admin.components.views.dashboard` 自定义首页 + `beforeNavLinks` 挂「概览」入口；新增只读端点 `GET /api/dashboard-stats` 提供真实计数（AC-003）。
3. **列表/编辑做「加法」不做重写**：列表保留 Payload 默认表格/搜索/分页/批量，用 `beforeList` 注入状态筛选 tab、自定义 `_status` Cell 徽标、i18n 局部中文文案覆盖；编辑页仅重组 tabs 为 内容/发布/SEO（纯 UI 调整，无 DB 迁移），沉浸写作与草稿预览原样保留。
4. **测试基建前置**：现有 `tests/` E2E 用 stub CMS，不覆盖真实后台；第一期第一个任务即搭建独立后台 E2E harness（真实 CMS + 嵌入式 PostgreSQL + 种子管理员 + storageState 登录），后续每个任务都以 E2E 验证交付。

## 2. 技术栈与选型

| 项 | 结论 | 理由 / 替代方案 |
|---|---|---|
| Payload 3.93.0 / Next 16.3.3 / React 19.2.6 / TS 5.7.3 / PostgreSQL | **沿用现有**，不升级 | 改版只用官方 admin 扩展点，升级会扩大破坏面 |
| 样式方案 | **沿用 `custom.scss`（SCSS + CSS 变量）**，不引入 Tailwind/CSS-in-JS | Payload 主题即 CSS 变量（`@layer payload-default`），无层覆盖即可全局生效；引入新样式体系代价大且与原生组件割裂 |
| 设计 token | **新增 FEAT token 层**（`--brand-*`/`--gray-*`/`--sp-*`/`--r-*`/`--fs-*`/状态色），值取自首版原型 `styles.css :root` | 原型即规格；替代「直接散改组件色」会造成二次割裂（现状问题） |
| Dashboard 数据 | **新增 Payload 自定义端点** `endpoints/dashboard-stats.ts`（`req.payload.count/find` 聚合） | 复用现有 endpoints 模式（同 `/health`、`/preview-token`）；替代「前端多次 REST 计数」请求数多且无法统一待处理口径 |
| 列表筛选 | **`beforeList` 自定义 tab 组件 + `useListQuery().handleWhereChange`**（已核实存在） | 保留默认列表全部能力；替代「整页自定义 ListView」侵入大（供应商页已有先例但文章/产品不值得） |
| 空态/分页中文文案 | **`config.i18n.translations` 局部键覆盖**（已核实类型支持；空态键 `general:noResultsFound/noResultsDescription`） | 不整体切换后台 UI 语言，避免范围扩大（见 D-4） |
| 后台 E2E | **新增独立 Playwright 配置 + 真实 CMS harness**（复用根 devDependency `embedded-postgres`、`@playwright/test` 1.66.1） | 现有 harness 是 stub CMS 无法测后台；不新增任何 npm 依赖 |
| 登录页 | **保留内置 LoginForm，`graphics.Logo` + CSS 品牌化**（尽力实现左 Hero） | 整体覆盖 `views.login` 需重实现登录逻辑，风险高；design-notes 已允许退回品牌换肤（见 D-2） |
| 新增依赖 | **无** | 全部复用现有依赖与官方扩展点 |

## 3. 功能改动点与模块影响

### 3.1 前端（admin，`apps/cms/src/`）

| 模块/文件 | 改动 |
|---|---|
| `app/(payload)/custom.scss` | 重构为三层：① FEAT token 层；② Payload 变量覆盖层（`--color-base-*`/`--color-success-*` ramp、`--style-radius-s/m/l`、`--font-body`）；③ 组件微调层。现有 `.media-picker-*`/`.immersive-*`/`.ai-figure-*`/`.provider-list-*` 硬编码色（`#d8d8de`/`#7a7a86`/`#2563eb` 等）改引用 token |
| `collections/Posts.ts` | `admin.group` 保持「内容」；tabs 重组为 内容/发布/SEO（`publishedAt` 移入「发布」tab）；`_status` 字段级 Cell 徽标组件；`components.beforeList` 状态 tab |
| `collections/Products.ts` | 同上（tabs：产品信息/发布/SEO；列表 tab + 徽标） |
| `collections/Media.ts` | `admin.group` 内容→「素材」；仅视觉（defaultColumns/字段不动） |
| `collections/Users.ts` | 补中文 `labels`（用户管理）+ `admin.group: '系统'`；**不改 auth/access** |
| `collections/AiProviders.ts`、`StockProviders.ts` | `admin.group` 设置→「配置」；功能不动 |
| `globals/SiteSettings.ts` | `admin.group` 设置→「配置」；功能不动 |
| `payload.config.ts` | collections 数组重排（控制分组顺序：内容→素材→配置→系统）；`admin.components.views.dashboard`、`beforeNavLinks`、`graphics.Logo/Icon`；`i18n.translations` 局部中文覆盖；注册 dashboard-stats 端点 |
| `components/`（新增） | `AdminDashboard.tsx`（首页视图）、`DashboardNav.tsx`（概览入口）、`StatusTabs.tsx`（列表状态 tab）、`StatusBadge.tsx`（`_status` Cell）、`BrandLogo.tsx`（登录/导航品牌） |
| `components/`（现有） | `ProviderListView.tsx`/`ProviderSaveButton.tsx`/`MediaPicker.tsx`/`ImmersiveWriting.tsx` 等**仅样式 token 化**，逻辑不动 |
| `app/(payload)/admin/importMap.js` | 由 `pnpm generate:importmap` 重新生成（新组件注册），不手改 |

### 3.2 后端 / 接口 / 数据

- **新增** `endpoints/dashboard-stats.ts`：`GET /api/dashboard-stats`，仅登录管理员，聚合 posts/products/media/供应商计数与待处理项、最近更新（契约见 details.md §2）。
- **数据库：无迁移**。tabs 重组、分组、组件注入均为 admin UI 配置；集合数组重排不影响 schema。`payload-types.ts` 随 `generate:types` 常规再生。
- 现有端点（media-tools / ai-* / stock-* / preview* / markdown-preview）**全部不动**。

### 3.3 配置 / 构建 / 测试

| 项 | 改动 |
|---|---|
| `tests/playwright.admin.config.ts`（新增） | 后台 E2E 独立配置：testDir `tests/e2e-admin/`，baseURL `http://127.0.0.1:3100`，setup 项目做登录态，desktop 1440×900 + laptop 1280×800 两个视口项目（AC-008） |
| `tests/helpers/serve-cms.mjs`（新增） | 真实 CMS harness：嵌入式 PG（端口 5433，数据目录 `tests/.output/pgdata`）+ `next dev -p 3100`；种子管理员 + storageState |
| `tests/e2e-admin/*.spec.ts`（新增） | 登录冒烟、导航/Dashboard、列表筛选、编辑保存/预览、媒体上传选择、供应商保存、视口/对比度/键盘 |
| 根 `package.json` | 新增 script `test:admin`（指向 admin 配置）；现有 `test` 不动 |
| CI（`.github/workflows/ci.yml`） | **新增 `admin-e2e` job**（D-1 用户 2026-12-29 已决定本期纳入；用户已授权修改该文件，记录为对 fullstack-dev `.github` 限制的用户豁免）：ubuntu-latest + pnpm 10.12.4 + Node 22.23.4 + install + `pnpm exec playwright install --with-deps chromium` + `pnpm test:admin`；现有 verify job 不动。落地于 T-001，规格见 details.md §6.1 |
| 构建/类型 | `pnpm typecheck`、`pnpm build` 门槛不变；新组件须过 importMap 生成与 typecheck |

## 4. 任务拆分与开发计划

建议顺序即编号顺序（T-001 高风险基建前置；T-005/T-006 在 T-002 后可并行，但建议串行以降低合并冲突）。全部任务状态初始 `todo`，由 fullstack-dev 在 `main` 上按 TDD 交付（先写失败测试再实现），每任务提交格式 `<type>(FEAT-003): <summary> [<T-ID>]`。

### T-001 后台 E2E 测试基建与登录冒烟　规模 L　状态 todo
- **范围**：`tests/playwright.admin.config.ts`、`tests/helpers/serve-cms.mjs`、`tests/e2e-admin/login.spec.ts`、`tests/e2e-admin/README.md`、根 `package.json`（仅加 `test:admin` script）、`tests/.gitignore`（如需）、`.github/workflows/ci.yml`（仅新增 `admin-e2e` job；D-1 用户已授权，记录为对 fullstack-dev `.github` 限制的用户豁免）。不改 `apps/` 生产代码。
- **覆盖 AC**：AC-010（基建部分）。
- **依赖**：无。
- **实现要点**：复用 `scripts/dev.mjs` 的 embedded-postgres 模式（独立端口 5433 / 数据目录 `tests/.output/pgdata`，避免与 `pnpm dev` 的 5432 冲突）；CMS 用 `next dev -p 3100`（dev 模式 `push:true` 自动建 schema）；webServer 等待 `GET /api/health`；种子管理员优先 `POST /api/users/create-first-user`（**该 REST 路径待本任务验证**，回退方案：UI `/admin/create-first-user` 流程）；setup 项目 UI 登录后保存 storageState 供后续用例复用；测试账号仅测试用途（如 `admin@e2e.local`），不写入真实凭据。**CI 集成（D-1 已定）**：ci.yml 新增独立 `admin-e2e` job（与 verify 并行、不改 verify）：checkout@v4 → pnpm/action-setup@v4（10.12.4）→ actions/setup-node@v4（22.23.4，cache: pnpm）→ `pnpm install --frozen-lockfile` → `pnpm exec playwright install --with-deps chromium` → `pnpm test:admin`；`timeout-minutes: 25`；建议 actions/cache 缓存 `~/.cache/ms-playwright`（key 含 Playwright 版本）；`@site/shared` 直接导出 TS 源码无需预构建；不新增任何 npm 依赖。
- **测试与 DoD**：`pnpm test:admin` 登录冒烟通过（登录成功进入 `/admin`、未登录访问 `/admin` 重定向登录页）；`pnpm typecheck`、`pnpm build` 通过；harness 可重复启动/清理；报告记录启动耗时与复用策略。**push 后 CI `admin-e2e` job 须真实运行并将结果回填 report（`gh run list --branch main --limit 3` / `gh run view`）；失败时按 CI 日志修复后重推，不得绕过**。注意 CI 耗时较长（Playwright 浏览器安装 + 嵌入式 PG 初始化 + next dev 按需编译）：job `timeout-minutes: 25`、浏览器缓存与 pnpm 缓存必配，webServer timeout 240s、CI 下 `reuseExistingServer:false`；不新增 npm 依赖。
- **验证方式**：本地真实运行 `pnpm test:admin`（Playwright chromium）+ push 后 CI `admin-e2e` job 结果回填报告。

### T-002 设计 token 与主题覆盖层　规模 M　状态 todo
- **范围**：`apps/cms/src/app/(payload)/custom.scss`（重构三层 + 现有组件样式 token 化）；不改组件 TSX 逻辑。
- **覆盖 AC**：AC-001、AC-008（对比度基础）。
- **依赖**：T-001。
- **实现要点**：FEAT token 值照抄首版原型 `styles.css :root`；按 details.md §4 映射表覆盖 `--color-base-0..1000` 与 `--color-success-50..950`（主色锚点 `--color-success-500 = #0f766e`，白字对比 ≈5.5:1）、`--style-radius-s/m/l = 4/8/12px`、`--font-body` 补 CJK 字体；辅助文字锚点 `--color-base-500 = #566863`（≥4.5:1）；保留 Payload error/warning ramp；grep 审计残留硬编码色并收敛；暗色模式不设计但 ramp 覆盖须保持其可用。
- **测试与 DoD**：新增 E2E 视觉冒烟（登录页/列表/编辑/首页关键元素计算样式断言：主按钮背景 = 品牌色、正文色 = token 值）；对比度断言（复用 `tests/helpers/contrast.ts`）≥4.5:1；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E 计算样式/对比度断言 + 人工浏览器抽查四页一致性。

### T-003 导航分组与品牌　规模 S　状态 todo
- **范围**：6 集合 + SiteSettings 的 `admin.group`/`labels`；`payload.config.ts` collections 数组重排与 `graphics`；`components/BrandLogo.tsx`、`components/DashboardNav.tsx`；importMap 再生。
- **覆盖 AC**：AC-002。
- **依赖**：T-002。
- **实现要点**：分组 内容（Posts/Products）/素材（Media）/配置（AiProviders/StockProviders/SiteSettings）/系统（Users）；**分组顺序 = 集合数组首次出现顺序**（已核实 `groupNavItems.js`），数组重排为 Posts, Products, Media, AiProviders, StockProviders, Users；`beforeNavLinks` 渲染「概览 → 仪表盘」链接指向 `/admin`（此时为默认首页，T-004 替换内容）；Users 补中文 label「用户管理」；Logo/Icon 用品牌青绿标识。
- **测试与 DoD**：E2E 断言侧边栏 5 分组文案与顺序、全部实体中文名、从首页到任一功能 ≤2 击（导航直达 1 击）；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E 导航遍历 + 人工点击核查。

### T-004 Dashboard 统计端点与首页视图　规模 M　状态 todo
- **范围**：`endpoints/dashboard-stats.ts`（新增）、`payload.config.ts`（注册端点 + `views.dashboard`）、`components/AdminDashboard.tsx`、importMap 再生。
- **覆盖 AC**：AC-003、AC-002（快捷入口 ≤2 击）。
- **依赖**：T-003。
- **实现要点**：端点契约见 details.md §2（`req.user` 鉴权 401；`payload.count/find` 真实计数：文章/产品 total+published+draft、媒体 total+缺 alt、AI/图库供应商 total+enabled+未配 Key、最近更新文章 ≤5；`Cache-Control: no-store`）；视图按首版原型 `#/dashboard`：问候行 + 写文章 CTA、4 统计卡（整卡可点跳列表）、待处理事项（草稿→文章列表带 `where[_status][equals]=draft` 深链；缺 alt→媒体列表深链；未配 Key→供应商页）、快捷入口、加载骨架与错误重试；**禁止静态示例数字**。
- **测试与 DoD**：E2E：登录后首页统计数与 REST 实际计数一致（先经 API 建/删测试文章验证数字变化）；待处理深链落到已筛选列表；未登录请求端点 401；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E 数据一致性断言 + 人工核对。

### T-005 文章/产品列表状态筛选与徽标　规模 M　状态 todo
- **范围**：`components/StatusTabs.tsx`、`components/StatusBadge.tsx`（新增）；`Posts.ts`/`Products.ts` 的 `beforeList` 与 `_status` Cell 注册；`payload.config.ts` i18n 局部文案；importMap 再生。
- **覆盖 AC**：AC-004。
- **依赖**：T-002。
- **实现要点**：tab 全部/草稿/已发布，点击经 `useListQuery().handleWhereChange({_status:{equals:...}})` 过滤（全部=清除 where），tab 计数用 REST `limit=0` 的 `totalDocs`；`_status` Cell 用统一徽标（已发布=success、草稿=neutral，token 取色）；搜索/分页/批量沿用 Payload 默认；空态与分页文案经 `i18n.translations.en` 局部键覆盖为中文（`general:noResultsFound`、`general:noResultsDescription` 已核实，其余键实现时核对）；defaultColumns 不变。
- **测试与 DoD**：E2E：草稿/已发布 tab 过滤结果正确、搜索命中/无结果空态中文文案、分页翻页、徽标文案与色值断言；Posts 与 Products 各一套；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E（种子数据含草稿+已发布各 ≥2 条）。

### T-006 文章编辑页分区与操作区　规模 M　状态 todo
- **范围**：`Posts.ts` tabs 重组（内容/发布/SEO，`publishedAt` 移入发布 tab）；`Products.ts` tabs 同构（产品信息/发布/SEO）；编辑页操作区/错误提示相关样式微调（custom.scss）。**不改字段校验逻辑、hooks、沉浸写作与预览组件**。
- **覆盖 AC**：AC-005。
- **依赖**：T-002。
- **实现要点**：tabs 为纯 UI 配置（无 DB 迁移）；统一操作区沿用 Payload DocumentControls（保存草稿/发布/预览按钮齐全）仅 token 化样式；校验错误集中提示沿用 Payload 默认表单错误机制（行内错误 + 提交失败提示，表单状态保留）——E2E 验证「缺必填提交→错误可见且已填内容不丢」；沉浸写作入口（`beforeDocumentControls`）与草稿预览（`admin.preview`）保持可用；发布时 `publishedAt` 自动补齐逻辑（beforeChange）不动。
- **测试与 DoD**：E2E：新建文章填标题/slug/正文→保存草稿成功→发布成功（状态徽标变化）；缺必填提交→错误提示且输入保留；沉浸写作打开/保存回归；草稿预览链接可签发（沿用 `scripts/regression-immersive-save.mjs` 的 API 回归亦通过）；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E + 既有 API 回归脚本。

### T-007 用户/媒体/供应商/站点设置视觉统一　规模 M　状态 todo
- **范围**：`custom.scss` 中 `.provider-list-*`、`.media-picker-*`、用户/设置页相关样式 token 化收尾；`ProviderListView.tsx`/`ProviderSaveButton.tsx` 等仅 className/样式级调整（如需）；**不改任何业务逻辑、access、hooks**。
- **覆盖 AC**：AC-001（这些页面）、AC-006/AC-007 的**第一期口径**（统一视觉呈现 + 现有能力不回归；完整工作台/配置总览属第二期）。
- **依赖**：T-002、T-003。
- **实现要点**：用户管理页仅视觉（无角色字段，Q-005）；媒体库列表/上传/图库/AI 生图/元数据编辑能力原样；供应商卡片表格的启用/默认徽标、密钥掩码（`••••••••last4`）、能力标签换用统一状态 token；保存/校验反馈沿用 ProviderSaveButton 现有行为；站点设置渠道卡片样式跟随 token。
- **测试与 DoD**：E2E：用户页视觉断言 + 新建用户（沿用 Payload 默认校验）；媒体上传→媒体选择器选中回归；AI 供应商保存（Key 留空保持原值、默认唯一性）回归；站点设置保存回归；`pnpm typecheck`、`pnpm build`、`pnpm test:admin` 通过。
- **验证方式**：E2E 回归 + 人工视觉抽查。

### T-008 回归套件与 AC-008 度量　规模 M　状态 todo
- **范围**：`tests/e2e-admin/`（补齐全量回归与度量用例：regression.spec.ts、a11y-viewport.spec.ts）；不改生产代码（发现缺陷回对应任务修复）。
- **覆盖 AC**：AC-008、AC-010（并复核 AC-006/AC-007 不回归）。
- **依赖**：T-004、T-005、T-006、T-007。
- **实现要点**：关键页面（登录/首页/文章列表/文章编辑/媒体/供应商/用户/设置）在 1280×800 与 1440×900 下 `scrollWidth <= innerWidth` 无横向溢出、无遮挡；正文/辅助文本对比度 ≥4.5:1（contrast.ts 计算）；键盘 Tab 可达侧边导航与主要操作（焦点可见）；回归链路：登录→建文/保存/草稿预览→媒体上传与选择→供应商配置保存；`pnpm test`（前台既有套件）不回归。
- **测试与 DoD**：`pnpm test:admin` 全绿 + `pnpm test` 全绿 + `pnpm typecheck` + `pnpm build` 真实运行并写入报告；push 后 CI `verify` 与 `admin-e2e` job 结果均回填报告（D-1 已定：后台 E2E 本期纳入 CI）。
- **验证方式**：Playwright 双视口项目 + 对比度/键盘断言。

### T-009 分期路线图落档　规模 S　状态 todo
- **范围**：`docs/features/FEAT-003/05-delivery/roadmap.md`（fullstack-dev 可写路径）；内容基线 = `details.md §8`（architect 已产出），落档时可按实现期事实微调措辞，不得改分期边界。
- **覆盖 AC**：AC-009。
- **依赖**：T-008。
- **实现要点**：三期范围/优先级/依赖/AC 覆盖总览（第二期：媒体库工作台化 AC-006 完整目标、供应商配置总览 AC-007 完整目标、批量增强、版本历史 UI、离开拦截 Q-d、素材引用检查 Q-f；第三期：效率与扩展）；标注「仅第一期纳入本期开发」。
- **测试与 DoD**：文档存在、与 details.md §8 一致、AC 覆盖表完整；报告中引用。
- **验证方式**：lead/用户审阅。

### AC → 任务覆盖矩阵

| AC | 覆盖任务 | 说明 |
|---|---|---|
| AC-001 设计 token 统一 | T-002、T-003、T-007 | token 层 + 品牌 + 各页面收敛 |
| AC-002 导航分组 ≤2 击 | T-003、T-004 | 分组/中文名 + Dashboard 快捷入口 |
| AC-003 Dashboard 真实数据 | T-004 | 端点 + 视图 |
| AC-004 列表筛选/徽标/文案 | T-005 | Posts + Products |
| AC-005 编辑分区/操作区/校验 | T-006 | 含沉浸写作/预览不回归 |
| AC-006 媒体库（一期口径） | T-007、T-008 | 统一视觉 + 不回归；完整目标第二期 |
| AC-007 供应商（一期口径） | T-007、T-008 | 统一视觉 + 不回归；完整目标第二期 |
| AC-008 视口/对比度/键盘 | T-002、T-008 | token 对比度基础 + 双视口度量 |
| AC-009 分期路线图 | T-009 | 基线已在 details.md §8 |
| AC-010 回归与工程门槛 | T-001、T-008（全部任务 typecheck/build） | 基建（含 CI admin-e2e job，D-1 已定）+ 全量回归 |

依赖关系（无环）：T-001 → T-002 → {T-003 → T-004, T-005, T-006}；T-002+T-003 → T-007；{T-004,T-005,T-006,T-007} → T-008 → T-009。

## 5. 主要风险与应对

| # | 风险/假设 | 应对 |
|---|---|---|
| R-1 | 后台 E2E 是全新基建（真实 CMS + 嵌入式 PG），Windows 下 dev 编译慢、端口冲突、首用户端点路径未最终核实 | **T-001 前置**独立验证；端口隔离 3100/5433；create-first-user 给 UI 回退路径；超时放宽并记录耗时；必要时回退 build+start 模式 |
| R-2 | custom.scss 2000+ 行，token 收敛遗漏硬编码色造成「换肤不彻底」 | T-002 全局层先行 + grep 审计硬编码色清单 + T-007 逐组件收尾 + E2E 计算样式断言 |
| R-3 | 登录页左渐变 Hero 受内置 DOM 结构限制，CSS 尽力而为可能达不到原型效果 | 保留内置 LoginForm 不重写；退回「品牌色换肤」为 design-notes 已允许的下限（D-2 请用户知悉） |
| R-4 | Dashboard 计数在生产数据量下的性能未实测（STATUS 已标注） | 计数均为轻量 count 查询、no-store 不缓存；本地 E2E 验证正确性；若生产慢再议短 TTL（第二期） |
| R-5 | Payload 升级兼容性 | 只用官方扩展点（views/components/group/i18n.translations/CSS 变量），不 fork 内部组件；锁定 3.93.0 事实基线 |
| R-6 | CI `admin-e2e` job 耗时较长（浏览器安装 + 嵌入式 PG + next dev 编译），ubuntu 上可能不稳（嵌入式 PG linux 二进制可用性首跑验证） | D-1 已定本期纳入：独立 job 不阻塞 verify；`timeout-minutes: 25` + Playwright 浏览器缓存 + pnpm 缓存；webServer 240s、CI 不复用旧进程；首跑验证嵌入式 PG linux 平台包可用（如受 pnpm 构建脚本白名单影响，在现有 `onlyBuiltDependencies` 机制内处理并记录）；失败按 CI 日志修复，不绕过 |
| R-7 | 首版原型未经 unslop 返工（用户豁免），视觉基线以首版为准 | 严格照抄 `prototypes/FEAT-003/styles.css` token，不引入新视觉风格 |
| 假设 | 单管理员、无角色模型（Q-005）；生产数据量小；暗色模式不在本期设计但不得破坏 | 已在口径内；ramp 覆盖方式天然保留暗色映射 |

**决策结果（用户 2026-12-29 已确认方案「通过，按方案执行」；详见 details.md §9）**：
- **D-1（已定）**：后台 E2E **本期纳入 CI**；用户已授权修改 `.github/workflows/ci.yml`，记录为对 fullstack-dev `.github` 限制的用户豁免；落地于 T-001（新增 admin-e2e job，规格见 details.md §6.1）。
- **D-2（已确认）**：接受登录页「CSS 尽力而为 + 保底品牌换肤」。
- **D-3（按推荐值确认）**：未保存离开拦截（Q-d）放第二期。
- **D-4（按推荐值确认）**：英文 UI + 中文实体名 + 空态/分页等关键文案中文覆盖。
