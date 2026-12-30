# T-013 交付报告：回归套件更新与全量验证（CR-001 收尾）

- 任务：FEAT-003 / CR-001 **T-013**「回归套件更新与全量验证」（`07-changes/CR-001.md` 任务拆分 T-013）
- 覆盖 AC：**AC-011、AC-012、AC-013、AC-014、AC-015**；回归 **AC-008、AC-010**（并抽查 AC-001～AC-004 既有断言）
- 日期：2026-12-30
- 状态：**已完成**（测试+最小样式修复已提交推送 `a8a72b6`；本报告单独提交）
- 前置：T-010（`2bbf650`/`e17b375`）、T-011（`cdccccb`/`2cbb0d3`）、T-012（`7dc831d`/`ce14df6`）已完成并推送

## 1. AC 覆盖审查（AC-011～AC-015）与增补断言

| AC | 已有自动化覆盖（spec / 用例） | 审查结论 | T-013 增补 |
|---|---|---|---|
| AC-011 侧栏品牌块/5 分组/图标/激活态/悬浮态/272px/≤1440 折叠展开/键盘焦点 | `sidebar.spec.ts`（4 用例 × 双视口：容器 272px 白底分隔线 + 品牌块、5 分组标签样式、8 导航项图标/激活/悬浮/无计数、折叠 + ≤1440 展开 + Tab 焦点可见）；`navigation.spec.ts`（分组顺序/中文名/≤2 击直达）；`a11y-viewport.spec.ts`（侧栏对比度、键盘焦点） | **缺口**：AC-011 中「移动端行为」无自动化断言（此前仅在 T-010/T-012 报告中记为未纳入视口矩阵） | `sidebar.spec.ts` 新增「侧边导航移动端行为（AC-011）」describe（视口 390×844，`test.use({ viewport })`）：顶栏 `.app-header__mobile-nav-toggler` 展开（`nav--nav-open`、去除 `inert`）、侧栏宽约 84vw（390×0.84≈327.6px）、品牌块与「仪表盘」导航项可见、`.nav__mobile-close` 收起后 `aside.nav` 恢复 `inert` |
| AC-012 默认头像 + 无 gravatar 外链 + 账号可访问名称 | `identity.spec.ts` 用例 1（`.avatar` 30px 圆形品牌渐变/白色 700 首字母、`aria-hidden`、无 `img.gravatar-account` / 账号区 `img` / `img[src*="gravatar"]`、`page.on('request')` 无 `gravatar.com` 请求、账号链接 `aria-label` 可定位且可进 `/admin/account`、`a.nav__log-out` 可用） | 覆盖充分 | 无 |
| AC-013 无可见 Locale/localizer + 仅简体中文 + 默认 zh + 中文接口正常 | `identity.spec.ts` 用例 2（仪表盘/文章列表/产品编辑页 `.localizer`/`.localizer-button`/`.app-header__localizer(-spacing)` 无可见节点、顶栏无 locale 文案、页面可见文本无 `Locale:`、无可见 `[data-locale]`、`#copy-locale-data__button` 隐藏）与用例 3（临时解除隐藏后下拉仅 1 个「简体中文」选项、无 English；`/api/posts` 默认/`zh`/`en` 回落 `zh` 返回中文；`/api/preview-token`、`/api/preview` 正常）；`a11y-viewport.spec.ts` 覆盖对比度 | 覆盖充分 | 无 |
| AC-014 工具栏原型化 + 过滤/搜索/分页/批量/深链 | `list-header-toolbar.spec.ts` 用例 3/4（卡片 `::before`、tab 与搜索框同行、激活/未激活 tab 样式、结果数 = REST totalDocs、搜索框样式/focus 环、列/筛选次级按钮样式与面板打开/中文文案；产品列表同构 + 草稿 tab + 搜索组合）；`list-status.spec.ts`（tab 过滤/计数/搜索/空态/分页/键盘/计数失败负面）；`dashboard.spec.ts`（草稿深链落点） | **缺口**：AC-014 所列「批量」无断言；且审查发现 T-012 样式把 Payload 常驻渲染的空 `.list-header__actions` 容器渲染成一条常驻空批量条（品牌浅底 + 描边），属真实视觉缺陷，需修复 | `list-header-toolbar.spec.ts` 用例 3 增补批量选择断言：未选中行时 `.list-header__actions` 不可见；勾选首行 `.select-row input[type="checkbox"]` 后出现批量条（`--brand-50` 底、`--brand-200` 描边、8px 圆角、`.list-selection` 含计数「1」、位于标题下方）；取消勾选后隐藏。生产修复：`custom.scss` 新增 `.list-header__actions:empty { display: none }`（scoped 于 posts/products 列表） |
| AC-015 列表头部布局 + 中文 CTA + 品牌色 + 不重叠 + 双视口无溢出 | `list-header-toolbar.spec.ts` 用例 1/2（文章/产品：标题 24px/700/`--gray-900`、说明 13px/`--gray-600`/72ch、默认 `.list-header__title-actions` 隐藏、`.list-page-head__create` 中文「新建文章/新建产品」+ href + `--brand-700` 白字 8px 圆角 + 加号 SVG + 可访问名称唯一 + 无 `Create New`；标题文本到 CTA 间距 ≥24px、顶部对齐、说明在标题下方左对齐、不重叠、不越界；双视口 `scrollWidth <= innerWidth`） | 覆盖充分 | 无（双视口由项目 `admin-desktop` 1440×900 与 `admin-laptop` 1280×800 自动覆盖） |
| AC-008 / AC-010 回归 | `a11y-viewport.spec.ts`（登录页 + 8 后台页双视口无溢出/对比度/键盘/弹层）、`regression.spec.ts`（登录→沉浸写作→预览→媒体→发布→供应商保存 + 缺 alt 深链）、`tokens.spec.ts`、`visual-pages.spec.ts`、`edit.spec.ts`、`login.spec.ts` | 既有断言保留，未弱化/跳过 | 全量回归统一确认（见 §3.2） |

### 与 T-012 交接的说明（`.list-header__actions` 空容器）

- 现象：Payload 3.93 `CollectionListHeader` 在桌面视口（>768px）始终渲染 `<div class="list-header__actions">`（`Actions` 数组含 `ListSelection` 与 `DefaultListViewTabs` 元素，但未选中行时两者均返回 `null`），T-012 的 `.list-header__actions` 原型 bulkbar 样式因此常驻渲染为一条空品牌浅底隔离条（约 18px 高，`--brand-50` 底 + `--brand-200` 边框），属 T-012 列表头部原型化引入的真实视觉缺陷（CR-001 AC-014/AC-015 范围内）。
- 修复：`custom.scss` 列表段新增 `.template-default :is(.collection-list--posts, .collection-list--products) .list-header__actions:empty { display: none; }`（仅隐藏空容器；选中行后批量条及其样式与交互保持不变；不影响媒体/用户/供应商列表）。
- TDD 证据：**红**（修复前）`list-header-toolbar.spec.ts -g "文章列表工具栏" --project admin-desktop` → `1 failed / 1 passed`（`expect(headerActions).toBeHidden()` 失败：`locator resolved to <div class="list-header__actions"></div> - unexpected value "visible"`）；**绿**（修复后同命令）→ `2 passed（37.0s）`（`admin-setup` + 用例）。
- 新移动端用例（已实现行为，补回归断言）：`sidebar.spec.ts -g "窄屏" --project admin-desktop` → `2 passed（34.6s）`（`admin-setup` + 用例）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/app/(payload)/custom.scss` | 新增 `.list-header__actions:empty { display: none }`（+4 行，scoped posts/products） |
| `tests/e2e-admin/list-header-toolbar.spec.ts` | 增补 AC-014 批量选择断言（空容器隐藏 / 勾选出现 bulkbar 样式与位置 / 取消隐藏），新增 `BRAND_50`/`BRAND_200` 常量 |
| `tests/e2e-admin/sidebar.spec.ts` | 新增移动端行为用例（AC-011，视口 390×844：展开/84vw/品牌块/关闭收起） |
| `tests/e2e-admin/README.md` | 同步两个 spec 的 T-013 增补说明 |
| `docs/features/FEAT-003/05-delivery/T-013-report.md` | 本报告 |

未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/CR/STATUS/验收文档；未新增依赖；未改权限/数据模型/接口。

## 3. 全量验证（真实结果）

### 3.1 CI 回填（T-011 / T-012）

| 提交 | CI run | `verify`（Typecheck & Build） | `admin-e2e`（Admin E2E (Playwright)） |
|---|---|---|---|
| T-011 `cdccccb`（代码/测试） | `52668273622`（https://github.com/TSamSun/Monorepo/actions/runs/52668273622） | success | success |
| T-011 `2cbb0d3`（报告） | `52668406855`（https://github.com/TSamSun/Monorepo/actions/runs/52668406855） | success | success |
| T-012 `7dc831d`（代码/测试） | `52672414300`（https://github.com/TSamSun/Monorepo/actions/runs/52672414300） | success（03:37:22Z→03:39:24Z） | success（03:37:22Z→03:51:32Z，约 14m10s） |
| T-012 `ce14df6`（报告） | `52672538074`（https://github.com/TSamSun/Monorepo/actions/runs/52672538074） | success（03:38:16Z→03:39:51Z） | success（03:38:17Z→03:55:34Z） |

结论：T-010/T-011/T-012 的 Linux CI（`verify` + `admin-e2e`）全部通过（含本机偶发 Next dev 瞬时 RSC 影响的导航/仪表盘用例）；本机 flake 未在 CI 复现。

### 3.2 全量 `pnpm test:admin`（一次，双视口 + setup，workers=1）

| 项目 | 结果 |
|---|---|
| 全量命令：`pnpm test:admin`（日志 `tests/.output/admin-full-run-t13.log`，HTML 报告 `tests/.output/admin-html-report/`） | **99 passed / 4 failed（11.4m）**，共 103 项（含 `admin-setup`） |
| 4 个失败用例 | `dashboard.spec.ts:336`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页 ≤2 击」（desktop / laptop）、`navigation.spec.ts:102`「从后台首页经侧边导航直达任一功能页面，点击次数 ≤2」（desktop / laptop） |
| 失败现象（日志/error-context） | 页面显示 Next 错误页「This page couldn't load」，浏览器报 Next dev（Turbopack + React Flight）RSC 水合错误：`Uncaught TypeError: chunk.reason.enqueueModel is not a function`、`Cannot assign to read only property 'i18n' of object`；等待 `.dash-view` / `.template-default` 超时（与 T-010/T-011/T-012 报告的既有 flake 同类） |
| 复跑失败用例（`dashboard.spec.ts navigation.spec.ts -g "快捷入口 1 击直达|点击次数"`，双项目；日志 `tests/.output/admin-rerun-t13.log`） | **1 passed（setup）/ 4 failed（5.4m）**，仍为同一 Next dev RSC 错误：`Cannot assign to read only property 'importMap'/'payload' of object`、`chunk.reason.enqueueModel is not a function`、`Cannot read properties of undefined (reading 'time')` |
| 判定依据 | ①错误文案与 T-010/T-011/T-012 已记录并做过基线对照（T-010 临时移除 `beforeNav` 后同命令同样复现 `Cannot assign to read only property 'payload'`）的 Next dev 瞬时 RSC 水合 flake 完全同类；②4 个失败用例位于未改动的 `dashboard.spec.ts`/`navigation.spec.ts` 导航路径，T-013 仅新增 sidebar 移动端用例、列表批量断言与 `:empty` 样式，不涉及这些页面路径的渲染链；③同一批 spec 在 Linux CI（全新构建）T-010/T-011/T-012 的 `admin-e2e` 均通过（run `52663459150`/`52668273622`/`52672414300`）；最终以 T-013 的 CI `admin-e2e`（下表 §5）为准 |
| T-013 新增/修改断言在本次全量的表现 | 全部通过：`sidebar.spec.ts` 5 用例 × 双视口（含新增移动端 390×844 用例 2 项）、`list-header-toolbar.spec.ts` 4 用例 × 双视口（含增补批量选择断言 8 项）、`identity.spec.ts`、`list-status.spec.ts`、`tokens.spec.ts`、`a11y-viewport.spec.ts`、`regression.spec.ts`、`visual-pages.spec.ts`、`edit.spec.ts`、`login.spec.ts` 均通过 |

说明：按测试纪律全量只跑一次；失败用例仅复跑对应 spec/用例一次（未 `--repeat-each`、未修改 job/未跳过/未弱化断言）。

### 3.3 工程自查

| 命令 | 结果 |
|---|---|
| `pnpm typecheck` | 通过（`apps/cms` `next typegen && tsc --noEmit` Done；`apps/web` 0 errors / 5 hints） |
| `pnpm build` | 通过（web + cms，Next.js 16.3.3/Turbopack 编译成功、静态页生成完成） |
| `pnpm test`（前台） | **82 passed / 2 skipped（1.4m）**，与基线一致 |
| 本地测试库残留检查（全量前 & 全量后，嵌入式 PG 直查 `tests/.output/pgdata`） | 全量前：`posts`/`products`/`media` 均 0 行、无 `e2e-*`；全量后：`posts`/`products`/`media` 仍 0 行、无 `e2e-*`，仅种子 `stock_providers` 3、`site_settings` 1、`users` 1 与系统表。测试数据清理与恢复原状正常，无需额外清理 |
| `apps/cms/next-env.d.ts` | 全量后出现 next dev 自动改写，已 `git restore -- apps/cms/next-env.d.ts` 还原，未提交 |

## 4. 偏差 / 是否超出范围

- 偏差：
  1. 新增 1 处生产样式修复（`.list-header__actions:empty`，见 §1），属 CR-001 AC-014/AC-015 范围内最小修复，已用红→绿测试固定。
  2. 本机全量 4 例（`dashboard`/`navigation` 导航类，双视口）受既有 Next dev 瞬时 RSC 水合 flake 影响，复跑仍复现，按纪律如实记录；同批用例在 Linux CI T-010/T-011/T-012 均通过。
- 是否超出方案范围：**无**（未新增接口/数据模型/字段/权限/依赖；未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/CR/STATUS/验收文档）。

## 5. 提交、推送与 CI

| 项目 | 结果 |
|---|---|
| 代码/测试提交 | **`a8a72b6`**（`fix(FEAT-003): hide empty bulk bar and tighten CR-001 regression coverage [T-013]`，4 files，+82/-2） |
| 推送 | `git push origin main` 成功（`ce14df6..a8a72b6  main -> main`；`HEAD` 与 `origin/main` 均 `a8a72b6a1c9999ef0dee7dd7420f4850dc9b9ec7`） |
| T-013 CI run（`a8a72b6`） | `52676005326`（https://github.com/TSamSun/Monorepo/actions/runs/52676005326）**最终结论：completed / success**——`Typecheck & Build` success（04:04:47Z→04:06:47Z，类型检查、web & cms 构建、docker compose 校验通过）、`Admin E2E (Playwright)` success（04:04:48Z→04:22:17Z，约 17m29s）；`Build & Deploy` run `52676005312` success。后续文档提交 `aa438f2`（run `52676098334`）、`bc9045a`（run `52676151029`）亦为 success。本机全量 4 例 `dashboard`/`navigation` 导航类 flake 未在 Linux CI 复现 |
| T-012 CI（回填） | `52672414300`（`7dc831d`）completed/success（verify + admin-e2e）；`52672538074`（`ce14df6`）success |
| 报告提交 | `aa438f2` `docs(FEAT-003): add T-013 delivery report [T-013]`（仅文档变更，已推送 `a8a72b6..aa438f2`；推送后查询时 run 列表尚未列出该提交 run） |

## 6. 已知限制与给 lead 的结论

- **CR-001 修复结论**：T-010～T-013 全部完成（侧栏原型化、默认头像、隐藏 Locale/仅中文、列表头部与筛选工具栏原型化、回归套件增补与全量验证），**CR-001 可进入用户复验**。T-013 额外修复了 T-012 引入的常驻空批量条视觉缺陷（`a8a72b6`）。
- **建议用户复验重点（对应 5 项用户反馈）**：
  1. 左侧菜单栏：品牌块（AC 标 + AICOGLAB + 内容管理后台）、5 分组标签、图标、当前项品牌浅底 + 左侧色条品牌字、悬浮态、272px 宽度；≤1440px 先点展开按钮；窄屏顶栏菜单展开/关闭。
  2. 右上角账号头像：品牌渐变圆形首字母（无 Gravatar 外链图片），点击可进账号页。
  3. 顶栏不再出现 `Locale:` 切换；内容语言仅简体中文，默认中文，中文内容与预览接口正常。
  4. 列表筛选工具栏：卡片容器内状态 tab（全部/草稿/已发布 + 计数）+ 原型搜索框 + 结果数；「列 / 筛选」为次级描边按钮并可展开面板；勾选行出现原型批量条（品牌浅底 + 描边）、无空批量条残留。
  5. 列表头部：左侧标题 + 说明，右侧品牌主色中文「新建文章 / 新建产品」按钮；1440/1280 无拥挤/重叠/横向溢出。
- **已知限制**：
  - 媒体库、用户管理列表保持 Payload 默认头部与工具栏（仅继承品牌色 pill 与 i18n「新建」文案）；供应商页为自定义 `ProviderListView`，未受影响（CR-001 范围仅为文章/产品列表）。
  - 移动端 E2E 仅新增侧栏行为（390×844 视口）；列表页窄屏样式（≤1024/≤768 换行）已实现但未纳入自动化视口矩阵；暗色模式不设计不验收（保持可用）。
  - 本机全量 4 例 `dashboard`/`navigation` 导航用例受既有 Next dev 瞬时 RSC 水合 flake 影响（复跑仍复现）；T-013 CI run `52676005326`（`a8a72b6`）已完成并 success（`Typecheck & Build` + `Admin E2E (Playwright)`），该 flake 未在 Linux CI 复现。
  - `pnpm typecheck`/`pnpm build`/`pnpm test` 已在本地全绿，T-013 CI（`a8a72b6`）已全部通过（见 §5）。
- **后续建议**：若本机全量 flake 持续影响后续任务，建议 lead 评估统一方案（如 dev 模式测试重试或测试使用生产构建），不在本任务范围；`06-acceptance/uat-checklist.md` 的 CR-001 复验项由 lead 更新。
