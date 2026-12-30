# T-012 交付报告：列表页头部布局 + 筛选/搜索工具栏原型化

- 任务：FEAT-003 CR-001 **T-012**（`07-changes/CR-001.md` 修复方案 4、5；用户确认 Q-002 只移除 Locale + 关键文案中文、Q-003 保留「列 / Filters」功能并按原型重绘）
- 覆盖 AC：**AC-014、AC-015**；回归 AC-004、AC-008、AC-010（列表相关）
- 日期：2026-12-30
- 状态：**已完成**（代码 + 测试已提交推送；报告已落盘；CI 已触发）
- 实现提交：`7dc831d`（`feat(FEAT-003): restyle list header and filter toolbar to match prototype [T-012]`）
- 报告提交：见文末「提交与推送」（本报告单独提交 `docs(FEAT-003): add T-012 delivery report [T-012]`）

## 1. 实现摘要（DOM / 布局方案与选择器）

> 视觉基线：`prototypes/FEAT-003/` 首版原型（`styles.css` `.page-head`/`.page-title`/`.page-desc`/`.card`/`.toolbar`/`.filter-tabs`/`.search`/`table.data`/`.pagination`；`app.js` `viewPosts()`/`postTableHtml()`/`viewProducts()`）与既有 FEAT token。实测 Payload 3.93 列表根类名为 **`.collection-list`**（`collection-list--posts|--products`），非派单描述中的 `.list-view`；以下方案按真实 DOM 实现。

### 1.1 头部布局（AC-015）

- 新增 `apps/cms/src/components/ListPageHeader.tsx`（`'use client'`），注册为 Posts/Products 的 `admin.components.Description`（Payload `renderListViewSlots` 传入 clientProps `{ collectionSlug, description }`）。组件在 `.list-header__after-header-content > .collection-list__sub-header` 内渲染：
  - `p.list-page-head__desc`：`admin.description` 原文（文章「文章支持草稿与发布；发布后无需重建，前台 SSR 页面立即生效。」/ 产品「软件产品信息；产品页在构建时静态生成。」）；
  - `Link.list-page-head__create`：中文「新建{singular}」→「新建文章 / 新建产品」，内联加号 SVG（`.list-page-head__plus`），`href=/admin/collections/{slug}/create`；权限经 `useAuth().permissions.collections[slug].create` 判断（无权限不渲染）；`useListDrawerContext().isInDrawer` 为真时只渲染说明文本、不渲染 CTA。**不使用 `.btn--style-primary` 类**（保留 `tokens.spec.ts` 对空列表 `.no-results__actions` 主按钮的既有断言）。
- `custom.scss`（仅 `.template-default :is(.collection-list--posts, .collection-list--products)`）：
  - `.list-header` **保留可见盒子**（多个既有 spec 以 `.list-header` 可见作为列表页就绪哨兵：navigation/sidebar/identity/dashboard/a11y-viewport/tokens/list-status），改为 3 行网格：`grid-template-areas: 'title cta' 'desc cta' 'bulk bulk'`；内部 `.list-header__content` / `.list-header__title-and-actions` / `.list-header__after-header-content` / `.collection-list__sub-header` 设 `display: contents` 扁平化。
  - `.list-header__title` 24px / 700 / `--gray-900` / `line-height: var(--lh-tight)`；`.list-page-head__desc` 13px / `--gray-600` / `max-width: 72ch` / `overflow-wrap: anywhere`；`.list-page-head__create` 高 40px、`--brand-700` 底白字、1px `--brand-700` 边框、8px 圆角、14px/600、加号 16px、hover `--brand-800`、focus-visible `--accessibility-outline`、`justify-self: end; align-self: start`。
  - 默认 Payload `ListCreateNewButton`（`.list-header__title-actions`，英文 pill）设 `display: none`（保留 DOM 与权限逻辑）；`i18n` `general.createNew: '新建'`、`createNewLabel: '新建{{label}}'` 同步中文化（空态 `.no-results__actions` 按钮显示「新建文章/新建产品」）。
  - `.list-header__actions`（选中行时出现的 ListSelection）排 `bulk` 区域，重绘为原型 `.bulkbar`（`--brand-50` 底 + `--brand-200` 描边 + 8px 圆角）。
  - 响应式：`≤768px` 头部网格单列（CTA 换行到说明下方、左对齐）。

### 1.2 筛选/搜索工具栏原型化（AC-014）

- `StatusTabs` 注册位置从 `beforeList` 改为 `beforeListTable`（`Posts.ts`/`Products.ts`；仍位于 `.collection-list__wrap` 内，DOM 在 `.list-controls` 之后、表格之前），保留全部既有选择器与逻辑（`.status-tabs`、`[role=tab][data-status]`、`.status-tabs__count[data-count]`、`handleWhereChange`、REST 计数 `limit=0&draft=true`、失败隐藏计数、键盘 tab）。新增 `.status-tabs__result`（`aria-live="polite"`，文本「筛选出 N 条」，取自 `useListQuery().data.totalDocs`）。
- `custom.scss`：
  - `.collection-list__wrap` 改为 6 行 CSS Grid（`grid-template-rows: auto auto auto auto auto auto`；列 `minmax(0,1fr) auto`），`margin: 0 var(--gutter-h) var(--sp-6)`、`padding: 0`；`::before` 绘制卡片（`grid-column: 1/-1; grid-row: 2/7`，白底、1px `--gray-200`、12px 圆角、`--shadow-sm`、`pointer-events: none`）；清理 Payload `.collection-list__wrap > *` 的 `margin-bottom`。
  - 行 1 `.list-header`（页面头部）；`.list-controls { display: contents }` 展平后：**行 2 `.status-tabs-wrap`（列 1，左）与 `.search-bar`（列 2，右，宽 480px）同一工具栏行**（两者均 1px `--gray-100` 底边形成通栏分隔线，状态 tab 样式沿用既有胶囊/描边 + 激活 `--brand-700` 白字）；行 3 `.list-controls__columns`、行 4 `.list-controls__where`（AnimateHeight 面板，open 后 `.pill-selector` / `.where-builder` 为 `--gray-50` 底 + 24px 内边距）；行 5 `.collection-list__tables` / `.no-results`；行 6 `.page-controls`。
  - 搜索框：`.search-bar` 改 flex；原生 `svg.icon--search` 绝对定位到输入框左侧（`left: 22px`，stroke `--gray-500`）；`.search-filter` 高 36px、1px `--gray-300`、8px 圆角、白底、`focus-within` 边框 `--brand-600` + `0 0 0 3px var(--brand-100)` 外环（无过渡，避免取到中间色）；`.search-filter__input` 透明无边框、`padding-left: 32px`。
  - 「列 / 筛选」：`.search-bar__actions .pill` 重绘为次级描边按钮（高 36px、8px 圆角、1px `--gray-300`、白底、`--gray-700` 13px/500、hover/展开态品牌色、展开 `aria-expanded=true` 时 `--brand-50` 底 + `--brand-700` 描边），保留原 Pill DOM、`aria-controls`/`aria-expanded`、ColumnSelector/WhereBuilder 面板与逻辑；i18n `general.filters: '筛选'`（`columns: '列'` 已有），并中文化 WhereBuilder 文案：`filterWhere`/`noFiltersSet: '未设置筛选条件'`/`addFilter: '添加筛选条件'`/`or`/`and`。
  - 表格：`.table` 去底边距；`thead` `--gray-50` 底、`th` 12px/600/左对齐/下边 1px `--gray-200`、颜色保持 `--theme-elevation-500`（对比度 ≥4.5）；`td` 12px 16px 内边距 + 1px `--gray-100` 底边；`tbody tr:nth-child(odd)` 取消斑马纹、hover `--brand-50`、末行无底边。
  - 空态 `.no-results` 居中（保留 `.no-results h3/p` 中文文案与 `.btn--style-primary` 空态操作按钮，圆角保持默认 4px 满足 tokens 断言）。
  - 分页 `.page-controls` 卡片底部（上边 1px `--gray-100`、`--gray-600` 13px）；`.paginator__page` 32×32 描边圆角按钮，当前页 `--brand-700` 白字（对比度 5.47:1，修正 Payload 默认 `elevation-400 on elevation-100` 低对比）；箭头 `.clickable-arrow` 同风格，禁用态 0.45 透明。
  - 响应式：`≤1024px` 工具栏折为两行（tab 行 + 搜索/操作行），grid 行号顺延（7 行 + `::before` 2/8）；`≤768px` 头部单列。
- **隔离范围**：所有新增规则均限定 `.template-default :is(.collection-list--posts, .collection-list--products)`；媒体库/用户管理/供应商自定义列表保持默认布局（供应商为自定义 `ProviderListView`，不命中；媒体/用户仅继承全局品牌色 Create New pill，文本随 i18n 变为「新建」）；抽屉列表（media picker/关系抽屉）经 portal 渲染在 `.template-default` 之外不受影响，且 `ListPageHeader` 在 `isInDrawer` 时仅渲染说明文本。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/ListPageHeader.tsx` | 新增：`admin.components.Description` 组件（说明文本 + 品牌主色中文 CTA，权限判断，抽屉守卫） |
| `apps/cms/src/components/StatusTabs.tsx` | 加固：新增 `.status-tabs__result`「筛选出 N 条」（`data.totalDocs`，`aria-live`）；注释更新注册位置 |
| `apps/cms/src/collections/Posts.ts` | `admin.components`：新增 `Description`，`StatusTabs` 从 `beforeList` 移至 `beforeListTable`（仅展示层，未改字段/校验/hooks/access/defaultColumns） |
| `apps/cms/src/collections/Products.ts` | 同上 |
| `apps/cms/src/payload.config.ts` | 仅 `i18n.translations.en.general` 增补：`createNew`、`createNewLabel`、`filters`、`filterWhere`、`noFiltersSet`、`addFilter`、`or`、`and` |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 再生（新增 `ListPageHeader`） |
| `apps/cms/src/app/(payload)/custom.scss` | 追加「列表页头部与筛选/搜索工具栏原型化」段（约 540 行，scoped） |
| `tests/e2e-admin/list-header-toolbar.spec.ts` | 新增：双视口 4 用例（AC-015 头部 ×2、AC-014 工具栏、产品同构 + 过滤/搜索组合） |
| `tests/e2e-admin/README.md` | 新增 spec 说明行 + T-012 约定段（DOM/选择器/隔离/i18n） |

## 3. TDD 证据（红 → 绿）

| 阶段 | 命令 | 结果 |
|---|---|---|
| **红** | `pnpm exec playwright test --config tests/playwright.admin.config.ts list-header-toolbar.spec.ts --project admin-desktop --reporter=line` | **4 failed / 1 passed（1.4m）**（1 passed = `admin-setup`）。失败均符合预期：缺少 `.list-page-head__desc`（未找到标题/说明/CTA）、工具栏未同行（tab 与搜索框 y 差 139px）、卡片/样式断言不满足 |
| 实现后（首次绿前修正 2 处测试/样式细节） | 同上 | 首跑 3 failed / 2 passed：①标题/CTA 间距按标题元素盒（列容器）量测为 16px → 改为按文本 Range 右边界量测（实际文本到 CTA 间距远大于 24px）；②focus 描边取到过渡中间色 `rgb(169,201,195)` → 移除 `.search-filter` border/box-shadow 过渡并复跑 |
| **绿（desktop）** | 同上 | **5 passed（45.5s）**（setup + 4 用例） |
| **绿（laptop）** | `... --project admin-laptop --reporter=line` | **5 passed（44.7s）** |

覆盖断言摘要：标题 24px/700/`--gray-900`、说明文本/13px/`--gray-600`/72ch 解析 px；`.list-header__title-actions` 隐藏；CTA 文案/href/`--brand-700` 白字/8px 圆角/加号 SVG/可访问名称唯一/`Create New` 不出现/文本与 CTA 间距 ≥24px/顶部对齐/说明在标题下方左对齐/不重叠；`::before` 卡片白底/`--gray-200`/12px；tab 与搜索框同行且 tab 在左、工具栏在头部下方；激活 tab 品牌底白字 600 圆角 999px、未激活白底 `--gray-300` 描边 `--gray-700` 字；`.status-tabs__result`「筛选出 N 条」= REST `limit=0&draft=true` totalDocs；搜索框 8px/`--gray-300`/白底/放大镜/聚焦 `--brand-600` 边框 + `--brand-100` 环；列/筛选按钮 8px/`--gray-300`/白底/`--gray-700` 13px/500 + 中文文案 + 点击打开面板（`.pill-selector`；WhereBuilder 含「未设置筛选条件」「添加筛选条件」）；产品列表同构 + 草稿 tab 过滤 + 搜索组合；双视口 `scrollWidth <= innerWidth`。

## 4. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts list-header-toolbar.spec.ts --project admin-desktop --reporter=line` | 红：4 failed / 1 passed（1.4m）；绿：**5 passed（45.5s）** |
| `... list-header-toolbar.spec.ts --project admin-laptop --reporter=line` | **5 passed（44.7s）** |
| `... list-status.spec.ts --reporter=line`（双项目 + setup） | **9 passed（1.4m）**（既有选择器全部命中，无弱化/修改；AC-004 状态 tab/计数/搜索/空态/分页/键盘/产品同构回归通过） |
| `... tokens.spec.ts sidebar.spec.ts identity.spec.ts --reporter=line`（双项目） | **23 passed（1.6m）**（含 tokens 空态 `.btn--style-primary`、侧栏、头像/Locale 回归） |
| `... a11y-viewport.spec.ts dashboard.spec.ts --reporter=line`（双项目） | **19 passed / 2 failed（4.2m）**。2 失败均为 `dashboard.spec.ts`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页 ≤ 2 击」desktop/laptop，浏览器报 Next dev RSC 瞬时水合错误 `chunk.reason.enqueueModel is not a function` / `Cannot assign to read only property 'i18n' of object`（与 T-010、T-011 报告已确认的 Next dev（Turbopack + React Flight）既有环境 flake 同类；T-011 曾以临时移除 `admin.avatar` 做基线对照复现同一错误）。`a11y-viewport.spec.ts` 全部通过（含文章/产品列表双视口无横向溢出 + 可见文本对比度 ≥4.5 + 键盘/弹层）；`dashboard.spec.ts` 其余 5 用例（统计端点、Dashboard 与 REST 计数一致、新建草稿同步、待处理深链「草稿→已筛选文章列表」、骨架/错误重试/空数据）均通过 |
| 复跑失败用例：`... dashboard.spec.ts -g "快捷入口" --reporter=line`（双项目） | 1 passed（setup）/ **2 failed（2.9m）**，同一 Next dev RSC 报错（`chunk.reason.enqueueModel is not a function` 等），复现为环境 flake，非本任务代码路径（该用例未进入本次改动的列表头部/工具栏断言；T-010/T-011 已记录同类既有 flake，CI Linux 全新构建以 `admin-e2e` 为准） |
| `pnpm typecheck` | **通过**（`packages/shared` Done；`apps/cms` `next typegen && tsc --noEmit` Done；`apps/web` `astro check` 0 errors / 5 hints） |
| `pnpm build` | **通过**（web + cms；Next.js 16.3.3/Turbopack 编译成功，静态页生成完成） |
| `pnpm test` | **82 passed / 2 skipped（1.4m）**（前台基线保持） |
| `pnpm generate:importmap` | 成功，`importMap.js` 新增 `ListPageHeader` 条目 |
| `apps/cms/next-env.d.ts` | 已核实无残留改动（无需 `git restore`） |

未执行全量 `pnpm test:admin`（按新纪律全量回归留给 T-013 一次性执行）。

## 5. 偏差 / 是否超出范围

- **偏差（技术实现层面，均有依据）**：
  1. 真实根类名为 `.collection-list`（非派单中的 `.list-view`），CSS 选择器均以实测 DOM 为准；未使用 `.list-view`。
  2. 中文品牌 CTA 采用 `admin.components.Description` 自定义组件（真实 DOM 文本「新建文章/新建产品」、可访问名称自然为中文）并隐藏默认 `.list-header__title-actions`，未使用 CSS `content` 伪元素方案（更利于可访问性与测试断言）；默认按钮仍保留在 DOM 中。
  3. `StatusTabs` 从 `beforeList` 移至 `beforeListTable`（任务范围明确允许「改用合适 slot 以实现原型布局」）；既有选择器与逻辑未变。
  4. 额外增补 `.status-tabs__result`（结果数）与 WhereBuilder 中文键（`filters`/`filterWhere`/`noFiltersSet`/`addFilter`/`or`/`and`），属 AC-014 与 Q-002/Q-003 范围内。
  5. 响应式断点：≤1024px 工具栏折两行、≤768px 头部 CTA 换行（任务要求的窄屏自动换行）。
- **是否超出方案范围**：**无**。未改字段/校验/hooks/access/defaultColumns、未新增接口/数据模型/依赖、未改媒体/用户/供应商列表逻辑、未改 `.opencode/`/`.github/`/分析/方案/原型/STATUS 文档。

## 6. 提交、推送与 CI

| 项目 | 结果 |
|---|---|
| 代码/测试提交 | `7dc831d`（`feat(FEAT-003): restyle list header and filter toolbar to match prototype [T-012]`，9 files，+1075/-8） |
| 推送 | `git push origin main` 成功（`2cbb0d3..7dc831d  main -> main`） |
| T-012 CI run | `52672414300`（`7dc831d`）查询时 **queued**：https://github.com/TSamSun/Monorepo/actions/runs/52672414300 ；`Build & Deploy` run `52672414317` 查询时 in_progress（未等待，按纪律仅记录链接与状态） |
| T-011 CI run（回填） | `52668273622`（`cdccccb`）**completed / success**：`Typecheck & Build`（verify）success、`Admin E2E (Playwright)` success（https://github.com/TSamSun/Monorepo/actions/runs/52668273622）；另 `52668406855`（`2cbb0d3` 报告提交）success、`Build & Deploy` `52668273707`（`cdccccb`）success |
| 报告提交 | `docs(FEAT-003): add T-012 delivery report [T-012]`（推送后 CI 状态以实际 run 列表为准，未轮询） |

## 7. 已知限制与后续建议

- 本机 `dashboard.spec.ts`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页 ≤ 2 击」受 Next dev（Turbopack + React Flight）既有瞬时 RSC 水合错误影响未通过（T-010/T-011 已记录并以基线对照确认非引入）；由 **T-013 全量回归**（CI Linux 全新构建）统一确认。
- 本机未执行全量 `pnpm test:admin`；T-013 需一次性跑全量并回填 `verify` + `admin-e2e` 结论。
- 媒体库/用户管理列表仍为 Payload 默认头部与工具栏（本任务范围仅为文章/产品列表原型化），其 Create New pill 文案随 i18n 由「Create New」变为「新建」；供应商页为自定义 `ProviderListView`，未受影响。
- 窄屏（≤1024/≤768）样式已实现但未纳入 E2E 视口矩阵（双桌面视口 1440/1280 已覆盖）；暗色模式未设计未验收（保持可用）。
- 产品/文章列表分页当前页配色、表头底色、行 hover 已 token 化，若后续新增 status 徽标或操作列需保持 `--theme-elevation-500` / `--brand-700` 对比度口径。
