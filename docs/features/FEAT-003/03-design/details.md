# FEAT-003 技术细节（details.md）· 留档

- 日期：2026-12-29　作者：architect
- 本文件为技术留档，不要求用户逐项确认；用户确认对象为 `plan.md`。
- 事实基线：本仓库安装的 Payload 3.93.0 / @payloadcms/next 3.93.0 / @payloadcms/ui 3.93.0 本地源码（`apps/cms/node_modules/`，访问日期 2026-12-29）；首版原型 `prototypes/FEAT-003/`（用户已选定）；已确认分析单与范围口径。
- 本文件不改动任何 AC；AC-006/AC-007 按已确认分期口径在第一期仅覆盖「统一视觉 + 不回归」。

## 1. 输入与核实来源

| 事实 | 来源（本地源码，2026-12-29 访问） |
|---|---|
| `admin.components.views.dashboard.Component` 替换 `/admin` 默认首页（Fallback DefaultDashboard） | `@payloadcms/next/dist/views/Dashboard/index.js` |
| `views.login` 可整体覆盖登录页；内置登录结构 = `login__brand`(Logo) + beforeLogin + LoginForm + afterLogin | `@payloadcms/next/dist/views/Root/getRouteData.js`、`views/Login/index.js` |
| `beforeDashboard/afterDashboard/beforeLogin/afterLogin/graphics.Logo/Icon/Nav/beforeNavLinks/afterNavLinks/settingsMenu` 扩展点 | `payload/dist/config/types.d.ts` L689–772 |
| 集合级 `beforeList/afterList/beforeListTable/afterListTable`、`views.list.Component/actions`、`edit.SaveDraftButton/PublishButton/PreviewButton/Status/beforeDocumentControls` | `payload/dist/collections/config/types.d.ts` L261–348 |
| `useListQuery` 提供 `handleWhereChange/handleSearchChange/handlePageChange` | `@payloadcms/ui/dist/providers/ListQuery/types.d.ts` |
| 导航分组顺序 = 实体在 config 中首次出现顺序（collections 在前、globals 在后，同组并入） | `@payloadcms/ui/dist/utilities/groupNavItems.js`、`getNavGroups.js` |
| 主题变量：`--color-base-0..1000`（步长 50）、`--color-success-50..950`（**主色蓝** rgb(21,135,186)@500）、`--color-error-*`、`--color-warning-*`；`--theme-elevation/success/error/warning-*` 映射 `--color-*`；暗色 `html[data-theme='dark']` 重映射；全部位于 `@layer payload-default` | `@payloadcms/ui/dist/scss/colors.scss`、`app.scss` |
| `--style-radius-s/m/l = 3/4/8px`、`--font-body`、`--nav-width:275px`、`--base = 20/13 rem`、`--theme-bg/text/input-bg` | `@payloadcms/ui/dist/scss/vars.scss`、`app.scss` |
| 列表空态文案键 `general:noResultsFound`、`general:noResultsDescription`；`config.i18n.translations` 支持按语言局部键覆盖 | `@payloadcms/ui/dist/views/List/index.js` L217–219、`payload/dist/index.bundled.d.ts` L680–686（I18nOptions） |
| Payload 默认 access = 仅登录用户（`defaultAccess = ({req:{user}})=>Boolean(user)`）→ Users 未显式配置 access 亦非公开 | `payload/dist/auth/defaultAccess.js` |
| 现有 E2E 为 stub CMS（不启动真实 Payload）；CI 仅 typecheck/build/compose 校验 | `tests/playwright.config.ts`、`tests/helpers/serve.mjs`、`.github/workflows/ci.yml` |
| 嵌入式 PG 启动模式、真实 CMS API 登录模式（payload-token cookie） | `scripts/dev.mjs`、`scripts/regression-immersive-save.mjs` |

未使用外部网络文档；以上均为本地安装源码核实。两项**待验证假设**（不阻塞设计，已在任务内给验证步骤与回退）：
- A-1：`POST /api/users/create-first-user` REST 路径在 3.93 的确切可用性（`registerFirstUser` operation 存在，REST 注册位置未最终定位）→ T-001 首先验证；回退 = UI `/admin/create-first-user` 流程（该 admin 路由已核实存在）。
- A-2：分页等其余 UI 文案的 i18n 键名（空态两键已核实）→ T-005 实现时在 `@payloadcms/ui` 语言包中核对后覆盖。

## 2. 接口契约

### 2.1 新增：GET /api/dashboard-stats（唯一新增对外接口）

- **归属**：`apps/cms/src/endpoints/dashboard-stats.ts`，经 `payload.config.ts` `endpoints` 注册（与 `/health`、`/preview-token` 同模式）。
- **鉴权**：仅登录管理员（`req.user` 存在，Payload 会话 cookie `payload-token`，same-origin）。未登录 → `401 {"error":"Unauthorized"}`。不做角色区分（现状无角色模型，Q-005）。
- **输入**：无查询参数、无请求体。
- **输出 200**（`application/json`）：

```jsonc
{
  "posts":        { "total": 12, "published": 9, "draft": 3 },
  "products":     { "total": 4,  "published": 3, "draft": 1 },
  "media":        { "total": 87, "missingAlt": 5 },
  "aiProviders":  { "total": 3,  "enabled": 2, "missingKey": 1 },
  "stockProviders": { "total": 2, "enabled": 2, "missingKey": 0 },
  "recentPosts": [
    { "id": 123, "title": "…", "slug": "…", "_status": "draft", "updatedAt": "2026-12-29T02:50:24.036Z" }
    // 最多 5 条，按 updatedAt 降序（含草稿，draft:true）
  ]
}
```

- **实现口径**：
  - 计数用 `req.payload.count({ collection, where, draft: true, req })`（传 `req` 以走 access；登录用户对上述集合均可读）。posts/products：`total` 无 where；`published` = `{_status:{equals:'published'}}`；`draft` = `{_status:{equals:'draft'}}`。**必须 `draft:true`**，否则 drafts 集合默认只统计已发布版本。
  - `media.missingAlt`：`{ or: [{ alt: { equals: '' } }, { alt: { exists: false } }] }`。
  - `*.missingKey`：`{ or: [{ apiKeyLast4: { equals: '' } }, { apiKeyLast4: { exists: false } }] }`（apiKeyLast4 为空即未配 Key；不触碰密文字段）。
  - `recentPosts`：`req.payload.find({ collection:'posts', draft:true, depth:0, limit:5, sort:'-updatedAt', req })`，handler 内映射为上述精简字段。
  - 待处理项（草稿数/缺 alt 数/未配 Key 数）由前端从本响应派生，不另设接口。
- **错误**：401 未登录；500 `{"error":"Internal server error"}`（不泄露内部细节）；无 4xx 参数错误（无输入）。
- **缓存/幂等**：只读 GET，天然幂等；响应头 `Cache-Control: no-store`（与现有端点一致）。数据量小（生产媒体约百级），不做缓存层；性能优化留第二期。
- **版本约定**：内部 admin API，无版本前缀；字段只增不删（新增字段不破坏前端）。

### 2.2 其余对外接口

**N/A（无新增/变更）**。现有 REST（collections CRUD）、`media-tools`、`ai-*`、`stock-providers`、`import-markdown`、`markdown-preview`、`preview-token`、`preview`、`health` 全部保持原契约。登录/登出沿用 Payload 内置。

### 2.3 内部模块契约（新增组件）

| 组件（`apps/cms/src/components/`） | 类型 | 契约要点 |
|---|---|---|
| `AdminDashboard.tsx` | 客户端组件，经 `admin.components.views.dashboard.Component` 注入（importMap 路径 `/components/AdminDashboard#AdminDashboard`） | mount 后 `fetch('/api/dashboard-stats', {credentials:'same-origin'})`；状态机 loading（骨架）/error（重试按钮）/ready；统计卡为 `<Link>` 整卡可点；待处理深链：文章草稿 → `/admin/collections/posts?where[_status][equals]=draft`，缺 alt → `/admin/collections/media?where[or][0][alt][equals]=`（实现时以 Payload URL where 序列化格式实测为准，回退：跳列表页不带筛选）；快捷入口：写文章 `/admin/collections/posts/create`、上传素材 `/admin/collections/media/create`、站点设置、AI 供应商 |
| `DashboardNav.tsx` | 客户端组件，经 `admin.components.beforeNavLinks` 注入 | 渲染「概览」分组标题 + 「仪表盘」链接（href = `config.routes.admin`，`useConfig` 获取）；当前路径为 admin 根时 `aria-current="page"`；样式走 token |
| `StatusTabs.tsx` | 客户端组件，经 Posts/Products `admin.components.beforeList` 注入 | `useListQuery()` 读当前 where/query；tab 全部/草稿/已发布；点击 `handleWhereChange`（全部 = `{}`）；计数经 REST `GET /api/{slug}?limit=0&where[_status][equals]=…&draft=true` 的 `totalDocs`（2 次请求，失败时隐藏计数不阻塞筛选）；`role="tablist"`、`aria-selected` |
| `StatusBadge.tsx` | 客户端 Cell 组件，经 `_status` 字段 `admin.components.Cell` 注入（Posts/Products 共用） | published → 「已发布」success 徽标；draft → 「草稿」neutral 徽标；样式类 `status-badge is-*`，色值取 FEAT 状态 token |
| `BrandLogo.tsx` | 服务端/客户端均可，经 `admin.components.graphics.Logo`（登录页）与 `Icon`（导航）注入 | 品牌青绿标识（CSS 渐变方块 + AICOGLAB 文字，照首版原型 `.brand__mark`）；无外部图片依赖 |

注册后必须运行 `pnpm generate:importmap`（根脚本）再生 `importMap.js`；新组件文件需含具名导出与 `'use client'`（客户端组件）。

## 3. 数据模型与迁移

**结论：无数据库迁移、无 schema 变更、无数据回填。**

- tabs 重组（内容/发布/SEO）：Payload tabs 是纯 admin UI 组织，字段名/类型/列不变；`publishedAt` 从「内容」tab 移到「发布」tab 不产生列变更。
- `admin.group`/`labels`/`defaultColumns`/组件注入/i18n 覆盖：均为 admin 配置，不入 schema。
- collections 数组重排：仅影响导航分组顺序（§1 已核实），不影响表结构与关系。
- dashboard-stats：只读聚合，无新实体。
- 常规再生文件（非迁移）：`payload-types.ts`（`pnpm generate:types`，字段未变故 diff 应为空或仅注释）、`importMap.js`（新组件）。
- 开发/测试库 schema 由 `push:true`（dev）自动同步；生产迁移目录 `apps/cms/src/migrations/` **不新增文件**。
- 回滚：所有改动为代码/配置级，`git revert` 即完整回滚，无数据副作用。
- 数据保留/隐私：dashboard-stats 不返回密钥密文/明文（仅计数）；`apiKeyEncrypted` 字段 `access.read: () => false` 现状保持；测试种子账号仅存在于测试库（`tests/.output/pgdata`，gitignored）。

## 4. 设计 token 与 Payload 变量映射（AC-001 落地规格）

FEAT token 值 = 首版原型 `prototypes/FEAT-003/styles.css :root`（品牌/中性/状态/字号/间距/圆角/阴影/布局），原样搬入 custom.scss 第①层。第②层覆盖 Payload 变量（**custom.scss 为无层样式，优先级高于 `@layer payload-default`，已核实**）：

### 4.1 主色 ramp：`--color-success-*` ← 品牌青绿

> Payload 的「success」ramp 实为全局主色（按钮/链接/焦点环），默认蓝。覆盖后所有原生组件跟随品牌；暗色映射（`--theme-success-*`）自动继承。

| Payload 变量 | 值 | 锚点说明 |
|---|---|---|
| `--color-success-50` | `#f0fdfa` | brand-50 |
| `--color-success-100` | `#ccfbf1` | brand-100 |
| `--color-success-200` | `#99f6e4` | brand-200 |
| `--color-success-300` | `#5eead4` | brand-300 |
| `--color-success-400` | `#14b8a6` | brand-500 |
| `--color-success-500` | `#0f766e` | **主色 brand-700**；白字/白底对比 ≈5.5:1（≥4.5 达标） |
| `--color-success-600` | `#115e59` | brand-800 |
| `--color-success-700` | `#134e4a` | brand-900 |
| `--color-success-800` | `#0f3d3a` | 加深 |
| `--color-success-900` | `#0a2926` | 加深 |
| `--color-success-950` | `#061a18` | 最深 |
| 150/250/350/450/550/650/750/850 | 相邻锚点线性插值 | T-002 实现时定值并跑对比度断言 |

### 4.2 中性 ramp：`--color-base-*` ← 微绿底灰

| Payload 变量 | 值 | 用途锚点 |
|---|---|---|
| `--color-base-0` | `#ffffff` | surface |
| `--color-base-50` | `#f6f9f7` | 页面底（gray-50） |
| `--color-base-100` | `#ebf1ee` | 悬浮底（gray-100） |
| `--color-base-150` | `#dce5e1` | 描边（gray-200，`--theme-border-color`） |
| `--color-base-200` | `#d0dad5` | 输入描边 hover |
| `--color-base-250` | `#c8d3cf` | gray-300 |
| `--color-base-300` | `#b3c1bc` | 插值 |
| `--color-base-350` | `#a3b2ad` | 插值 |
| `--color-base-400` | `#93a29d` | 禁用/占位（gray-400，豁免对比度） |
| `--color-base-450` | `#74857f` | 插值 |
| `--color-base-500` | `#566863` | **辅助文字（gray-600），白底 ≈5.9:1 ≥4.5** |
| `--color-base-550` | `#4b5c57` | 插值 |
| `--color-base-600` | `#3f4f4b` | gray-700 |
| `--color-base-650` | `#33423e` | 插值 |
| `--color-base-700` | `#2c3a36` | 插值 |
| `--color-base-750` | `#263431` | gray-800 |
| `--color-base-800` | `#1a2623` | **正文 `--theme-text`（gray-900），≈14:1** |
| `--color-base-850` | `#14201d` | 插值 |
| `--color-base-900` | `#101917` | 插值 |
| `--color-base-950` | `#0b1210` | 插值 |
| `--color-base-1000` | `#000000` | 保持纯黑 |

### 4.3 其他覆盖

- `--style-radius-s: 4px; --style-radius-m: 8px; --style-radius-l: 12px`（原型 r-sm/md/lg；卡片 12px）。
- `--font-body`：在 Payload 默认栈后补 `'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC'`（与原型一致）。
- error/warning ramp：**保留 Payload 默认**（语义已为红/琥珀，与原型状态色一致方向），自定义徽标/Alert 用 FEAT 状态 token（success `#15803d` 系、warning `#b45309` 系、danger `#b91c1c` 系、info `#0369a1` 系、neutral）。
- 状态色语义固定：已发布/成功=绿、草稿/停用=灰、警告/待补全=琥珀、错误/未配置=红、信息=蓝（与原型一致）。
- 布局变量（`--nav-width` 等）不动（沿用 Payload 布局口径）；原型 `--sidebar-w:272px` 与 Payload 275px 差异忽略，以 Payload 为准。
- 暗色模式：不设计、不验收；ramp 覆盖经 `--theme-*` 映射自动保持暗色可用，T-002 冒烟确认暗色下无「白底白字」类破损即可。

### 4.4 custom.scss 分层收敛（Q-b 定夺）

```
① :root { FEAT tokens（--brand-*/--gray-*/--fs-*/--sp-*/--r-*/--shadow-*/状态色） }
② :root { Payload 覆盖（§4.1–4.3） }
③ 组件层：现有 .media-picker-*/.immersive-*/.ai-figure-*/.provider-list-* 等
   —— 硬编码色（#d8d8de/#7a7a86/#2563eb/#c8c8d0/rgba(15,23,22,.55) 等）替换为
      var(--theme-*)（原生语义处）或 var(--brand-*/--gray-*)（品牌语义处）；
      布局/尺寸规则不动；保留既有响应式与沉浸写作 display:none 守卫规则。
```

收敛顺序：T-002 做①② + ③的高频公共部分（按钮/徽标/输入/弹层底色）；T-007 做③的逐组件收尾。审计手段：`grep -nE "#[0-9a-f]{3,6}|rgba?\(" custom.scss` 输出清单逐项核销（渐变/阴影允许保留非色值硬编码）。

## 5. 关键实现细节与 ADR

### ADR-001 token 换肤覆盖 `--color-*` ramp（而非逐组件改色）
- 背景：AC-001 要求全局一致；Payload 原生组件全部消费 `--theme-*` ← `--color-*`。
- 备选：a) 逐组件 CSS 覆盖（遗漏多、暗色破损）；b) fork Payload 主题包（升级成本大）；c) 覆盖 `--color-*` ramp。
- 决定：c。无层 custom.scss 覆盖两条 ramp + 圆角/字体，原生组件（含暗色映射）一次性跟随。
- 后果：换肤彻底、改动集中；风险是 ramp 插值不当导致对比度不达标 → T-002 对比度断言兜底。

### ADR-002 custom.scss 三层收敛
见 §4.4。决定保持单一入口文件（不拆多文件 import，避免 Next SCSS 编译顺序问题）；后果：文件仍大但结构清晰、可审计。

### ADR-003 Dashboard = `views.dashboard` 自定义视图 + 独立统计端点
- 备选：a) `beforeDashboard` 在默认集合卡片上方加统计条（保留默认首页，但无法满足原型「首页即仪表盘」与导航「概览」语义）；b) `admin.dashboard` widgets（**experimental**，3.93 标注 subject to change，弃用）；c) `views.dashboard` 整体替换。
- 决定：c（官方稳定扩展点，已核实 RenderServerComponent + Fallback 机制）。导航入口用 `beforeNavLinks`（概览组置顶）。
- 后果：默认集合卡片首页被替换——其「集合概览」价值由 Dashboard 统计卡 + 侧边导航承接，AC-002 ≤2 击不受影响。

### ADR-004 导航分组 = `admin.group` + collections 数组排序
- 已核实分组顺序 = 首次出现顺序，无显式排序配置。数组重排为 Posts, Products, Media, AiProviders, StockProviders, Users；SiteSettings（global）并入「配置」。
- 备选：自定义 `Nav` 整体替换（重实现权限过滤/折叠/路由，风险大）→ 弃用。
- 后果：零运行时成本；「概览」不是实体分组，由 `beforeNavLinks` 组件渲染分组标题 + 链接。

### ADR-005 列表 = 默认列表 + `beforeList` 状态 tab + `_status` Cell
- 已核实 `handleWhereChange` 存在；where 经 URL 序列化可深链（Dashboard 待处理直达）。
- 备选：整页自定义 ListView（供应商页模式）→ 文章/产品字段多、默认列/排序/批量能力重实现成本高，弃用。
- 空态/分页中文：`config.i18n.translations.en` 局部键覆盖（已核实 I18nOptions 支持与空态键名），不整体切 zh（D-4）。
- 批量操作：沿用 Payload 默认 bulk edit/delete（含其确认交互）；原型自定义批量条属演示，不在第一期新增（Q-g）。

### ADR-006 编辑页 tabs 重组（内容/发布/SEO）
- `publishedAt` 移入「发布」tab，附描述「首次发布自动填充」；SEO tab 不动；Products 同构（产品信息/发布/SEO）。
- 校验错误集中提示：沿用 Payload 默认表单机制（提交失败行内错误 + 提示，表单状态保留）；E2E 验证内容不丢。若默认机制不满足「集中汇总」体验，允许在 T-006 内追加只读错误汇总组件（`beforeDocumentControls` 注入），不改校验逻辑——此为任务内实现自由度，不扩 AC。
- 沉浸写作/预览/AI 元数据/条件必填（lexical↔markdown）全部不动；`scripts/regression-immersive-save.mjs` 作为 API 级回归继续有效。

### ADR-007 媒体/供应商/用户/设置：第一期仅 token 化
- 口径来源：分析单「范围口径」与 design-notes §4。ProviderListView/ProviderSaveButton/MediaPicker/ImageEditDialog 等逻辑零改动；仅样式 token 化与必要 className 调整。
- AC-006/AC-007 的完整目标（工作台/配置总览/连接测试/批量/引用检查）列入第二期路线图（§8）。

### ADR-008 登录页：内置 LoginForm + 品牌化 CSS
- 已核实内置结构（`login__brand` + Logo + beforeLogin + LoginForm + afterLogin）与 `views.login` 覆盖能力。
- 决定：不覆盖 views.login；`graphics.Logo` 换品牌标识；对 `.login` 模板做 CSS 布局（宽屏左品牌区渐变 Hero + 右表单，窄屏隐藏 Hero），尽力逼近原型；DOM 限制导致无法完全还原时退回品牌换肤（design-notes 已允许）。
- 后果：登录逻辑（CSRF/重定向/错误处理）零风险；Hero 还原度为 D-2 知悉项。

### ADR-009 后台 E2E 独立 harness（不复用前台 stub 配置）
- 现有 `tests/playwright.config.ts` 的 webServer 是「stub CMS + Astro dist」，无法测真实 admin。
- 决定：新增 `tests/playwright.admin.config.ts` + `tests/helpers/serve-cms.mjs`：
  - 嵌入式 PG：端口 **5433**、数据目录 `tests/.output/pgdata`（gitignored）、库名 `site_admin_e2e`；复用根 devDependency `embedded-postgres`。
  - CMS：`next dev -p 3100`（cwd apps/cms，env 注入 `DATABASE_URL`/`PAYLOAD_SECRET`（测试专用值）/`SITE_URL`/`CORS_ORIGINS`）；dev 模式 `push:true` 自动建 schema，无需迁移。webServer url = `http://127.0.0.1:3100/api/health`，timeout 240s；`reuseExistingServer: !process.env.CI`（与前台配置同策略，残留进程风险同 R-010 注释）。
  - 种子：setup 项目先探测 `GET /api/users`（未登录 401/空）→ 无用户时 `POST /api/users/create-first-user`（A-1 待验证；回退 UI `/admin/create-first-user`）创建 `admin@e2e.local` / `E2eTest123456!`（仅测试库）。
  - 登录态：setup 项目 UI 登录（/admin/login）→ `storageState` 存 `tests/.output/admin-auth.json`；用例项目 `use.storageState` 复用；API 级断言另用 `POST /api/users/login` 取 token（同 regression 脚本模式）。
  - 视口项目：`admin-desktop` 1440×900、`admin-laptop` 1280×800（AC-008 双视口）。
  - 数据隔离：用例数据统一前缀 `e2e-<Date.now().toString(36)>`，afterAll 经 API DELETE 清理；媒体上传用 `tests/fixtures/` 小尺寸 PNG（≤20MB、栅格 MIME，符合 validateRasterImage）。
- 备选：把 admin 用例塞进现有配置（需双 webServer，Playwright 单 webServer 限制）→ 弃用。
- 后果：`pnpm test`（前台）与 `pnpm test:admin`（后台）互不干扰；CI 集成已定（D-1 用户 2026-12-29 决定本期纳入），T-001 新增独立 `admin-e2e` job（规格见 §6.1）。

## 6. 测试策略（按 AC）

工具：Playwright 1.66.1（chromium）；命令：`pnpm test:admin`（后台）、`pnpm test`（前台回归）、`pnpm typecheck`、`pnpm build`、`node scripts/regression-immersive-save.mjs`（需本地 CMS）。认证与种子见 ADR-009。

| AC | 层级 | 用例要点 | 边界/负面 |
|---|---|---|---|
| AC-001 | E2E + 人工 | 登录/首页/列表/编辑四页关键元素计算样式断言（主按钮背景=#0f766e、正文色=#1a2623、卡片圆角 12px）；grep 审计硬编码色清单核销 | 暗色模式冒烟不破损；媒体选择器/沉浸写作弹层色跟随 token |
| AC-002 | E2E | 侧边栏分组文案/顺序断言（概览/内容/素材/配置/系统）；全实体中文名；首页→任一功能点击计数 ≤2 | Users 不再落入默认英文 Collections 组；无权限实体不显示（现状单管理员，仅验证渲染） |
| AC-003 | E2E | 统计数与 REST 计数一致；API 新建草稿后刷新首页 draft+1；待处理深链落到筛选列表；快捷入口 1 击达新建页 | 未登录 GET /api/dashboard-stats → 401；空库（0 计数）渲染不崩；加载骨架与错误重试分支 |
| AC-004 | E2E | Posts/Products 各：草稿 tab 仅草稿、已发布 tab 仅已发布、全部恢复；搜索命中/无结果；分页翻页；徽标文案+色值 | 搜索无结果空态中文文案；空集合通用空态；tab 计数请求失败时筛选仍可用；筛选+搜索组合 |
| AC-005 | E2E + API 回归 | 新建→保存草稿→发布全链路；tabs 三分区存在；沉浸写作打开/保存；预览令牌签发；regression-immersive-save.mjs 全 PASS | 缺必填提交→错误可见且已填内容保留；非法 slug→行内错误；markdown/lexical 条件必填互不阻塞（既有回归覆盖） |
| AC-006（一期） | E2E | 媒体列表视觉断言；上传 PNG 成功；MediaPicker 打开→选择→插入回归；元数据编辑保存 | 非栅格/超 20MB 上传被拒（既有校验）；删除确认存在 |
| AC-007（一期） | E2E | 供应商列表徽标/掩码/能力标签视觉断言；AI 供应商保存（Key 留空保持）；设新默认→旧默认自动取消；图库默认唯一 | 能力/启用/Key 规则负例（如 napkin 无 Key 保存→400 错误提示）；密钥永不回显 |
| AC-008 | E2E（双视口项目） | 8 个关键页 1280×800 与 1440×900：`document.documentElement.scrollWidth <= window.innerWidth`；关键文本对比度 ≥4.5:1（contrast.ts）；Tab 键可达导航与主操作且焦点可见 | 表格容器内横滚允许、页面级横溢出不允许；弹层打开时无遮挡 |
| AC-009 | 人工审阅 | roadmap.md 与 §8 基线一致、三期范围/优先级/依赖/AC 覆盖完整 | — |
| AC-010 | E2E + 工程门槛 | 登录、建文/保存/草稿预览、媒体上传与选择、供应商保存全链路回归；`pnpm test` 前台不回归；typecheck/build 真实运行 | 每任务报告记录命令与结果；push 后 `gh run list --branch main --limit 3` 回填 CI |

CI 现状基线：仅 typecheck/build/compose 校验（不跑 Playwright）。**D-1 用户 2026-12-29 已决定：后台 E2E 本期纳入 CI**（用户已授权修改 `.github/workflows/ci.yml`，记录为对 fullstack-dev `.github` 限制的用户豁免），落地于 T-001，job 规格见 §6.1；本地 `pnpm test:admin` 仍为开发期即时门禁。

### 6.1 CI admin-e2e job（T-001 落地规格）

- **位置**：`.github/workflows/ci.yml` 新增独立 job `admin-e2e`（现有 `verify` job 不改，两 job 并行；仅新增，不删除/弱化既有步骤）。
- **步骤**：`actions/checkout@v4` → `pnpm/action-setup@v4`（version 10.12.4）→ `actions/setup-node@v4`（node-version 22.23.4，cache: pnpm）→ `pnpm install --frozen-lockfile` → `pnpm exec playwright install --with-deps chromium` → `pnpm test:admin`。
- **无需预构建 `@site/shared`**：其 exports 直接指向 TS 源码 `./src/index.ts`（已核实 packages/shared/package.json），Next dev 直接转译；**不新增任何 npm 依赖**。
- **耗时与超时**：浏览器安装 + 嵌入式 PG 初始化 + next dev 按需编译使首跑明显偏长——job 设 `timeout-minutes: 25`；建议 `actions/cache` 缓存 `~/.cache/ms-playwright`（key 含 OS + Playwright 版本）；harness webServer timeout 240s，CI 下 `reuseExistingServer:false`（不复用残留进程）。
- **环境**：harness 自行注入测试专用 `PAYLOAD_SECRET`/`DATABASE_URL`（嵌入式 PG 5433），job 无需预置生产 env；GitHub ubuntu runner 为非 root 用户，嵌入式 PG 可正常 initdb。首跑需验证 embedded-postgres 的 linux 平台二进制包可用（根 package.json `pnpm.onlyBuiltDependencies` 白名单现未含 embedded-postgres；若其安装脚本被忽略导致二进制缺失，在现有白名单机制内处理并在报告记录，不新增依赖）。
- **门禁与回填**：push 后 fullstack-dev 查看 `gh run list --branch main --limit 3` 并将 `admin-e2e` 结果回填 `05-delivery/<T>-report.md`；失败时按 CI 日志修复后重推（回到 /build），不得绕过或弱化 job。

## 7. Q-a～Q-g 定夺（原型遗留问题）

| # | 问题 | 定夺 |
|---|---|---|
| Q-a | Dashboard 数据来源 | 新增 `endpoints/dashboard-stats.ts`（§2.1），真实计数、no-store、无缓存层；归属与契约已定 |
| Q-b | custom.scss 收敛与 Payload 变量名 | 三层收敛（§4.4）；**Payload 无 `--theme-primary`**，主色为 `--color-success-500`/`--theme-success-500`（已核实）；覆盖方案见 §4 |
| Q-c | 登录页可覆盖性 | `views.login` 可整体覆盖（已核实），但第一期**不采用**；内置 LoginForm + graphics.Logo + CSS Hero 尽力而为，保底品牌换肤（ADR-008、D-2） |
| Q-d | 编辑离开拦截 | **建议第二期**（AC-005 未要求；Payload 表单状态机制复杂，beforeunload 需与沉浸写作/抽屉交互协调）→ D-3 待用户确认，默认二期 |
| Q-e | 密码阈值/密钥细节 | 用户页仅视觉，**不改 auth 配置**（Q-005）；密码校验沿用 Payload 默认（原型 ≥10 为演示值，不落实现）；Key 留空保持/掩码 `••••••••last4` 沿用现状 |
| Q-f | 素材删除引用检查 | 第二期与媒体库深化合并（路线图 §8） |
| Q-g | 批量发布确认 | 第一期沿用 Payload 默认 bulk edit（含其确认交互）；自定义批量条/确认弹窗属第二期批量增强 |

## 8. 分期路线图（AC-009 基线，T-009 落档至 05-delivery/roadmap.md）

| 期 | 范围 | 优先级 | 依赖 | AC 覆盖 |
|---|---|---|---|---|
| **第一期（本期开发）** | 统一设计 token（AC-001）；5 分组导航 + 中文名（AC-002）；Dashboard 真实数据（AC-003）；文章/产品列表筛选/徽标/文案（AC-004）；编辑页分区/操作区/校验（AC-005）；用户页视觉（不改权限）；媒体/供应商统一视觉 + 不回归（AC-006/007 一期口径）；双视口/对比度/键盘（AC-008）；回归 + typecheck/build + 后台 E2E（AC-010）；路线图（AC-009） | P0 | 本方案 T-001～T-009 | AC-001～010（006/007 一期口径） |
| **第二期（素材与配置深化）** | 媒体库工作台化：缩略图网格主视图、来源筛选、缺 alt 治理、批量上传/删除、删除引用检查（Q-f）→ AC-006 完整目标；供应商配置总览：启用/默认/能力/密钥状态一览、连接测试、统一保存反馈 → AC-007 完整目标；列表保存视图与批量增强（含批量发布确认 Q-g）；编辑页版本历史 UI、未保存离开拦截（Q-d）；Dashboard 增强（内容日历/短 TTL 缓存视性能） | P1 | 第一期 token/导航/E2E 基建 | AC-006、AC-007 完整目标 |
| **第三期（效率与扩展）** | 全集合批量操作、快捷键体系、后台完整中文化（若 D-4 后续改口径）、M3 多语言字段切换 UI、M4 会员体系再议角色权限 | P2 | 第二期；M3/M4 立项 | 新增 AC 届时另立 |

约束：仅第一期纳入本期开发；第二/三期逐项另行立项（/intake → /design → /build），不得在本期静默扩范围。

## 9. 开放问题与决策记录（D-1～D-4 用户 2026-12-29 已确认；A-1/A-2 为实现期验证项）

| # | 问题 | 推荐默认值 | 影响 |
|---|---|---|---|
| D-1 | 后台 E2E 是否纳入 CI？**已定（用户 2026-12-29）：本期纳入** | 用户已授权修改 `.github/workflows/ci.yml`，记录为对 fullstack-dev `.github` 限制的用户豁免；T-001 新增独立 admin-e2e job（§6.1） | AC-010「新增后台 E2E 通过」以本地 + CI 双真实运行证据满足 |
| D-2 | 登录页左渐变 Hero「CSS 尽力而为 + 保底品牌换肤」（**已确认接受**） | 接受（design-notes 已允许下限）；不做 views.login 整体重写 | 仅登录页视觉还原度 |
| D-3 | 未保存离开拦截（Q-d）是否纳入第一期？（**已确认：放第二期**） | 放第二期（AC-005 未要求） | 编辑页体验增强项 |
| D-4 | 后台 UI 语言策略（**已确认：英文 UI + 中文实体名 + 空态/分页关键文案中文覆盖**） | 是（最小改动）；整体中文 UI 切换留第三期评估 | AC-004 文案达成方式 |
| A-1 | `POST /api/users/create-first-user` REST 路径可用性 | T-001 首先验证；回退 UI create-first-user 流程 | 仅测试基建种子方式 |
| A-2 | 分页等其余 i18n 键名 | T-005 实现时核对语言包 | 仅文案覆盖范围 |

## 10. 与已确认口径的一致性声明

- 未增删/改写 AC-001～AC-010；AC-006/AC-007 按分析单「范围口径」执行一期口径。
- 视觉基线 = 首版原型（用户选定，unslop 返工豁免）；token 值照抄 `prototypes/FEAT-003/styles.css`。
- 不改权限模型（Q-005）；Users 仅补 label/group 与视觉。
- 发现的原型↔真实能力差异及处理：登录 Hero（ADR-008/D-2）、Dashboard 占位数据→真实端点（§2.1）、列表自定义批量条→沿用默认 bulk（Q-g）、密码阈值演示值→不落实现（Q-e）、`--theme-primary` 变量不存在→以 `--color-success-*` 为准（§4）。均已记录，未静默改口径。
- 决策记录：用户 2026-12-29 确认方案「通过，按方案执行」；**D-1 决定后台 E2E 本期纳入 CI**，并授权修改 `.github/workflows/ci.yml`（记录为对 fullstack-dev `.github` 限制的用户豁免，T-001 落地，规格 §6.1）；D-2 接受、D-3/D-4 按推荐值确认。本次更新仅同步 D-1 相关表述，未改 AC 与任务边界（T-001 范围新增 ci.yml 一项）。
