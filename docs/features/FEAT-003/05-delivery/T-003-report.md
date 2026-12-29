# T-003 交付报告 · 导航分组与品牌

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-003「导航分组与品牌」（规模 S，依赖 T-002 已完成）
- 覆盖验收标准：**AC-002**（侧边导航 5 分组、全部集合/全局中文名称、后台首页到任一功能 ≤2 次点击）
- 状态：已完成（测试先行 → 实现 → 本地自查 → main 提交推送 → CI 回填见 §8）

## 1. 变更摘要

照 plan.md T-003 与 details.md §2.3 / ADR-004 实现 5 分组导航与品牌标识，**不改** access/auth/hooks/字段功能、不新增依赖、不注册 `views.dashboard` 与 dashboard-stats（属 T-004）：

1. **导航分组（AC-002）**：
   - `Media` `admin.group: 内容 → 素材`；`AiProviders` / `StockProviders` / `SiteSettings` `admin.group: 设置 → 配置`；`Users` 补中文 `labels`（`singular: 用户`、`plural: 用户管理`）与 `admin.group: 系统`（不改 `auth`/access）。
   - `Posts`（文章）、`Products`（产品）已为 `group: 内容` 且中文 labels，**无需改动**。
   - `payload.config.ts` collections 重排为 `[Posts, Products, Media, AiProviders, StockProviders, Users]`：Payload `groupNavItems` 按实体首次出现顺序分组，生成顺序 内容 → 素材 → 配置 → 系统；`SiteSettings`（global）并入「配置」。
2. **「概览」分组入口（AC-002）**：新增客户端组件 `components/DashboardNav.tsx`，经 `admin.components.beforeNavLinks: ['/components/DashboardNav#DashboardNav']` 注入侧边导航最前：渲染 `#nav-group-概览` 分组标题 + 「仪表盘」链接（href 取 `useConfig().config.routes.admin` → `/admin`）；位于 admin 根路径时输出 `aria-current="page"` 与品牌色 `nav__link-indicator`；样式引用 token（`--theme-elevation-500`、`--brand-700`），与原生 `.nav-group` 观感一致。当前 `/admin` 仍为 Payload 默认首页，T-004 将替换为自定义 Dashboard。
3. **品牌标识（AC-002）**：新增 `components/BrandLogo.tsx`（无外部图片），照首版原型 `.brand__mark` 的 CSS 渐变方块（`linear-gradient(135deg, var(--brand-600), var(--brand-800))`）+「AC」+ `AICOGLAB` 文字：
   - `admin.components.graphics.Logo: '/components/BrandLogo#BrandLogo'`（登录页 `.login__brand`，含副标题「内容管理后台」）
   - `admin.components.graphics.Icon: '/components/BrandLogo#BrandIcon'`（顶栏 StepNav 首页图标位 `.step-nav__home`，18×18 方块）
   - `custom.scss` 仅追加「概览分组 + 品牌标识」样式段（引用已有 FEAT token），未改动 T-002 的 token/覆盖层与其他组件样式。
4. **importMap 再生**：运行 `pnpm generate:importmap` 由工具生成，新增 `BrandLogo#BrandIcon`、`BrandLogo#BrandLogo`、`DashboardNav#DashboardNav` 三条注册（未手改）。`pnpm generate:types` 亦运行：`payload-types.ts` 仅因 collections 数组重排出现类型声明顺序变化（字段/结构无变化），一并提交。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/payload.config.ts` | `admin.components.beforeNavLinks`、`admin.components.graphics.Logo/Icon`；collections 数组重排（Posts, Products, Media, AiProviders, StockProviders, Users） |
| `apps/cms/src/collections/Media.ts` | `admin.group: '素材'` |
| `apps/cms/src/collections/AiProviders.ts` | `admin.group: '配置'` |
| `apps/cms/src/collections/StockProviders.ts` | `admin.group: '配置'` |
| `apps/cms/src/globals/SiteSettings.ts` | `admin.group: '配置'` |
| `apps/cms/src/collections/Users.ts` | 新增中文 `labels`（用户 / 用户管理）与 `admin.group: '系统'`（auth/access 未动） |
| `apps/cms/src/components/BrandLogo.tsx`（新增） | `BrandLogo`（登录页）/ `BrandIcon`（顶栏） |
| `apps/cms/src/components/DashboardNav.tsx`（新增） | 「概览」分组 + 仪表盘链接（`'use client'`，`useConfig` + `usePathname`） |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 再生（+3 条） |
| `apps/cms/src/app/(payload)/custom.scss` | 追加概览分组/品牌标识样式段（约 56 行，引用已有 token） |
| `apps/cms/src/payload-types.ts` | `pnpm generate:types` 再生（仅集合声明顺序变化，无字段变化） |
| `tests/e2e-admin/navigation.spec.ts`（新增） | AC-002 E2E 6 个用例 × 双视口 |
| `tests/e2e-admin/README.md` | 架构表新增 `navigation.spec.ts` 行；补充「≤1440px 侧边导航默认折叠需先点 Open Menu」及导航 DOM 约定 |

未改：`Posts.ts`、`Products.ts`（已符合）、`apps/` 其他生产代码（含 endpoints）、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖；未提交 `.env`/密钥。

## 3. 测试与红→绿证据

### 3.1 新增测试（`tests/e2e-admin/navigation.spec.ts`）

| 用例 | 覆盖 | 断言要点 |
|---|---|---|
| 侧边栏按顺序渲染 5 个分组标题（AC-002） | AC-002 | `aside.nav .nav-group .nav-group__label` 文本序列严格等于 `['概览','内容','素材','配置','系统']`；侧栏不含默认英文 `Collections` / `Globals` |
| 各分组内实体为中文名且位于正确分组（AC-002） | AC-002 | `概览`=`['仪表盘']`；`内容`=`['文章','产品']`；`素材`=`['媒体库']`；`配置`=`['AI 供应商','图库供应商','站点设置']`；`系统`=`['用户管理']` |
| 「概览 → 仪表盘」指向 /admin，并在首页标记当前页（AC-002） | AC-002 | `#nav-group-概览 a.nav__link` 含「仪表盘」、`href="/admin"`、`aria-current="page"`；离开到文章列表后不再有 `aria-current="page"` |
| 从后台首页经侧边导航直达任一功能页面，点击次数 ≤2（AC-002） | AC-002 | 7 个功能页（文章/产品/媒体库/AI 供应商/图库供应商/站点设置/用户管理）：从 `/admin` 出发，实际点击计数（视口 ≤1440 时展开菜单 1 击 + 导航项 1 击）断言 ≤2；落到正确路径与页面就绪元素（`.list-header` / `.provider-list` / `.doc-header`） |
| 后台顶栏使用品牌图标（graphics.Icon） | AC-002 | `.step-nav__home .brand__mark` 可见且文本 `AC` |
| 登录页显示 AICOGLAB 品牌标识：CSS 渐变方块 + 文字，无外部图片（AC-002，未登录上下文） | AC-002 | `.login__brand .brand` 可见；`.brand__mark` 文本 `AC`、`background-image` 含 `linear-gradient`；`.brand__name`=`AICOGLAB`；品牌区域内 `<img>` 数量为 0 |

### 3.2 红（实现前）

命令：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts navigation.spec.ts --project admin-desktop`

结果：**6 failed, 1 passed**（1 passed = `admin-setup` 种子登录），失败原因均符合预期：

- 分组标题：页面快照显示当前侧栏为 `Collections`（Users 裸露其中）、`内容`（文章/产品/媒体库）、`设置`（AI 供应商/图库供应商/站点设置）——与目标 5 分组不符；
- 实体归属：`[id="nav-group-概览"]` 不存在 → 0 elements；
- 概览链接：`aside.nav [id="nav-group-概览"] a.nav__link` 不存在 → element not found；
- 1 击直达：首次点击 `文章` 超时（`element is inert`）——实测发现 1440×900 视口命中 Payload `l: (max-width: 1440px)` 断点，侧栏默认折叠且 `aside.nav` 带 `inert`；据此把测试改为先点 `Open Menu`（点击计入 ≤2 击），与 AC-002 口径一致；
- 顶栏品牌图标：`.step-nav__home .brand__mark` 不存在（仍为 Payload 默认图标）；
- 登录页品牌：`.login__brand .brand` 不存在（仍为 Payload 默认 Logo）。

### 3.3 绿（实现后）

- 单跑（desktop）：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts navigation.spec.ts --project admin-desktop` → **7 passed (3.8m)**（1 setup + 6 用例）。
- 全量后台套件（双视口）：`pnpm.cmd test:admin` → **27 passed (9.3m)**（1 setup + login 3×2 + navigation 6×2 + tokens 4×2；既有 `login.spec.ts` 与 `tokens.spec.ts` 全部通过，无回归）。

## 4. 自查命令与结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts navigation.spec.ts --project admin-desktop`（红） | 6 failed, 1 passed | 失败原因见 §3.2（缺失分组/概览/品牌） |
| `pnpm.cmd generate:importmap` | ✅ | 写入 `importMap.js`，新增 `BrandLogo#BrandIcon`、`BrandLogo#BrandLogo`、`DashboardNav#DashboardNav` |
| `pnpm.cmd generate:types` | ✅ | 写入 `payload-types.ts`；diff 仅为集合声明顺序（collections 重排），无字段变化 |
| `pnpm.cmd typecheck` | ✅ 通过（exit 0） | `apps/cms`/`apps/web`/`packages/shared` 0 errors（仅既有 hints） |
| `pnpm.cmd test:admin`（全量后台 E2E） | ✅ 通过 | `27 passed (9.3m)`（双视口，含 setup） |
| `pnpm.cmd build` | ✅ 通过（exit 0） | `@site/web` Complete；`@site/cms` `Compiled successfully`，`/admin/[[...segments]]` 正常 |
| `pnpm.cmd test`（前台回归） | ✅ 通过（exit 0） | `82 passed, 2 skipped (1.6m)`（与基线一致） |

- 运行期间 `apps/cms/next-env.d.ts` 被 `next dev`/构建改写已还原，未提交。
- 本地 `pnpm test` 复跑一次并显式输出 `$LASTEXITCODE`：`exit=0`。

## 5. 偏差与范围

- **偏差（均已核实并记录）**：
  1. **`graphics.Icon` 实际渲染位置为顶栏 StepNav 首页图标位（`.step-nav__home`，18×18）**，而非侧边栏 header（Payload 3.93 `DefaultTemplate → AppHeader → StepNav` 已核实）。因此 `BrandLogo.tsx` 以同一文件两个具名导出实现：`BrandLogo`（登录页，方块 + AICOGLAB 文字 + 副标题）供 `graphics.Logo`，`BrandIcon`（仅 18×18 方块 `AC`）供 `graphics.Icon`；importMap 两条注册均由 `pnpm generate:importmap` 生成。
  2. **Payload 3.93 侧边导航在视口 ≤1440px 时默认折叠且 `inert`**（`NavProvider` 断点 `l: (max-width: 1440px)`，1440×900 与 1280×800 均命中）。本任务不修改 Payload 导航断点/行为（仅分组与品牌），E2E 以真实用户路径「点 Open Menu（1 击）+ 点导航项（1 击）」验证 AC-002 ≤2 击，并在 README 记录给后续任务。`tokens.spec.ts` 仍通过（其导航断言为计算样式，不依赖可交互）。
  3. **「配置」分组内实体顺序为 AI 供应商 → 图库供应商 → 站点设置**（`groupNavItems` 先处理 collections 再并入 globals；prototype 中站点设置排在最前）。plan T-003 只要求分组与中文名、未要求组内顺序，测试按实际规则断言。
  4. `payload-types.ts` 有 diff（仅因 collections 数组重排导致的声明顺序变化，无字段/类型语义变化），已随任务一并提交。
- **是否超出方案范围**：**无**（未注册 `views.dashboard` / dashboard-stats 端点，未改 access/auth/hooks/字段，未改受保护文件，未新增依赖）。

## 6. 提交、推送与 CI

- 提交：`7adbe9b` `feat(FEAT-003): group admin navigation and add brand logo [T-003]`（13 files，含 `payload-types.ts` 顺序再生）
- 推送：`git push origin main` 成功（`f27e712..7adbe9b  main -> main`）
- CI（run `52480194717`，commit `7adbe9b`，2026-12-29T08:17:42Z 触发）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52480194717
  - job `Typecheck & Build`（verify）：**success**（2m01s）— https://github.com/TSamSun/Monorepo/actions/runs/52480194717/job/162352577600
  - job `Admin E2E (Playwright)`（admin-e2e）：**success**（3m49s）— https://github.com/TSamSun/Monorepo/actions/runs/52480194717/job/162352578209
- 报告提交：本报告以 docs-only 提交追加在 `7adbe9b` 之后（推送后另起 CI run，仅文档变更；结论以 GitHub Actions 页面为准）。
- 另注：独立的 `Build & Deploy` workflow（run `52480194651`）在推送后查询时 in_progress（非本任务门禁）。

## 7. 已知限制与后续建议

- **≤1440px 导航默认折叠**：属 Payload 3.93 既有行为，本任务未改动；T-004 Dashboard 快捷入口与 T-008 键盘可达测试需考虑先展开菜单（或由 lead 决定后续是否调整断点/导航体验，超出本期 T-003 范围）。
- **登录页 Hero**：仍为 Payload 内置 LoginForm + 本次品牌标识（`graphics.Logo`）；D-2 已接受的「CSS 尽力而为 + 保底品牌换肤」口径不变，未做左 Hero 重写。
- **「概览」分组非折叠组**：`DashboardNav` 渲染静态分组标题 + 链接（不参与 Payload 导航偏好折叠）；当前 admin 根路径由 URL 判定 `aria-current`。
- **组内顺序** 与原型图示略有差异（见 §5）；如需与原型完全一致（站点设置置前）需 T-004 之后另行评估（可通过自定义 Nav 或调整方案，不在本任务范围）。
- T-004 将 `beforeNavLinks` 的「概览 → 仪表盘」链接指向的自定义 Dashboard 替换默认首页内容，本任务未触碰 `views.dashboard` 与 dashboard-stats。
