# T-001 交付报告 · 媒体库工作台主视图

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）· 任务：**T-001**（规模 L）
- 覆盖 AC：**AC-001（主视图部分）**——网格/列表切换、来源筛选、缺 alt 筛选 + 治理条、`?miss=alt` 深链；保留现有上传/媒体选择器/图库/AI 生图/元数据编辑能力不回归（既有 E2E 回归通过在下方记录）
- 日期：2026-12-31 · 执行：fullstack-dev
- 设计依据：`03-design/plan.md` §2/§3.1/§4 T-001、`03-design/details.md` §4/§5.1（ADR-001）/§6/§8（A-006）、已确认原型 `02-prototype/interaction-spec.md` §5、`prototypes/FEAT-005/views.js` 媒体库部分

## 1. 实现摘要

### 1.1 自定义 List View 与注册
- 新增 `apps/cms/src/components/MediaWorkbenchView.tsx`（client component，`ListViewClientProps`），注册于 `apps/cms/src/collections/Media.ts` 的 `admin.components.views.list.Component`（`'/components/MediaWorkbenchView#MediaWorkbenchView'`）；`apps/cms/src/app/(payload)/admin/importMap.js` 由 `pnpm --filter @site/cms generate:importmap` 再生（未手改）。
- 数据/分页/搜索复用 Payload 3.93 原生 `useListQuery()`（与既有 `ProviderListView` 同模式）：列表数据由服务端 `renderListView` 的 `payload.find` 提供，`query.where` / `query.search` 经 URL 传递；未新增任何端点、DB 字段或迁移。
- `Media.ts` 仅追加两项 admin 展示配置：`listSearchableFields: ['filename','alt','credit']`（让 Payload 原生 `search` 覆盖文件名/alt/署名）与上述 `views.list.Component`；**未改**字段、upload 钩子、access、beforeOperation、source 六选项、`bulkUpload:false` 等。
- 未改 `MediaPicker`、单条上传、图库、AI 生图、`ImageEditDialog`/元数据编辑与 `media-tools` 端点；卡片/行链接指向既有编辑页 `/admin/collections/media/{id}`（元数据编辑入口）。

### 1.2 网格主视图 + 列表视图切换（含既有 DOM 兼容）
- 视图切换为本地状态（默认 `grid`），根容器 `.media-workbench` 带 `data-view="grid|list"`；切换按钮 `button[data-view-toggle="grid|list"]`（`aria-pressed` + `aria-label="缩略图网格视图"/"列表视图"`）。
- 网格卡片缩略图使用媒体公开 URL（`doc.url`，回退 `/api/media/file/{filename}`）+ CSS `object-fit: cover` 缩放 + `loading="lazy"`；**未加 `sizes`**（按 plan R-6 / details ADR-001 保持）。卡片展示 originalName（链接到编辑页）、存储文件名、来源徽标、尺寸、大小、alt（缺失显示「缺少 alt」警示）、更新时间。
- 列表视图展示：素材（缩略图 + originalName + 文件名）、alt、来源、尺寸/大小、更新时间、操作（元数据）。
- **既有测试兼容**：既有 `visual-pages.spec.ts` / `a11y-viewport.spec.ts` / `regression.spec.ts` / `dashboard.spec.ts` 依赖媒体页的 `.list-header`、`.list-create-new-doc__create-new-button`、`.collection-list__tables table` 与 `.table tbody tr`（带 filename/alt 文本）。因此网格与列表**由同一张 `table.media-workbench__table` 承载**：`is-grid` 时 `tbody`/`tr.media-card` 以 CSS Grid 排成卡片网格（`border-radius:12px`、`--gray-200` 描边、白底），`is-list` 时即常规密集表格（`tr.media-row`），并保持位于 `.collection-list__tables` 内。页头同时保留 `.list-header` 结构与品牌主色 `.list-create-new-doc__create-new-button`（文案「新建媒体」，指向 `/admin/collections/media/create`，计算样式 `#0f766e`/白字/4px 圆角与既有断言一致）。

### 1.3 来源筛选
- 全部 + `upload / pexels / unsplash / pixabay / ai / svg` 六来源按钮（`role="group" aria-label="按来源筛选"`，`data-source`，`aria-pressed`），文案与 `Media.ts` options 对齐（本地上传 / Pexels 图库 / Unsplash 图库 / Pixabay 图库 / AI 生图 / SVG 图片（历史））。
- 点击经 `refineListData({ where, miss: undefined, page: 1 })` 写入 `where.source.equals`（与缺 alt 条件合并为 `and`），分页自动回第 1 页；切回「全部」清除 `source` 条件。
- 来源与缺 alt 的**全站计数**来自 `GET /api/media?limit=0&depth=0[&where...]`（带 cookie，`cache:'no-store'`，与 `StatusTabs` 同模式）；请求失败时隐藏计数（`countsFailed`），不阻塞筛选。激活态为 `--brand-700` 底白字（对比度 ≥4.5:1）。

### 1.4 缺 alt 筛选、治理条与 `?miss=alt` 深链
- 缺 alt 条件：`{ or: [{ alt: { equals: '' } }, { alt: { exists: false } }] }`（与 `dashboard-stats.ts` 同口径），由 `input[data-miss-alt]`「只看缺 alt」复选框切换；命中时显示治理条 `.media-workbench__gov`（`role="status"`：「缺 alt 治理模式：当前筛选结果中 N 个素材缺 alt（全站 M 个）」+「退出治理模式」按钮）。
- 识别逻辑同时接受布尔 `false` 与 qs 解析后的字符串 `'false'`（实现中发现并修复：URL 往返后 `exists` 为 `'false'`，仅匹配布尔值会导致深链/外部 `where[or]` 深链未识别为治理模式）。
- `?miss=alt` 深链：组件挂载后读取 `query.miss`，自动应用缺 alt `where`（并尝试从查询串移除 `miss`）；若 URL 已带缺 alt `where`（如既有 Dashboard 深链 `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`）则直接识别为治理模式，无需额外跳转。
- 本任务**未**实现批量补全/批量操作/引用检查（T-002/T-003 范围）；治理条仅提供计数与筛选入口，无占位假功能按钮。

### 1.5 搜索、分页、空态、加载与错误
- 搜索表单 `.media-workbench__search`（`input[type=search][aria-label="搜索素材"]`，placeholder「搜索文件名 / alt / 署名…」），提交/回车经 `refineListData({ search, page: 1 })`，清空按钮复位；借助 `listSearchableFields` 覆盖 filename/alt/credit。
- 分页：`data.page/totalPages/totalDocs`，共 N 个素材 / 第 x / y 页 + 上一页/下一页（`handlePageChange`），`.media-workbench__count`（`aria-live="polite"`）实时显示「筛选出 N 个素材」。
- 空态 `.media-workbench__empty`：筛选/搜索无结果 → 「没有找到符合条件的素材」（缺 alt 治理模式额外文案「当前筛选下没有缺 alt 的素材，治理目标已达成。」）+「清空筛选」+「上传媒体」；空库 → 「媒体库还是空的」+「上传媒体」（指向既有新建页）。
- 加载骨架：`useRouteTransition().isTransitioning`（或 `data` 缺失/翻页中）时渲染 `.media-workbench__loading`（8 个 `.media-workbench__skeleton`，`role="status"` `aria-busy`）。
- 错误：本地筛选/搜索/翻页异常时显示 `.media-workbench__error`（`role="alert"`）+「重试」（清错并 `router.refresh()`）；计数请求失败仅隐藏计数与治理条全站数显示「计数暂不可用」。
- 主题：沿用 FEAT-003 token（`--brand-*`/`--gray-*`/状态色/`--r-lg`/`--warning*` 等），未新增冲突 token；暗色未验收但沿用 Payload 变量继承。

### 1.6 组件 DOM / 选择器约定（供后续任务与 E2E 使用）
- 根 `.media-workbench[data-view="grid|list"]`；页头 `.list-header` + `.media-workbench__title/__desc` + `.list-create-new-doc__create-new-button`。
- 工具栏 `.media-workbench__toolbar`：`.media-workbench__search`、`[role="group"][aria-label="按来源筛选"] button[data-source]`、`input[data-miss-alt]`、`.media-workbench__miss-count`、`.media-workbench__count`、`button[data-view-toggle]`。
- 治理条 `.media-workbench__gov` / `.media-workbench__gov-exit`；错误 `.media-workbench__error`；骨架 `.media-workbench__loading` / `.media-workbench__skeleton`；空态 `.media-workbench__empty` / `.media-workbench__empty-clear` / `.media-workbench__empty-cta`；分页 `.media-workbench__pagination`。
- 表格 `.collection-list__tables table.media-workbench__table.is-grid|is-list`；网格 `tr.media-card`（`img.media-card__img[loading="lazy"]`、`a.media-card__name`、`.media-card__filename`、`.media-badge`、`.media-alt-warn`）；列表 `tr.media-row`（`thead` 列：素材/alt/来源/尺寸/更新时间/操作）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/MediaWorkbenchView.tsx` | 新增：媒体库工作台自定义列表视图 |
| `apps/cms/src/collections/Media.ts` | 修改：`admin.listSearchableFields` + `admin.components.views.list.Component`（未改字段/钩子/access/source） |
| `apps/cms/src/app/(payload)/custom.scss` | 修改：追加 `.media-workbench*` / `.media-card*` / `.media-badge*` 组件级样式（+594 行，全部既有 token） |
| `apps/cms/src/app/(payload)/admin/importMap.js` | 修改：`generate:importmap` 再生（新增 MediaWorkbenchView 条目 +2 行） |
| `tests/e2e-admin/media-workbench.spec.ts` | 新增：媒体库工作台 E2E（4 用例，desktop/laptop 双视口项目） |
| `tests/e2e-admin/README.md` | 修改：新增 spec 行与工作台 DOM/深链约定说明 |
| `docs/features/FEAT-005/05-delivery/T-001-report.md` | 新增：本报告 |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS 文档、`apps/web`、其他 `apps/cms` 组件/端点；`apps/cms/next-env.d.ts` 被 `next dev` 临时改写后已 `git restore` 还原，未提交；无新增 npm 依赖；无 DB 迁移。

## 3. TDD 红 → 绿证据

- 先写 `tests/e2e-admin/media-workbench.spec.ts`（4 用例：网格↔列表切换与既有入口、来源筛选+真实计数、缺 alt+治理条+`?miss=alt`/既有 `where[or]` 深链、搜索无结果空态+清空筛选恢复），数据前缀 `e2e-t1-<stamp>`，`beforeAll` 经 `POST /api/media-tools/upload` 造 3 条素材（上传带 alt、AI 来源经 `PATCH /api/media/:id` 改 `source:'ai'`、缺 alt），`afterAll` 按 id + 前缀兜底清理。
- **红**（实现前）：`pnpm exec playwright test --config tests/playwright.admin.config.ts media-workbench.spec.ts --project admin-desktop --reporter=line`
  - 结果：**4 failed / 1 passed**（`admin-setup` 通过）。失败原因全部为 `expect(locator('.media-workbench')).toBeVisible()` 等待 120s 超时：元素不存在（`.media-workbench` not found），即暴露缺失行为；清理正常（服务端日志 `DELETE /api/media/477,478,479` 200 且前缀兜底查询 0 条）。
- 首次实现后复跑（`--project admin-desktop`）：**4 passed / 1 failed**——`?miss=alt` 深链用例在 `input[data-miss-alt]` `toBeChecked` 失败（unchecked），定位为 qs 解析 URL 后 `where.or[].alt.exists` 为字符串 `'false'`，识别逻辑仅接受布尔 `false`；修复 `isAltMissingCondition` 同时接受布尔 `false` 与字符串 `'false'`。
- **绿**（修复后）：`pnpm exec playwright test --config tests/playwright.admin.config.ts media-workbench.spec.ts --reporter=line`（desktop+laptop 双项目）→ **9 passed (1.2m)**（1 admin-setup + 4×2 用例）。

## 4. 执行过的命令与真实结果

| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts media-workbench.spec.ts --project admin-desktop --reporter=line`（红） | 4 failed / 1 passed（`.media-workbench` 不存在 + 清理 3 条 e2e-t1 素材成功） |
| `pnpm --filter @site/cms generate:importmap` | 成功；`importMap.js` +2 行（`/components/MediaWorkbenchView#MediaWorkbenchView`） |
| `pnpm --filter @site/cms typecheck` | 通过（next typegen + tsc --noEmit） |
| `pnpm exec playwright test ... media-workbench.spec.ts --reporter=line`（绿，双项目） | **9 passed (1.2m)** |
| `pnpm exec playwright test ... visual-pages.spec.ts regression.spec.ts tokens.spec.ts dashboard.spec.ts --project admin-desktop --reporter=line` | **18 passed / 1 failed (2.7m)**；失败为 `dashboard.spec.ts:336`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页 ≤2 击」在回到 `/admin` 时出现 Next dev 已知 RSC 客户端异常（`chunk.reason.enqueueModel is not a function` 等），页面落入「This page couldn't load」 |
| 基线对照（临时 `git stash` 本任务 3 个改动文件后复跑 `dashboard.spec.ts --project admin-desktop -g "快捷入口"`） | **同样失败**（`chunk.reason.enqueueModel is not a function` / `Cannot read properties of undefined`），确认该失败为 Next dev 既有瞬时/环境 flake，**非本任务引入**；随后 `git stash pop` 恢复改动 |
| `pnpm exec playwright test ... a11y-viewport.spec.ts --reporter=line`（desktop+laptop） | **9 passed (1.6m)**（含媒体页 1440/1280 无横向溢出、可见文本对比度 ≥4.5/3、弹层/键盘用例） |
| `pnpm typecheck` | 通过（cms Done；web 0 errors / 0 warnings / 5 hints） |
| `pnpm build` | 通过（web + cms 编译成功；`/admin/[[...segments]]` 动态路由构建成功） |
| `pnpm test` | **82 passed, 2 skipped (1.6m)**（与既有 82 passed 基线一致） |
| `git restore -- apps/cms/next-env.d.ts` | 已还原 next dev 自动改写，不提交 |
| 测试库清理 | spec `afterAll` 按 id 删除 + `/api/media?where[originalName][like]=e2e-t1-...` 前缀兜底；红测日志显示 3 条 DELETE 200 且兜底查询为空；绿测 afterAll 正常执行无告警 |
| `gh run list --branch main --limit 3`（push 后单次查询） | 仅列出此前 3 次 FEAT-004 CI run（completed/success）；本次 `becaaf6` 的 run 尚未出现在列表中（触发延迟），未轮询等待；Actions 页面：https://github.com/TSamSun/Monorepo/actions |

> 未运行：`sidebar.spec.ts`、`identity.spec.ts`（未改动侧栏/顶栏身份区，判定不受影响）；全量 `pnpm test:admin`（按任务纪律留给 T-010 一次执行）。

## 5. 偏差与范围说明

- **网格实现方式偏差（为兼容既有 E2E）**：既有 `visual-pages` / `a11y-viewport` / `regression` 断言媒体页存在 `.list-header`、`.list-create-new-doc__create-new-button`、`.collection-list__tables table`、`.table tbody tr`（含 filename/alt 文本）。因任务范围不允许修改这些既有 spec，工作台网格与列表共用同一张 `table.media-workbench__table`（`.is-grid` 时以 CSS Grid 把 `tbody/tr` 排成卡片网格），未采用原型中 `div[role=list]/[role=listitem]` 结构；卡片内容/信息与原型一致。README 已写明该约定，后续任务（T-002/T-003）可在同一 table 的行内扩展勾选/批量条。
- **`Media.ts` 额外配置**：新增 `admin.listSearchableFields: ['filename','alt','credit']`（属方案允许的「必要 admin 展示配置」），以复用 Payload 原生 `search` 覆盖原型要求的文件名/alt/署名搜索；未改字段/校验/钩子/access/source。
- **`importMap.js`**：由 `pnpm generate:importmap` 再生，未手改。
- **`?miss=alt` 深链**：应用缺 alt 筛选后 URL 可能仍保留 `miss=alt`（Payload `ListQueryProvider` 对未知参数的合并行为），治理条/筛选状态正常且「退出治理模式」在会话内有效；刷新仍带 `miss=alt` 的 URL 会再次进入治理模式（与深链语义一致）。既有 Dashboard `where[or]...` 深链保持兼容（不改 Dashboard 链接，T-009 可再切换为 `?miss=alt`）。
- **是否超出方案范围：无**。未新增端点/字段/迁移/依赖，未改 T-002/T-003 功能（无批量上传/批量补全/引用检查实现，仅治理条计数与筛选入口）。

## 6. 提交、推送与 CI

- 代码提交：`becaaf6` — `feat(FEAT-005): add media workbench grid view and filters [T-001]`（仅 6 个本任务文件；`apps/cms/next-env.d.ts` 未包含）。
- 推送：`git push origin main` 成功（`2fc02d6..becaaf6  main -> main`；`git status -sb` 显示 `## main...origin/main` 同步）。
- CI 状态（push 后单次查询 `gh run list --branch main --limit 3`）：本次 `becaaf6` 的 run 尚未出现在返回的最近 3 条中（列表均为 2026-12-30 的 FEAT-004 历史 run），按纪律不轮询等待；请查看 GitHub Actions：https://github.com/TSamSun/Monorepo/actions （关注 `verify` 与 `admin-e2e` 两个 job；如失败由 lead 回到 `/build` 修复）。
- 本报告提交：见 `docs(FEAT-005): add T-001 delivery report [T-001]`（仅暂存本报告文件后提交并推送 `origin main`）。

## 7. 已知限制与后续建议（T-002 / T-003 衔接）

- **加载/错误态未做独立 E2E mock 覆盖**：加载骨架（过渡态）与错误重试已实现但组件级状态难以在真实 CMS E2E 中稳定 mock（列表数据为服务端 RSC）；本 spec 覆盖了筛选/搜索无结果中文空态与清空恢复；如需强覆盖，T-010 可评估 Playwright 路由拦截或改为服务端错误分支测试。空库态（0 条媒体）同样未独立 E2E 覆盖（测试库已有数据）。
- **原图缩略图性能（R-6 / A-006）**：网格使用原图 URL + CSS 缩放 + `loading="lazy"`，未加 `sizes`；生产量级加载耗时观察留待 T-010（如需缩略图衍生物超本期范围）。
- **T-002 衔接**：批量上传弹窗可挂在页头/空态 CTA（复用 `/api/media-tools/upload`），批量补全 alt 可基于当前治理条 + `tr.media-card`/`tr.media-row` 增加勾选列/批量条（保持 `.table tbody tr` 与 `.list-header` 结构即可不破坏既有 spec）；治理条预留了计数与退出入口，未放置假按钮。
- **T-003 衔接**：删除引用检查弹窗可在卡片/行操作区增加「删除」入口（当前仅「元数据」链接到既有编辑页，编辑页仍保留 Payload 默认删除行为；本任务未改删除流程）。
- **`dashboard.spec.ts` 基线 flake**：本机/当前 Next 16.3.3 dev 下「快捷入口…」用例在多次整页跳转后出现 RSC 客户端异常，已对照基线确认非本任务引入；CI 若同样出现可复跑确认，或在后续任务记录为环境已知问题。
- **数据清理**：spec 使用 `e2e-t1-` 前缀 + `afterAll` API 删除；本次运行后测试库无 `e2e-t1-*` 残留（红/绿运行清理日志无失败告警）。
