# T-004 交付报告 · Dashboard 统计端点与首页视图

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-004「Dashboard 统计端点与首页视图」（规模 M，依赖 T-003 已完成）
- 覆盖验收标准：**AC-003**（Dashboard 真实数据）、**AC-002**（Dashboard 快捷入口 ≤2 击）
- 状态：已完成（测试先行 → 实现 → 本地自查 → main 提交推送 → CI 回填，见 §7）

## 1. 变更摘要

按 `03-design/plan.md` T-004 与 `details.md` §2.1 / §2.3 / ADR-003 落地：

1. **新增统计端点 `GET /api/dashboard-stats`**（`apps/cms/src/endpoints/dashboard-stats.ts`）
   - 仅登录管理员：`req.user` 不存在 → `401 {"error":"Unauthorized"}`；不做角色区分（Q-005）。
   - 无输入参数、只读幂等；响应头 `Cache-Control: no-store`；500 返回 `{"error":"Internal server error"}`（仅服务端日志记录内部错误，不泄露细节）。
   - 聚合 posts/products（total/published/draft）、media（total/missingAlt）、aiProviders/stockProviders（total/enabled/missingKey）、recentPosts（≤5 条，按 updatedAt 降序，含草稿，字段 `id,title,slug,_status,updatedAt`）。
   - 所有 Local API 调用在 `req.user` 校验后均传 `req` + `overrideAccess: false`，走集合 access 规则。
2. **新增首页自定义视图 `AdminDashboard.tsx`**（`apps/cms/src/components/AdminDashboard.tsx`，`'use client'`，`admin.components.views.dashboard` 注入）
   - mount 后 `fetch('/api/dashboard-stats', { credentials: 'same-origin', cache: 'no-store' })`。
   - 状态机：loading（`.dash-skeleton` 骨架）/ error（`.dash-error` + 重试按钮 `.dash-retry`，401 给出「登录状态已失效」提示）/ ready。
   - 页头：`h1` 仪表盘 + 欢迎语（当前用户邮箱）+「写文章」CTA（`/admin/collections/posts/create`，1 击）。
   - 4 张统计卡（整卡 `<Link>` 可点跳列表；计数全部来自端点，**禁止静态示例数字**）：文章总数（已发布/草稿）、产品总数（已发布/草稿）、媒体素材（缺 alt）、供应商（AI/图库/未配 Key）。
   - 待处理事项：草稿 → `/admin/collections/posts?where[_status][equals]=draft`；缺 alt → `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`；未配 Key → `/admin/collections/ai-providers`。
   - 快捷入口 4 个（写文章 / 上传素材 / AI 供应商 / 站点设置）；最近更新（来自 `recentPosts`，空态「暂无最近更新的文章」）；系统状态面板仅展示由真实响应派生的统计（文章/产品、供应商启用数、媒体库），不含假环境状态。
3. **注册与配置**（`apps/cms/src/payload.config.ts`）：`endpoints` 注册 `dashboardStatsEndpoint`；`admin.components.views.dashboard` 指向 `/components/AdminDashboard#AdminDashboard`（T-003 的 `beforeNavLinks` / `graphics` / collections 重排未改动）。
4. **importMap 再生**：运行 `pnpm generate:importmap` 由工具写入 `AdminDashboard` 导入与映射，未手改。
5. **样式**（`apps/cms/src/app/(payload)/custom.scss`）：追加 456 行 `.dash-*` 样式段，引用已有 FEAT token 与 `--theme-*` 变量；保留 Payload `.card` 背景色与 12px 圆角（tokens 用例断言）；1100px / 640px 响应式断点；暗色经 theme 变量自动适配。
6. **E2E**：新增 `tests/e2e-admin/dashboard.spec.ts`（6 用例，双视口复用 admin-setup 登录态），更新 `tests/e2e-admin/README.md`。

## 2. 端点实际字段映射（`GET /api/dashboard-stats`）

| 响应字段 | 数据来源与口径 |
|---|---|
| `posts.total` / `posts.published` / `posts.draft` | `payload.find({ collection:'posts', draft:true, limit:1, depth:0, locale:'zh', overrideAccess:false, req, where? })` 的 `totalDocs`；published/draft 分别加 `{ _status: { equals: 'published' / 'draft' } }` |
| `products.total` / `products.published` / `products.draft` | 同上，collection `'products'` |
| `media.total` | `payload.count({ collection:'media', overrideAccess:false, req })` |
| `media.missingAlt` | `payload.count({ collection:'media', where:{ or:[{ alt:{ equals:'' } }, { alt:{ exists:false } }] }, overrideAccess:false, req })`（Media 实际字段 `alt` 可空 text） |
| `aiProviders.total` / `.enabled` / `.missingKey` | `payload.count` 全量 / `where:{ enabled:{ equals:true } }` / `where:{ or:[{ apiKeyLast4:{ equals:'' } }, { apiKeyLast4:{ exists:false } }] }`（实际字段 `enabled`、`apiKeyLast4`；不触碰 `apiKeyEncrypted`/明文） |
| `stockProviders.total` / `.enabled` / `.missingKey` | 同上，collection `'stock-providers'`（实际字段 `enabled`、`apiKeyLast4`、`isDefault` 未用到） |
| `recentPosts` | `payload.find({ collection:'posts', draft:true, depth:0, limit:5, sort:'-updatedAt', locale:'zh', overrideAccess:false, req })`，映射为 `{ id, title, slug, _status, updatedAt }` |

**关键偏差说明（已核实 Payload 3.93 本地源码）**：`plan.md` / `details.md` 原口径为 `payload.count({ collection, where, draft: true, req })`，但核实 `payload/dist/collections/operations/local/count.d.ts`（`CountOptions` 无 `draft` 字段）、`count.js` / `@payloadcms/drizzle/dist/count.js`（仅对主表做 COUNT DISTINCT），以及 `updateDocument`（`isSavingDraft` 时跳过主表 `db.updateOne`，仅写入版本表）后确认：`payload.count` 不支持 `draft`，对已发布后保存草稿的文档主表仍保留上次发布状态，无法反映最新版本状态。因此 drafts 集合（posts/products）改用 `draft:true` 的 `find` 读取 `totalDocs`（底层 `queryDrafts` 对版本表 `latest=true` 做 COUNT DISTINCT，与后台列表视图的 `draft:true` 查询口径一致）；非 drafts 集合（media / ai-providers / stock-providers）仍使用 `payload.count`。

## 3. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/endpoints/dashboard-stats.ts`（新增） | `GET /api/dashboard-stats` 端点实现（鉴权、计数聚合、recentPosts、no-store、500 兜底） |
| `apps/cms/src/components/AdminDashboard.tsx`（新增） | 首页自定义视图（客户端组件，加载/错误重试/就绪状态机、统计卡/待处理/快捷入口/最近更新/系统状态） |
| `apps/cms/src/payload.config.ts` | 注册 `dashboardStatsEndpoint`；`admin.components.views.dashboard`（含 `clientProps: { locale: undefined }` 处理，见 §6 偏差 2） |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 再生，新增 `AdminDashboard` 导入与映射（未手改） |
| `apps/cms/src/app/(payload)/custom.scss` | 追加 `.dash-*` Dashboard 样式段（引用已有 token/theme 变量，未覆盖 `.card` 背景与圆角） |
| `tests/e2e-admin/dashboard.spec.ts`（新增） | T-004 E2E 6 用例（双视口运行；数据前缀 `e2e-dash-`，`afterEach` 经 API 清理） |
| `tests/e2e-admin/README.md` | 架构表新增 `dashboard.spec.ts` 行；补充 Dashboard DOM/端点约定与 `locale` clientProps 说明 |

未改：`DashboardNav.tsx`（概览链接仍指向 `/admin`，`aria-current` 正确）、其他 `apps/` 生产代码、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析单/方案/原型文档；未新增 npm 依赖；未提交 `.env`/密钥；`apps/cms/next-env.d.ts` 的 `next dev`/`typegen` 改写已 `git restore` 还原且未提交。

## 4. 测试与红→绿证据

### 4.1 新增用例（`tests/e2e-admin/dashboard.spec.ts`）

| 用例 | 覆盖 | 断言要点 |
|---|---|---|
| 未登录 GET /api/dashboard-stats → 401 | AC-003 | 独立 `playwright.request.newContext`（无 cookie）：401、`Cache-Control: no-store`、body 严格 `{"error":"Unauthorized"}` |
| 登录后 `/admin` 展示自定义 Dashboard，统计数字与 REST 真实计数一致 | AC-003 | API 建 1 草稿 + 1 已发布测试文章；端点值与 `/api/posts?limit=0&draft=true` 及 `where[_status]`、products、media、ai-providers、stock-providers REST `totalDocs` 一致；`recentPosts` ≤5、字段精简、按 updatedAt 降序、含草稿；DOM 标题/CTA/4 统计卡（数字+标签+href）/待处理计数/最近更新/快捷入口数量 |
| API 新建草稿后刷新首页总数与草稿数 +1 | AC-003 | 端点前后差值 total+1、draft+1、published 不变；刷新 `/admin` 后卡片数字、`草稿 N` meta、待处理草稿文案、最近更新首条均同步 |
| 待处理深链：草稿 → 已筛选文章列表；缺 alt / 未配 Key 深链 | AC-003 | 点击草稿「去处理」→ URL `where[_status][equals]=draft` 且列表仅含草稿（已发布测试文章不出现）；缺 alt href 含 `where[or]` 且点击落到媒体列表；未配 Key href 指向 AI 供应商页 |
| 快捷入口 1 击直达 + Dashboard 经侧边导航到任一功能页 ≤2 击 | AC-002 | 4 个快捷入口（posts/create、media/create、site-settings、ai-providers）各 1 击落到目标路径并等待就绪元素；7 个功能页从 `/admin` 出发实际点击计数 ≤2（折叠视口展开菜单 1 击 + 导航项 1 击） |
| 加载骨架 / 错误重试（mock 500）/ 空数据渲染不崩 | AC-003 边界 | 路由挂起时 `.dash-skeleton` 可见 → 返回 500 后 `.dash-error` 含「统计数据加载失败」+「重试」按钮 → unroute 后点击重试恢复真实数据；mock 全 0 + `recentPosts: []` 时 4 卡为 0、待处理 0、最近更新空态文案，页面不崩 |

### 4.2 红（实现前）

命令：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts dashboard.spec.ts --project admin-desktop`

结果：**6 failed, 1 passed (4.1m)**（passed 为 `admin-setup` 种子登录）。失败原因均符合预期：

- `.dash-view` 不存在（`/admin` 仍为 Payload 默认集合卡片首页）→ 4 个页面级用例失败；
- `.dash-skeleton` 不存在（无自定义 Dashboard 加载态）；
- 未登录 `GET /api/dashboard-stats` 未返回 401（端点尚未注册）。

### 4.3 绿（实现后）

- 首轮绿测（接好端点/视图/样式/importMap 后）：`4 passed, 3 failed`（5.6m）——失败均为测试适配问题，非实现缺陷：
  1. media 缺 alt 深链 href 正则写为 `?where=`（实际 `?where[or]...`）→ 改为 `/\/admin\/collections\/media\?where\[or\]/`；
  2. 文章新建页自动进入沉浸写作（底层 `.doc-header` 被隐藏），`'.immersive-overlay, .doc-header'` 的 `.first()` 命中隐藏 `.doc-header` → 该目标就绪元素改为 `.immersive-overlay`；
  3. mock 500 的 1200ms 延迟在 `page.goto` 返回前可能已结束导致骨架一闪而过 → 改为可手动释放的 gate（先断言骨架可见，再释放请求返回 500），不弱化断言。
- 修正后单跑 `--last-failed`：相关 3 用例通过（4 passed 含 setup）。
- 修正后完整 desktop 单跑：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts dashboard.spec.ts --project admin-desktop` → **7 passed (4.9m)，EXIT=0**。
- 全量后台套件（双视口）：`pnpm.cmd test:admin` → **39 passed (20.4m)，EXIT=0**（基线 27 + 新增 dashboard 6×2 = 12；`login` / `navigation` / `tokens` 无回归）。

### 4.4 CI 首跑失败与修复（`admin-e2e`）

CI run `52490689953`（commit `f4592d0`）：`Typecheck & Build` success；`admin-e2e` failure（**38 passed, 1 failed**）：

- 失败用例：`[admin-laptop] tokens.spec.ts:129`「首页卡片圆角与列表页主按钮跟随 token」；`expect(card.borderRadius).toBe('12px')` 收到 `""`。
- 根因：Dashboard 加载骨架的占位面板此前使用了 `.card` 类（`card dash-panel dash-panel--skeleton`）；`tokens.spec` 先断言 `.card` 可见（此时为骨架），随后在 dashboard 数据就绪、骨架被 React 卸载的瞬间 `inspectElement` 对已脱离文档的旧节点调用 `getComputedStyle`，得到空字符串。属加载态过渡导致的偶发断言脆弱（本地全量跑未命中，CI 命中）。
- 修复（commit `18dde97`）：骨架占位面板去掉 `.card` 类（改用 `.dash-panel dash-panel--skeleton` 并在 `custom.scss` 补背景/描边/圆角），使 `.card` 仅在就绪面板出现，`tokens.spec` 的 `.card` 断言会等待就绪卡片且后续无节点卸载；未修改/弱化既有 `tokens.spec.ts` 断言。
- 修复后本地回归：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts tokens.spec.ts dashboard.spec.ts` → **21 passed (9.8m)，EXIT=0**（双视口：tokens 4×2 + dashboard 6×2 + setup）；`pnpm.cmd typecheck` / `pnpm.cmd build` 重跑均 EXIT=0。
- 修复后 CI（run `52494251839`，commit `af7c15e`）：`Typecheck & Build` 与 `Admin E2E (Playwright)` 均 **success**（见 §7）。

实现期发现的其他运行时问题（非测试弱化）：

- **RSC 序列化错误**：首次绿测 `GET /admin` 报 `Functions cannot be passed directly to Client Components ... {label:"简体中文", code:"zh", toString: function}`。核实 `@payloadcms/next/dist/views/Dashboard/index.js` 将 `initPageResult.locale`（`getRequestLocale` 返回含 `toString` 的 locale 对象）作为 `clientProps` 传给自定义 dashboard 视图；`DefaultDashboard` 是服务端组件故无此问题，而本任务按方案使用客户端组件。解决：`payload.config.ts` 中 `Component` 用对象形式 `{ path: '/components/AdminDashboard#AdminDashboard', clientProps: { locale: undefined } }`；`RenderServerComponent` 合并后经 `removeUndefined` 剔除 `locale` 再传给客户端组件（已核实 `RenderServerComponent/index.js` 与 `removeUndefined.js`）。

## 5. 自查命令与真实结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm.cmd generate:importmap` | 成功 | 写入 `importMap.js`：新增 `AdminDashboard` 导入与 `"/components/AdminDashboard#AdminDashboard"` 映射（第二次运行提示 No new imports found） |
| `pnpm.cmd typecheck` | 通过（EXIT=0） | `apps/cms` / `packages/shared` Done；`apps/web` 0 errors、0 warnings、5 hints（既有 hints） |
| `pnpm.cmd build` | 通过（EXIT=0） | `@site/web` 完成；`@site/cms` `Compiled successfully in 14.4s`，路由含 `/admin/[[...segments]]`、`/api/[...slug]` |
| `pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts dashboard.spec.ts --project admin-desktop` | 通过（EXIT=0） | `7 passed (4.9m)`（setup + 6 用例） |
| `pnpm.cmd test:admin` | 通过（EXIT=0） | `39 passed (20.4m)`（`admin-setup` + login/navigation/tokens/dashboard 双视口） |
| `pnpm.cmd test` | 通过（EXIT=0） | `82 passed, 2 skipped (1.8m)`（与基线一致） |
| `pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts tokens.spec.ts dashboard.spec.ts`（CI 失败修复后回归） | 通过（EXIT=0） | `21 passed (9.8m)`（双视口；含 `[admin-laptop] tokens.spec.ts:129`） |
| `pnpm.cmd typecheck` / `pnpm.cmd build`（修复后重跑） | 通过（EXIT=0） | 0 errors；`Compiled successfully` |

- `apps/cms/next-env.d.ts` 在运行 `next dev` / `typegen` 后被改写，已 `git restore -- apps/cms/next-env.d.ts` 还原且未提交；工作区无 `admin-test.log` / `front-test.log` 残留。

## 6. 偏差与范围

- **偏差 1（已核实来源，见 §2）**：`payload.count` 在 Payload 3.93 无 `draft` 选项且只统计主表，drafts 集合（posts/products）改用 `draft:true` 的 `find({ limit:1, depth:0 }).totalDocs` 计数（版本表 `latest=true` 的 COUNT DISTINCT），与后台列表口径一致；非 drafts 集合仍用 `payload.count`。
- **偏差 2（3.93 运行时约束）**：自定义 Dashboard 为客户端组件时，`DashboardView` 传入的 `clientProps.locale` 含 `toString` 无法跨 RSC 序列化；通过 `views.dashboard.Component.clientProps: { locale: undefined }` 覆盖剔除（`RenderServerComponent` 用 `removeUndefined` 去除），未改 Payload 内部源码、未新增依赖/文件；组件内用 `useConfig` / `useAuth` 获取配置与用户。
- **偏差 3（原型的占位内容适配）**：原型「系统状态」中的环境连接状态为示意数据，本任务不伪造数据：仅展示由端点真实派生出的计数（文章/产品发布状态、供应商启用数、媒体库总数/缺 alt）；未新增环境健康接口。
- **深链序列化**：缺 alt 媒体深链为 `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`；核实 Payload `sanitizeQueryValue` 对 `exists` 的字符串值 `'false'` 转为 `isNull` 条件，`qs` 解析 `where[or]` 结构。E2E 已验证点击后落到媒体列表页与 URL 参数；帖子草稿深链已验证实际筛选结果（仅草稿行出现、已发布行不出现）。媒体缺 alt 的实际行筛选未单独造媒体数据断言（T-007/T-008 媒体回归覆盖时补强）。
- **是否超出方案范围**：**无**（仅新增方案约定的 1 个端点 + 1 个视图；未改 access/auth/hooks/字段/数据库迁移，未改受保护文件，未新增依赖）。
- `DashboardNav.tsx` 顶部注释仍写「当前 /admin 仍为 Payload 默认首页（T-004 将替换）」，属过时注释；该文件不在本任务允许写入清单内，未修改（链接行为与 `aria-current` 已验证正常）。

## 7. 提交、推送与 CI

- 主提交：`f4592d0` `feat(FEAT-003): add dashboard stats endpoint and admin dashboard view [T-004]`（7 个文件：新增端点/组件/测试，修改 `payload.config.ts`、`importMap.js`、`custom.scss`、`tests/e2e-admin/README.md`）
- 主提交推送：`git push origin main` 成功（`94ad8e3..f4592d0  main -> main`）
- CI run `52490689953`（commit `f4592d0`）：https://github.com/TSamSun/Monorepo/actions/runs/52490689953
  - job `Typecheck & Build`（verify）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52490689953/job/162387799516
  - job `Admin E2E (Playwright)`（admin-e2e）：**failure**（38 passed, 1 failed：`[admin-laptop] tokens.spec.ts:129`，修复见 §4.4）— https://github.com/TSamSun/Monorepo/actions/runs/52490689953/job/162387800231
- 修复提交：`18dde97` `fix(FEAT-003): avoid detached .card match during dashboard loading [T-004]`（`AdminDashboard.tsx` 骨架去 `.card` + `custom.scss` 补骨架面板样式；本地回归 21 passed）
- 报告提交：`af7c15e` `docs(FEAT-003): add T-004 delivery report [T-004]`
- 推送：修复 + 报告首次推送遇到 GitHub 网络错误（`Connection was reset` / `Failed to connect to github.com:443` / `Empty reply from server`），重试后成功：`f4592d0..af7c15e  main -> main`（`main...origin/main` 同步）。
- **最终 CI run `52494251839`（commit `af7c15e`，含 `18dde97` 修复 + 报告）：success** — https://github.com/TSamSun/Monorepo/actions/runs/52494251839
  - job `Typecheck & Build`（verify）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52494251839/job/162399830924
  - job `Admin E2E (Playwright)`（admin-e2e）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52494251839/job/162399830440
- 另：`Build & Deploy` workflow（run `52494251995`）随后触发，非本任务门禁。

## 8. 已知限制与后续建议

- **Dashboard 计数性能**：posts/products 用 `draft:true` 的 `find` 靠 `limit:1` 触发 COUNT，media/供应商为 COUNT；按方案不做缓存（`no-store`）。生产数据量下若变慢，可在第二期评估短 TTL 缓存（R-4）。
- **媒体缺 alt 深链行级筛选**：当前仅 E2E 验证 URL 与列表落点；建议 T-007/T-008 增加媒体缺 alt 造数与筛选行断言。
- **`DashboardNav.tsx` 过时注释**：可在后续任务（如 T-005/T-008 顺带或 lead 批准）清理，不影响功能。
- **暗色模式**：沿用 theme 变量（`--theme-elevation-*` / `--theme-success-500`），tokens 暗色冒烟通过；未做 Dashboard 暗色专项视觉验收（按方案不设计不验收）。
- **响应式**：已加 1100px / 640px 断点，但 T-004 未做双视口横向溢出度量断言（属 T-008 AC-008 范围）；本地双视口功能用例通过。
