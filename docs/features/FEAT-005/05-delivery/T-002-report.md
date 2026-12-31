# T-002 交付报告 · 媒体批量上传 + 缺 alt 批量补全治理

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）· 任务：**T-002**（规模 M，依赖 T-001 已完成）
- 覆盖 AC：**AC-001（批量上传 + 缺 alt 批量补全治理部分）**——批量上传弹窗（多选/逐文件状态与进度/400·413 服务端原因/部分失败不阻断/结果摘要/完成后刷新/去治理）；缺 alt 治理视图治理条「批量补全 alt」与选中素材批量条入口（人工逐条填写、仅存非空、alt 仍非必填、保存后刷新列表/计数/治理条）；不包含 T-003 的删除引用检查/批量删除。
- 日期：2026-12-31 · 执行：fullstack-dev
- 设计依据：`03-design/plan.md` §2/§3.1/§4 T-002、§5（R-6/R-8）、`03-design/details.md` §4 AC-001 测试策略、§5.1（ADR-001）、`05-delivery/T-001-report.md`（DOM/状态/清理约定）、已确认原型 `02-prototype/interaction-spec.md` §5、`prototypes/FEAT-005/views.js` 批量上传/缺 alt 治理部分。

## 1. 实现摘要

### 1.1 批量上传（`MediaBulkUploadDialog` + 工作台入口）
- 入口：工作台页头加入 `button[data-action="bulk-upload-open"]`「批量上传素材」（`hasCreatePermission` 才渲染，紧随原有 `.list-create-new-doc__create-new-button` 新建 CTA；既有 CTA 样式/文案/href 未变）；筛选无结果与空库空态各加「批量上传」按钮（`data-action="bulk-upload-open-empty"`，原 `.media-workbench__empty-cta` 保留）。
- 弹窗 `MediaBulkUploadDialog.tsx`（经新增 `MediaDialogShell.tsx` 以 `createPortal` 挂到 `document.body`，`role="dialog"` + `aria-modal="true"` + `aria-label="批量上传素材"`，复用既有 `components/modal-focus.ts` 的 `useModalFocusTrap`：焦点锁定/循环、Esc 关闭、关闭归还焦点）。
- 多选文件：`<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif">` + 拖拽区（`onDragOver`/`onDrop`，离线、无外部依赖）；待上传列表展示文件名/大小/状态（排队中 → 上传中 N% → 已上传 / 失败原因 / 已取消）、进度条（`role="progressbar"`，真实进度来自 XHR `upload.onprogress`）、可移除排队项、可重试未完成项。
- 请求**循环复用既有 `POST /api/media-tools/upload`**（multipart 字段 `file`，同源 Cookie；与 `MediaPicker` 使用同一端点/鉴权/校验，**未开启** Payload 原生 `bulkUpload`）。串行逐个上传，单文件失败不阻断其余文件；失败原因直接展示服务端 `{ error }` + `（HTTP 状态码）`（如非栅格 `仅支持 JPEG / PNG / WebP / GIF / AVIF 图片（HTTP 400）`、超限 `图片超过大小限制（最大 15MB）（HTTP 413）`）。失败项由服务端拒绝，不写入媒体库。
- 取消/关闭：上传中可「取消上传」（中止在途 XHR 并把剩余排队项标记已取消）或关闭弹窗（等同取消，中止在途请求）；上传中防重复提交（`running` 状态）；完成后总结果摘要 `上传完成：成功 N 个，失败 M 个[，已取消 K 个]`（`[data-upload-summary]`，`role="status" aria-live="polite"`）。
- 完成后：回调父组件设置提示条并 `router.refresh()` + 重新加载来源/缺 alt 计数；有成功上传时显示「去补全缺失的 alt」（`[data-upload-govern]`），点击关闭弹窗并进入「只看缺 alt」治理视图（`applyFilters({ missAlt: true })`）。

### 1.2 缺 alt 批量补全治理（`MediaAltBatchDialog` + 治理条/批量条入口）
- 入口：
  - 治理条 `.media-workbench__gov`：新增 `button[data-gov-action="pick-miss"]`「选中全部缺 alt（N）」（选中当前页缺 alt 素材，随后显示批量条）与 `button[data-gov-action="alt-batch"]`「批量补全 alt」（目标=当前页缺 alt 素材；无缺 alt 时给出提示不弹窗）。既有计数与「退出治理模式」保留。
  - 工作台批量条 `.media-workbench__bulkbar`（`role="region" aria-label="批量操作"`，仅选中后显示）：`已选 N 个素材` + `button[data-bulk-action="alt"]`「批量补全 alt」+ `button[data-bulk-action="clear"]`「取消选择」。选中项中只有缺 alt 的进入弹窗；所选无缺 alt 时提示「所选素材没有缺 alt 的素材。」且不打开弹窗。
  - 勾选：网格卡片 `input[data-media-pick="<id>"]`（位于缩略图左上，`aria-label="选择素材 <名称>"`）；列表新增首列选择列 + 表头 `input[data-media-pick-all]`「全选本页素材」；选中行/卡片加 `is-picked` 样式；筛选/搜索/翻页/数据变化后自动清理失效选择。
- 弹窗 `MediaAltBatchDialog.tsx`（`aria-label="批量补全 alt"`）：列出待补全素材（缩略图 `img[loading="lazy"]` + 原始文件名 + 来源徽标 + 存储文件名 + alt 输入框 `input[data-alt-input="<id>"]`，`maxLength=500`）。
  - 基本路径为**人工逐条填写**：逐条 `button[data-alt-save="<id>"]`「保存」与底部 `button[data-alt-apply-all]`「应用全部有效项（N）」（N 统计去空白后的非空且未以同值保存的条目；空值/空白不保存、不调用接口；全部为空时按钮禁用）。保存中禁用输入/按钮防重复。
  - 保存复用既有 `PATCH /api/media-tools/media` `{ id, alt }`（`endpoints/media-tools.ts` 的 `updateMedia`，登录校验 `req.user` 401、`alt` 去空白并截断 500、返回 `{ media }`；与 `MediaPicker` 元数据编辑同一路径，不新增端点）；成功逐条显示「已保存」并回调父组件刷新列表/计数，失败逐条显示服务端 `{ error }` 或网络错误（`role="alert"`）。
  - 关闭弹窗：有保存/失败时父组件显示提示条 `已保存 N 个素材的 alt（建议再人工复核措辞）`（失败则 `M 个保存失败`），清空选择并刷新工作台（治理模式下已补 alt 的素材从缺 alt 结果消失、治理条全站计数减少）；未保存任何值时直接关闭，alt 保持为空（**不强制 alt**，Media 字段未改）。
- **AI 建议取舍**：核实现有 AI 能力——`lib/ai-text.ts` 仅提供文章元数据（title/slug/excerpt/tags/metaTitle/metaDescription）与配图 SVG 文本生成（`generateAiMetadata`/`generateAiFigureSvg`），无图片视觉理解/图片描述生成；`plan.md` §3.2 新增端点清单仅含 `dashboard-calendar` 与媒体引用检查，T-002 未列新端点。故本期**不新增服务端端点、不提供假 AI 建议**，弹窗内以 `[data-alt-ai-note]` 明示「暂未接入 AI 图片描述能力…请人工填写。alt 仍为非必填项（留空不会保存）」。手工批量补全入口满足 AC-001「缺 alt 筛选与批量补全治理入口」，AI 建议作为后续增强（若将来接入需新增受 `req.user` 保护的端点并使用支持视觉的 provider）。

### 1.3 工作台刷新、提示与保留能力
- 新增提示条 `[data-workbench-notice]`（`role="status"`/`error` 时 `role="alert"`，可关闭）：批量上传完成（含成功数/失败数/缺 alt 提示）、补全保存结果、「没有缺 alt」提示；不改变既有 `.media-workbench__error` 错误态。
- 刷新：批量上传完成与 alt 保存后调用 `refreshWorkbench()`（`router.refresh()` + 计数 reload key，重算来源/缺 alt 全站计数）；上传结果、补全结果实时反映到列表/计数/治理条。
- 保留 T-001 全部既有功能与 DOM：`.media-workbench` / `.list-header` / `.list-create-new-doc__create-new-button` / `.media-workbench__toolbar` / 来源筛选 / `input[data-miss-alt]` / 治理条 / `.collection-list__tables table.media-workbench__table.is-grid|is-list` / `tr.media-card` / `tr.media-row` / 空态 / 搜索 / 分页 / 骨架 / 错误重试均保留；单条上传（新建媒体）、MediaPicker、图库、AI 生图、元数据编辑与 `media-tools` 端点未改（仅复用）。
- `Media.ts`：`admin.listSearchableFields` 由 `['filename','alt','credit']` 扩展为 `['filename','originalName','alt','credit']`（admin 展示配置，使工作台搜索「搜索文件名 / alt / 署名…」可命中卡片/列表主标题显示的原始文件名；未改字段、校验、upload 钩子、access、source、`bulkUpload:false`）。
- 样式：`custom.scss` 追加 T-002 组件级段（`.media-workbench__actions/__bulkbar/__notice`、`media-card__pick`、列表选择列、`.media-dialog*`、`.media-upload*`、`.media-alt*` 与 ≤640px 响应式），全部沿用既有 FEAT token（`--brand-*`/`--gray-*`/状态色/`--r-*`/`--shadow-*`/`--fs-*`/`--sp-*`），未新增冲突 token；弹窗遮罩用 `var(--theme-overlay, rgba(15,23,22,.55))`；未改 importMap（新组件由 `MediaWorkbenchView` 直接 import，无需注册到 Payload config；`Media.ts` 未新增组件注册，`importMap.js` 未变）。
- **未新增端点、无 DB 迁移、无新增 npm 依赖、无 `.env*`/密钥改动**。未实现删除引用检查/批量删除（T-003 范围）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/MediaDialogShell.tsx` | 新增：弹窗外壳（portal、`role=dialog`、`aria-modal`、复用 `useModalFocusTrap` 的焦点陷阱/Esc/关闭归还焦点） |
| `apps/cms/src/components/MediaBulkUploadDialog.tsx` | 新增：批量上传弹窗（多选/拖拽、循环调 `POST /api/media-tools/upload`、XHR 真实进度、逐文件状态与 400/413 文案、取消/重试、结果摘要、去治理） |
| `apps/cms/src/components/MediaAltBatchDialog.tsx` | 新增：缺 alt 批量补全弹窗（人工逐条填写、逐条/全部仅存非空、`PATCH /api/media-tools/media`、AI 未接入说明、不强制 alt） |
| `apps/cms/src/components/MediaWorkbenchView.tsx` | 修改：批量上传入口、治理条补全入口、批量条、网格/列表勾选与全选、提示条、上传/补全后刷新与计数重载、选择清理；保留 T-001 全部功能与 DOM |
| `apps/cms/src/collections/Media.ts` | 修改：`admin.listSearchableFields` 增加 `originalName`（仅 admin 展示配置，未改字段/钩子/access/source） |
| `apps/cms/src/app/(payload)/custom.scss` | 修改：追加 T-002 组件级样式（批量条/提示条/勾选列/弹窗/上传列表/alt 列表，全部既有 token，含 ≤640px 响应式） |
| `tests/e2e-admin/media-bulk-upload.spec.ts` | 新增：批量上传 E2E（2 有效 PNG + 1 `.txt` 400 部分失败并进入治理；15MB+1 伪造 PNG 触发 413 且其他文件成功；数据前缀 `e2e-t2-up-`，afterAll 按前缀清理并断言无残留） |
| `tests/e2e-admin/media-alt-batch.spec.ts` | 新增：缺 alt 批量补全 E2E（治理条入口逐条/全部保存、空白不保存、计数减少、治理条更新与退出；选中素材入口仅缺 alt 进入弹窗、所选无缺 alt 提示、空值不保存且 alt 仍非必填；数据前缀 `e2e-t2-alt-`，afterAll 清理断言无残留） |
| `tests/e2e-admin/README.md` | 修改：新增两份 spec 说明行 + T-002 工作台批量 DOM/交互/端点约定 |
| `docs/features/FEAT-005/05-delivery/T-002-report.md` | 新增：本报告 |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS 文档、`apps/web`、`apps/cms/src/endpoints/*`、`apps/cms/src/lib/*`、其他集合/组件/既有 spec；`apps/cms/next-env.d.ts` 被 `next dev` 自动改写后已 `git restore` 还原，未提交；无新增 npm 依赖；无 DB 迁移。

## 3. TDD 红 → 绿证据

- 先写 `tests/e2e-admin/media-bulk-upload.spec.ts`（2 用例）与 `tests/e2e-admin/media-alt-batch.spec.ts`（2 用例），数据前缀 `e2e-t2-up-` / `e2e-t2-alt-` + `afterAll` 前缀查询 + API 删除并断言残留 0。
- **红**（实现前，`--project admin-desktop --reporter=line`）：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts media-bulk-upload.spec.ts media-alt-batch.spec.ts --project admin-desktop --reporter=line`
  → **4 failed / 1 passed (2.2m)**（admin-setup 通过）。失败原因均为暴露缺失行为：`locator('[data-action="bulk-upload-open"]')` 与治理条 `[data-gov-action="alt-batch"]` 不存在（等待 15s 超时），非环境错误；红测 afterAll 清理正常（前缀查询 0 条）。
- 首次实现后复跑 desktop：**4 passed / 1 failed** —— alt 用例 2 通过工作台搜索前缀定位两条测试素材，但 `listSearchableFields` 当时仅 `filename/alt/credit`，搜索只命中带 alt 素材（缺失 alt 的原始文件名未命中）；定位为真实可用性问题（卡片显示的是 `originalName`），在 `Media.ts` 的 `listSearchableFields` 补充 `originalName` 后单跑该用例 **2 passed**（admin-setup + 用例）。
- **绿**（实现完成后，desktop+laptop 双项目）：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts media-bulk-upload.spec.ts media-alt-batch.spec.ts media-workbench.spec.ts --project admin-desktop --project admin-laptop --reporter=line`
  → **17 passed (1.8m)**（admin-setup + 8 个新用例 + T-001 回归 4×2 用例；双视口 1440×900 / 1280×800）。

## 4. 执行过的命令与真实结果

| 命令 | 结果 |
|---|---|
| 红测（新 spec，desktop） | **4 failed / 1 passed (2.2m)**（缺失入口元素，符合预期） |
| 实现后首跑（desktop） | 4 passed / 1 failed（searchable 字段问题）；补 `originalName` 后单跑 alt 用例 2 → **2 passed (38.1s)** |
| 新 spec + `media-workbench.spec.ts`（desktop+laptop） | **17 passed (1.8m)** |
| `pnpm exec playwright test ... a11y-viewport.spec.ts --reporter=line`（双项目） | **通过**（`.last-run.json` `status: passed`；登录页+8 关键后台页（含媒体库）1440/1280 无横向溢出、对比度≥4.5/3、键盘与弹层冒烟不回归；WebServer 退出日志中的连接对象为 pino 日志噪声） |
| `pnpm exec playwright test ... visual-pages.spec.ts regression.spec.ts tokens.spec.ts --project admin-desktop --reporter=line` | **13 passed (1.5m)**（媒体页 token/无旧硬编码色、MediaPicker 上传/选择/元数据/非栅格 400 回归、Dashboard 缺 alt 深链回归、tokens 不回归） |
| `pnpm typecheck` | 通过（cms: `next typegen` + `tsc --noEmit` 无错误；web: 0 errors / 0 warnings / 5 hints） |
| `pnpm build` | 通过（web + cms；`Compiled successfully`，`/admin/[[...segments]]`、`/api/[...slug]` 动态路由构建成功） |
| `pnpm test` | **82 passed, 2 skipped (1.6m)**（与既有 82 passed 基线一致） |
| `git restore -- apps/cms/next-env.d.ts` | 已还原 next dev 自动改写，不提交 |
| 测试残留检查 | `apps/cms/media/` 文件数 **0**；两份新 spec 的 `afterAll` 均断言 `e2e-t2-*` 前缀查询残留为 0（运行日志可见 `DELETE /api/media/<id>` 200 且兜底查询为空） |
| `git push origin main` | **失败（网络问题）**：`Connection reset by 20.205.243.160 port 443`，多次重试仍失败；另尝试 https 直推返回 `RPC failed; curl 52 Empty reply from server`；`gh api` 亦 `TLS handshake timeout`。本地 `main` 已提交 `95d5a28`，待网络恢复后由 lead 重试推送（未 force push、未改分支/remote 配置） |
| `git push origin main`（网络恢复后重试，2026-12-31） | **成功**：`7e3e46a..0675776  main -> main`；推送后 `git status -sb` → `## main...origin/main`（已同步） |
| CI 查询（推送后单次 `gh run list --branch main --limit 5`） | T-002：`CI` run `52883784498` **queued/in_progress（尚无 conclusion）**、`Build & Deploy` run `52883784382` queued；T-001：`CI` run `52880508051`（`becaaf6`）**completed/success (18m51s)**、`Build & Deploy` run `52880508170` completed/success；T-001 报告 `7e3e46a` CI run `52880588091` completed/success（19m9s） |
| `gh run view 52883784498 --json status,conclusion,jobs` | `status: in_progress`、`conclusion: ""`、`headSha: 0675776…`；jobs：`Typecheck & Build` in_progress（`Setup Node.js`）、`Admin E2E (Playwright)` in_progress（`Setup Node.js`） |
| `gh run view 52880508051 --json jobs` | 未能取到：`net/http: TLS handshake timeout`（重试 2 次仍超时）；T-001 结论取自上表 run 级 `conclusion` |

> 未运行：全量 `pnpm test:admin`（按测试纪律留给 T-010 一次执行）；`dashboard.spec.ts`/`sidebar.spec.ts`/`identity.spec.ts`/`edit.spec.ts`/`list-status.spec.ts`/`list-header-toolbar.spec.ts`/`navigation.spec.ts`（未改动其覆盖的模块；媒体相关深链/列表结构已由 `regression`/`a11y-viewport`/`media-workbench` 覆盖）。

## 5. 偏差与范围说明

- **未提供「AI 建议」按钮（方案内取舍，非超范围）**：现有 AI 能力（`lib/ai-text.ts`）仅支持文章元数据/配图 SVG 文本生成，无图片视觉理解；`plan.md` §3.2 未列 alt 建议端点，T-002 要求「无 AI 时手动入口」。故以人工逐条填写为主路径，弹窗内明确说明不提供 AI 自动建议且不做假数据；AI 批量建议列为后续增强（需新增受保护端点 + 支持视觉的 provider，需另行 `/design`）。
- **`Media.ts` `listSearchableFields` 增加 `originalName`**（偏差，属任务允许的「必要 admin 展示配置」）：T-001 为 `['filename','alt','credit']`，工作台搜索不可命中卡片主标题的原始文件名；T-002 补充后搜索覆盖「可见文件名」。未改字段/校验/钩子/access/source/bulkUpload。
- **上传大小提示使用真实 15MB 而非原型 20MB**：`apps/cms/src/lib/media-config.ts` 的 `MAX_MEDIA_BYTES = 15MB`（`bodyParser` 上限 20MB 为解析层），`validateRasterImage` 超限返回 413「图片超过大小限制（最大 15MB）」。UI 校验说明与失败文案按真实规则展示（与既有 `MediaPicker`「单张最大 15MB」一致）；原型中 20MB 为示意文案。413 用例用 15MB+1 伪造 PNG 触发服务端真实 413。
- **复用现有更新接口而非 `PATCH /api/media/:id`**：alt 保存走既有 `PATCH /api/media-tools/media`（`{ id, alt }`，与 `MediaPicker` 元数据编辑同一路径，登录 401、返回 `{ media }`、alt 截断 500）；未新增端点，错误文案统一由服务端 `{ error }` 返回。
- **`?limit=50` 用于新 spec 打开工作台**：工作台默认分页 10 条；新 spec 以 `?limit=50` 保证测试素材在首屏可见（不改变默认分页行为）。
- **是否超出方案范围：无**。未新增端点/字段/迁移/依赖；未改 Media 字段/upload 钩子/access/source/bulkUpload；未实现 T-003 的删除引用检查/批量删除（批量条仅「批量补全 alt」「取消选择」，未放置删除占位按钮）；未改 `apps/web`、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/STATUS。

## 6. 提交、推送与 CI

- 代码提交：`95d5a28` — `feat(FEAT-005): add media bulk upload and alt batch governance [T-002]`（仅 9 个本任务文件：3 个新组件 + `MediaWorkbenchView.tsx` + `Media.ts` + `custom.scss` + 2 个新 spec + `tests/e2e-admin/README.md`；不含 `next-env.d.ts` 及工作区无关改动）。
- 推送：**已完成（2026-12-31 重试成功）**。首次推送因网络故障失败（`Connection reset by 20.205.243.160 port 443`、`curl 52`、`gh` TLS 握手超时）；网络恢复后重试 `git push origin main` → `7e3e46a..0675776  main -> main`（同时推送 `95d5a28` 代码/测试/README 与 `0675776` 本报告提交）。推送后 `git status -sb` 为 `## main...origin/main`（已同步，无 ahead/behind）；未 force push、未切换分支、未改 remote/config。工作区另有他任务的未提交改动（`.opencode/agents/lead.md`、`AGENTS.md`、`.opencode/agents/researcher.md`、`.opencode/commands/research.md`、`.opencode/skills/content-research/`、`docs/features/FEAT-004/`、`docs/features/FEAT-005/{00-intake,02-prototype,03-design,STATUS.md}`、`prototypes/FEAT-004|005/`），未纳入本任务提交。
- CI 状态（推送后单次查询 `gh run list --branch main --limit 5`，未轮询等待；当时 **进行中**，**最终结论已由后续回填提交单次查询补记，见下**）：
  - `CI` run `52883784498` — `docs(FEAT-005): add T-002 delivery report [T-002]`，`headSha: 06757762233874b1cfea020ab855b59f445b7ba6`（含 `95d5a28` 代码，`95d5a28` 无独立 run）；推送当时 `status: in_progress`、`conclusion: ""`，jobs 停在 `Setup Node.js`。**最终结论（2026-12-31 回填查询 `gh run view 52883784498 --json status,conclusion,jobs`）：`status: completed`、`conclusion: success`（19m56s）**；`Typecheck & Build` success（Typecheck/Build web & cms/Validate docker compose config 全 success）、`Admin E2E (Playwright)` success（`Run admin E2E` 02:26:55 success）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52883784498
  - `Build & Deploy` run `52883784382` — 同标题（`0675776`），推送当时 `queued`；回填查询 `gh run list` 显示 **completed / success（5m1s）**。链接：https://github.com/TSamSun/Monorepo/actions/runs/52883784382
  - 后续提交 `160483c`（`docs(FEAT-005): update T-002 report with CI results [T-002]`，纯文档改动）的 `CI` run `52884071150`：**completed / failure（21m9s）**——`Typecheck & Build` success；`Admin E2E (Playwright)` failure（步骤 `Run admin E2E`，`1 failed / 118 passed (20.1m)`），唯一失败用例 `[admin-desktop] > tests/e2e-admin/list-status.spec.ts:283`「文章/产品列表状态筛选与徽标（AC-004）> 文章列表：搜索命中…」，`expect(table).toContainText(postPublishedTitles[0])` 30s 超时（期望 `e2e-list-myaxl01y-ndvq 已发布文章 01`，表格文本为 `…11`/`…10` 等行），日志另有 webserver `uncaughtException: terminating connection due to administrator command`。该提交未改代码/测试，失败 spec 为既有 `list-status.spec.ts`（不属 FEAT-005 改动范围）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52884071150
  - T-002 代码本身（`95d5a28`）CI 结论：**通过**（run `52883784498` success）。
- T-001 CI 结论（`gh run list` 单次查询可见，已出结论）：**通过**。
  - 代码提交 `becaaf6`（`feat(FEAT-005): add media workbench grid view and filters [T-001]`）：`CI` run `52880508051` → **completed / success**（18m51s）；`Build & Deploy` run `52880508170` → completed / success（4m30s）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52880508051
  - T-001 报告提交 `7e3e46a`（`docs(FEAT-005): add T-001 delivery report [T-001]`）：`CI` run `52880588091` → completed / success（19m9s）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52880588091
  - 逐 job 明细（`gh run view --json jobs`）在本次查询时因 GitHub 到本机 TLS 握手超时（`net/http: TLS handshake timeout`，重试 2 次仍失败）未能取到；结论取自上表 `gh run list` 的 run 级 `conclusion: success`。
- 本报告提交：`docs(FEAT-005): add T-002 delivery report [T-002]`（`0675776`，已推送）；本节 CI 结论由后续提交 `docs(FEAT-005): update T-002 report with CI results [T-002]` 回填（仅暂存本报告文件）。

## 7. 已知限制与后续建议

- **T-002 CI 结论（已回填）**：推送成功（见 §6）；T-002 的 `CI` run `52883784498`（head `0675776`，含 `95d5a28` 代码）最终 **completed / success**（`verify` = `Typecheck & Build` success、`admin-e2e` = `Admin E2E (Playwright)` success），`Build & Deploy` run `52883784382` success。后续纯文档提交 `160483c` 的 `CI` run `52884071150` 失败 1 例既有 `list-status.spec.ts` 用例（见 §6），非 T-002/FEAT-005 代码问题，是否复跑/修复由 lead 决定（T-001 的 `becaaf6`/`7e3e46a` CI 已 success，无需处理）。
- **AI 建议未实现**：当前为人工批量补全；若后续需要视觉 AI 建议，需在 `/design` 立项（新增受 `req.user` 保护的端点、限制图片读取、支持失败降级/无 provider 提示、成本与超时策略），前端保留「建议仅填入输入框、必须用户确认才 PATCH」的交互结构（弹窗条目/输入框/保存数据流可直接复用）。
- **上传取消/关闭边界**：关闭或取消时中止在途 XHR、剩余排队项标记「已取消」不落库；已在服务端完成的成功项仍保留（关闭后父组件仍收到 `onComplete`/刷新），未做跨页/刷新恢复。拖拽为补充入口，自动化仅覆盖文件选择器。
- **`onGoGovernance` 进入治理视图**：走 `applyFilters({ missAlt: true })` 写入 URL `where`；与 T-001 `?miss=alt` 深链一致，刷新后保留筛选。
- **T-003 衔接**：批量条当前仅有「批量补全 alt」「取消选择」，可直接在同一 `.media-workbench__bulkbar` 增加「批量删除」（引用检查确认弹窗）按钮；勾选列 `input[data-media-pick]`/全选 `input[data-media-pick-all]`、`selectedIds` 状态可复用；单条删除入口仍为既有编辑页默认删除，T-003 可在卡片/行操作区加「删除」入口与引用检查弹窗（保持 `.table tbody tr` 与 `.list-header` 结构不破坏既有 spec）。
- **大文件上传**：前端未做本地大小预校验（由服务端统一校验并展示 400/413，避免前后端限制不一致）；大文件由浏览器 XHR 上传，E2E 已覆盖 15MB+1 触发 413。
- **数据清理**：两份 spec 均 `afterAll` 按前缀查询 + `DELETE /api/media/<id>` 并断言残留 0；运行后 `apps/cms/media/` 文件数 0，测试库无 `e2e-t2-*` 残留。
