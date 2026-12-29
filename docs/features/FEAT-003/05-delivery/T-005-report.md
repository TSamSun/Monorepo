# T-005 交付报告 · 文章/产品列表状态筛选与徽标

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-005「文章/产品列表状态筛选与徽标」（规模 M，依赖 T-002 已完成）
- 覆盖验收标准：**AC-004**（文章/产品列表页支持按发布状态（草稿/已发布）筛选，关键列表状态与统一徽标展示、中文空态/分页文案）
- 状态：已完成（测试先行 → 实现 → 本地自查通过 → main 提交推送 → CI 结果回填，见 §7）

## 1. 变更摘要

按 `03-design/plan.md` T-005、`details.md` §2.3 / ADR-005 与首版原型列表页（`prototypes/FEAT-003/`）落地：

1. **新增 `StatusTabs.tsx`**（`apps/cms/src/components/StatusTabs.tsx`，`'use client'`，经 Posts/Products `admin.components.beforeList` 注入）
   - tab：全部 / 草稿 / 已发布；点击经 `useListQuery().handleWhereChange` 写入 `where: { _status: { equals: 'draft' | 'published' } }`；「全部」仅移除 `_status`（保留其他 where 条件，`search` 由 `mergeQuery` 原样保留）。
   - 当前选中的 tab 由 `query.where._status.equals` 派生，Dashboard 待处理深链 `?where[_status][equals]=draft` 自动高亮「草稿」。
   - tab 计数：`GET /api/{slug}?limit=0&depth=0&draft=true[&where[_status][equals]=draft|published]` 的 `totalDocs`（3 个并发请求，全部计数必须带 `draft=true`，与列表默认 `draft:true` 口径及行数一致）；请求失败/响应缺少 `totalDocs` 时隐藏计数、不阻塞筛选。
   - 无障碍：`role="tablist"` + `role="tab"` + `aria-selected`，roving `tabIndex`；方向键 ←/→ 循环切换并应用筛选，Home/End 跳转首尾；按钮原生 Enter/Space 可用。
2. **新增 `StatusBadge.tsx`**（`apps/cms/src/components/StatusBadge.tsx`，`'use client'`，Posts/Products 共用）
   - 经 `_status` 字段 `admin.components.Cell` 注入；`cellData === 'published'` → 「已发布」`.status-badge.is-published`（success token）；否则（`draft` 或 Payload `_displayStatus='changed'`）→ 「草稿」`.status-badge.is-draft`（neutral token）。
3. **集合注册**（`apps/cms/src/collections/Posts.ts`、`Products.ts`）
   - `admin.components.beforeList: ['/components/StatusTabs#StatusTabs']`。
   - 在 `fields` 末尾追加 `_status` select 字段（`options: []` 占位）仅声明 `admin.components.Cell: '/components/StatusBadge#StatusBadge'`：Payload `mergeBaseFields` 按 `name` 将用户字段与 drafts 基线 `_status` 字段（`payload/dist/versions/baseFields.js`）深度合并；`options: []` 与基线 `options` 数组 concat 后仍为基线两项（避免重复选项），`label/defaultValue/Field:false/disableBulkEdit/index/localized` 等基线配置全部保留。不改字段校验/hooks/access/`defaultColumns`/tabs。
4. **i18n 局部中文覆盖**（`apps/cms/src/payload.config.ts` 新增 `i18n.translations.en.general`，D-4：不整体切换后台 UI 语言）
   - `noResultsFound` 未找到结果、`noResultsDescription` 请调整筛选条件或搜索关键词后重试。、`noResults` 未找到{{label}}、`perPage` 每页 {{limit}} 条、`of` 共、`searchBy` 搜索 {{label}}、`columns` 列、`selectAll` 选择全部 {{count}} {{label}}、`selectAllRows` 选择全部行、`deselectAllRows` 取消选择全部行、`selectedCount` 已选 {{count}} 个{{label}}。
5. **importMap 再生**：`pnpm generate:importmap` 写入 `StatusBadge`/`StatusTabs` 导入与映射（未手改）。
6. **样式**（`apps/cms/src/app/(payload)/custom.scss` 追加 95 行 `.status-tabs*` / `.status-badge*` 段）：引用 FEAT token（`--brand-*`/`--gray-*`/`--success*`/`--neutral*`/`--r-full`/`--fs-*`），未改既有段落与 `.card` 规则。
7. **E2E**：新增 `tests/e2e-admin/list-status.spec.ts`（4 用例 × 双视口 = 8 次运行；`beforeAll` 创建 11 已发布 + 2 草稿文章、2+2 产品，`afterAll` 经 API 清理）；更新 `tests/e2e-admin/README.md`。

## 2. A-2 待验证假设核对结论（i18n 键名）

核实来源（本地安装源码，2026-12-29）：

- 合并机制：`@payloadcms/translations/dist/utilities/init.js` 的 `initTFunction` 用 `deepMergeSimple(translations, config.translations[language])` 将 `config.i18n.translations.en` 覆盖到内置 `enTranslations`；类型 `I18nOptions.translations`（`dist/types.d.ts`）支持按语言局部覆盖。
- 键名与占位符：`@payloadcms/translations/dist/languages/en.js` 的 `general` 段（`noResultsFound`/`noResultsDescription`/`noResults`/`perPage`/`of`/`searchBy`/`columns`/`selectAll`/`selectAllRows`/`deselectAllRows`/`selectedCount`）。
- 列表实际使用点：`@payloadcms/ui/dist/views/List/index.js`（空态 `general:noResultsFound`、`general:noResultsDescription`）、`elements/NoListResults`、`elements/PageControls`（`general:of`）、`elements/PerPage`（`general:perPage`）、`elements/ListControls`（`general:searchBy`、`general:columns`）、`elements/SelectAll`（`selectAllRows`/`deselectAllRows`）、`views/List/ListSelection`（`general:selectAll`）、`elements/ListSelection`（`general:selectedCount`）。
- 结论：所有覆盖键均存在于 3.93 `en` 语言包并被列表相关组件使用；测试中已验证空态（`.no-results h3/p`）、分页（`.page-controls__page-info` 共 N、`.per-page` 每页 10 条）文案为中文。

## 3. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/StatusTabs.tsx`（新增） | 列表 `beforeList` 状态筛选 tab（全部/草稿/已发布、where 过滤、draft-aware REST 计数、计数失败隐藏、tablist 键盘交互） |
| `apps/cms/src/components/StatusBadge.tsx`（新增） | `_status` Cell 状态徽标（已发布 success / 草稿 neutral） |
| `apps/cms/src/collections/Posts.ts` | `admin.components.beforeList` 注册 `StatusTabs`；`_status` 字段追加 `admin.components.Cell` 注册 `StatusBadge` |
| `apps/cms/src/collections/Products.ts` | 同构：`beforeList` + `_status` Cell 注册 |
| `apps/cms/src/payload.config.ts` | 追加 `i18n.translations.en.general` 列表关键文案中文覆盖（其他配置未动） |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 再生（新增 StatusBadge/StatusTabs 导入与映射，未手改） |
| `apps/cms/src/app/(payload)/custom.scss` | 追加 `.status-tabs*` / `.status-badge*` 样式段（引用既有 token） |
| `tests/e2e-admin/list-status.spec.ts`（新增） | T-005 E2E 4 用例（双视口；数据前缀 `e2e-list-`，`beforeAll` 建数、`afterAll` 清理） |
| `tests/e2e-admin/README.md` | 架构表新增 `list-status.spec.ts` 行；补充列表 tab/徽标 DOM 约定与 i18n 说明 |
| `docs/features/FEAT-003/05-delivery/T-005-report.md`（本文件） | 交付报告 |

未改：其他 `apps/` 文件（endpoints/Dashboard/Media/Users/供应商等）、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析单/方案/原型文档；未新增 npm 依赖；未提交 `.env`/密钥；`apps/cms/next-env.d.ts` 的 `next dev`/typegen 改写已 `git restore` 还原且未提交。

## 4. 测试与红→绿证据

### 4.1 新增用例（`tests/e2e-admin/list-status.spec.ts`）

| 用例 | 覆盖 | 断言要点 |
|---|---|---|
| 文章列表：状态 tab 过滤、REST 计数一致、徽标文案与 token 色值、键盘切换 | AC-004 | `.status-tabs [role=tab]` 3 个（全部/草稿/已发布）且 `aria-selected` 正确；计数 `.status-tabs__count[data-count]` 与 `GET /api/posts?limit=0&depth=0&draft=true[&where[_status][equals]=...]` 的 `totalDocs` 一致；点草稿仅草稿行、点已发布仅已发布行、点全部恢复且首屏草稿+已发布均在；`.status-badge` 文案与计算色值（草稿 `#566863/#ebf1ee/#dce5e1`、已发布 `#15803d/#f0fdf4/#bbf7d0`）；←/→ 方向键切换 tab 并应用筛选、焦点随动 |
| 文章列表：搜索命中、无结果中文空态、筛选+搜索组合；计数请求失败时隐藏计数且筛选仍可用 | AC-004 | `#search-filter-input` 填唯一标题 → URL `search=` 且仅命中该行；无结果 → `.no-results h3/p` 为「未找到结果」「请调整筛选条件或搜索关键词后重试。」且不渲染表格；`search=STAMP` + 草稿 tab → URL 同时保留 `search` 与 `where[_status][equals]=draft`、仅草稿行、计数仍在；route mock 计数请求 500 → 重新进入列表后 `.status-tabs__count` 数量为 0，点击已发布仍能筛选 |
| 文章列表：分页翻页（已发布 >10 条）、分页与每页中文文案 | AC-004 | 已发布总数 >10；已发布筛选首页 10 行、`.page-controls__page-info` 含「共 N」、`.per-page` 含「每页 10 条」、`.paginator` 可见；点第 2 页 → URL `page=2` 且保留筛选、`.paginator__page--is-current` 为 2、行数 = `min(10, N-10)`、第 2 页可见最旧已发布测试文章 |
| 产品列表：状态 tab 过滤、徽标文案/色值与空态中文文案（同构） | AC-004 | 产品列表 `.status-tabs` 3 tab；首屏草稿/已发布徽标文案正确；草稿/已发布 tab 过滤与 URL 条件正确、另一状态行不出现、徽标类型与色值正确；全部恢复；搜索无结果空态中文文案 |

### 4.2 红（实现前）

命令：`cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts list-status.spec.ts --project admin-desktop --reporter=line"`

结果：**4 failed, 1 passed (5.8m)**（passed 为 `admin-setup` 种子登录）。4 个用例均失败于 `openList` 中 `.status-tabs` 不可见（`Error: expect(locator).toBeVisible() failed / element(s) not found`，`list-status.spec.ts:137`），符合「组件/注册尚未实现」的预期。

### 4.3 绿（实现后）

- 目标用例单跑（desktop）：`cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts list-status.spec.ts --project admin-desktop --reporter=line"` → **5 passed (2.0m)**（setup + 4 用例，EXIT=0）。
- 全量后台套件（双视口）本地结果见 §5。

## 5. 自查命令与真实结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `cmd /c "pnpm generate:importmap"` | 成功（EXIT=0） | 写入 `importMap.js`：新增 `StatusBadge`/`StatusTabs` 导入与 `"/components/StatusBadge#StatusBadge"`、`"/components/StatusTabs#StatusTabs"` 映射（+4 行，未手改） |
| `cmd /c "pnpm --filter @site/cms typecheck"`（实现期） | 通过（EXIT=0） | `next typegen` + `tsc --noEmit` 无错误 |
| `cmd /c "pnpm typecheck"` | 通过（EXIT=0） | `packages/shared`、`apps/cms` Done；`apps/web` 0 errors、0 warnings、5 hints（既有 hints） |
| `cmd /c "pnpm build"` | 通过（EXIT=0） | `@site/web` Build Complete（8.61s）；`@site/cms` `Compiled successfully in 8.9s`，路由含 `/admin/[[...segments]]`、`/api/[...slug]` |
| `cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts list-status.spec.ts --project admin-desktop --reporter=line"`（红/绿） | 红：4 failed 1 passed（5.8m）；绿：5 passed（2.0m） | 见 §4.2 / §4.3（EXIT=0） |
| `cmd /c "pnpm test:admin"`（最终全量，双视口） | 通过（EXIT=0） | **47 passed (19.0m)**（`admin-setup` + login/navigation/tokens/dashboard 既有 39 无回归 + list-status 4×2 = 8；含 `[admin-desktop]`/`[admin-laptop]` 的 `tokens.spec.ts:129`） |
| `cmd /c "pnpm test"`（前台回归） | 通过（EXIT=0） | **82 passed, 2 skipped (1.4m)**（与基线一致） |

- 运行说明（过程事实）：完整套件首跑（`admin-full.log`）得到 45 passed / 2 failed（均为 `tokens.spec.ts:129`），根因是被中断的红测进程遗留 17 条测试数据（13 文章 + 4 产品，未执行 `afterAll`），导致 posts 列表非空、`tokens.spec` 依赖的空列表主按钮 `.btn--style-primary` 不存在；已调用 REST API 清理残留（`posts=0 products=0`）后重跑，最终 `admin-full-3.log` **47 passed (19.0m)**。期间一次手动 harness 以 600s 工具超时被终止导致中途失败（非代码原因），最终以独立 harness + 40 分钟超时重跑为准。
- `apps/cms/next-env.d.ts` 在运行 `next dev` / `typegen` 后被改写，已 `git restore -- apps/cms/next-env.d.ts` 还原且未提交；工作区无临时日志进入提交（`tests/.output/` gitignored）。

## 6. 偏差与范围

- **实现口径补充（在方案范围内）**：plan/details 写「全部 = 清除 where（`{}`）」，实现为仅移除 `_status` 并保留其他 where 条件（`search` 由 Payload `mergeQuery` 自动保留）；当没有其他 where 条件时等价于 `{}`，与任务要求「保留其他 where/搜索条件」一致，并有组合筛选测试覆盖。
- **`_status` Cell 注册方式**：通过集合 `fields` 末尾声明 `_status` select（`options: []` 占位）与 Payload drafts 基线字段按 name 合并，只追加 `admin.components.Cell`；已核实 `payload/dist/fields/mergeBaseFields.js` 与 `versions/baseFields.js`，未改变字段定义/校验/DB schema（无迁移）。
- **`_displayStatus='changed'`**：Payload 对「草稿且存在已发布版本」的文档传给 Cell 的 `cellData` 为 `changed`；`StatusBadge` 将其显示为 neutral「草稿」（不新增第三种状态，符合 AC-004 两态徽标口径）。
- **A-2 结论**：分页/空态/搜索/批量选择等 i18n 键名已按 `@payloadcms/translations` 与 `@payloadcms/ui` 本地 3.93 源码核对（见 §2）；未整体切换后台 UI 为中文（D-4）。
- **测试数据清理与污染说明**：完整后台套件首次运行出现 2 个 `tokens.spec.ts` 失败（desktop + laptop 的「首页卡片圆角与列表页主按钮跟随 token」）。根因为此前被中断的红测进程留下 17 条 `e2e-list-*` 测试数据（13 文章 + 4 产品，未执行 `afterAll`），导致 posts 列表非空，`tokens.spec` 依赖的「空列表 NoListResults 主按钮 `.btn--style-primary`」不存在；已通过 REST API 删除残留（确认测试库 `posts=0 products=0`）后重跑全量得到 47 passed。非实现回归、未修改/弱化 `tokens.spec.ts`；本任务 `list-status.spec.ts` 的 `afterAll` 在同文件测试失败时同样会清理数据（已验证桌面项目清理 13 文章 + 4 产品后测试库归零）。
- **是否超出方案范围**：**无**（未新增接口/数据模型/页面/权限；未改受保护文件；未新增依赖）。

## 7. 提交、推送与 CI

- 主提交：`d11dd54` `feat(FEAT-003): add list status tabs, status badges and zh list copy [T-005]`（9 个文件：新增 `StatusTabs.tsx`/`StatusBadge.tsx`/`list-status.spec.ts`，修改 `Posts.ts`、`Products.ts`、`payload.config.ts`、`importMap.js`、`custom.scss`、`tests/e2e-admin/README.md`）
- 主提交推送：`git push origin main` 成功（`b647298..d11dd54  main -> main`）
- CI run `52510392760`（commit `d11dd54`）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52510392760
  - job `Typecheck & Build`（verify）：**success**（11:25:27Z → 11:27:25Z，约 2m）— https://github.com/TSamSun/Monorepo/actions/runs/52510392760/job/162454418389
  - job `Admin E2E (Playwright)`（admin-e2e）：**success**（11:25:26Z → 11:32:51Z，约 7m25s）— https://github.com/TSamSun/Monorepo/actions/runs/52510392760/job/162454418010
- 报告提交：`docs(FEAT-003): add T-005 delivery report [T-005]`（本文件；推送后另触发一次仅文档变更的 CI run，状态见交付汇报/推送后记录）。

## 8. 已知限制与后续建议

- tab 计数在页面挂载时请求一次（按 `collectionSlug` 变化重取）；单页内新建/删除后计数不自动刷新（刷新页面或再次进入列表会更新）。如需实时刷新可在 T-008 或后续迭代接入列表数据变更事件。
- tab 计数为全集合口径（不受当前 `search`/其他 where 条件影响），与原型一致；若后续需要随搜索联动计数需另行设计。
- 状态筛选与 Payload 默认 Filters（where builder）的组合：`StatusTabs` 仅替换/移除顶层 `_status` 键，保留其他 where 键；Payload Filters 生成 `and`/`or` 结构时同样作为同级条件保留，但未在 E2E 中单独覆盖 Filters UI 组合（列表搜索 + tab 组合已覆盖）。
- 键盘支持 tablist 方向键/Home/End 与原生按钮 Enter/Space；未做 roving focus 的完整 WAI-ARIA 示例校验（AC-008 键盘回归在 T-008 覆盖）。
- 暗色模式：状态 tab/徽标使用 FEAT 亮色 token（与既有 `.dash-*`/`.recent-item__badge` 一致），未做暗色专项视觉设计（按方案不设计不验收）。
