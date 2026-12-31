# T-003 交付报告 · 媒体删除引用检查（单条/批量，默认只删未引用 + 显式强制删除）

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）· 任务：**T-003**（规模 M，依赖 T-001/T-002 已完成）
- 覆盖 AC：**AC-001（删除引用检查部分）**——只读引用检查端点（文章/产品封面、正文、截图、SEO 图，含草稿）；工作台单条/批量删除入口 → 删除前引用检查弹窗（列引用位置、默认只删未引用、被引用需显式勾选强制确认、取消不删除、确认按钮显示删除数量、部分成功/失败反馈、删除后刷新列表/计数/清选择）；不包含其他任务范围。
- 日期：2026-12-31 · 执行：fullstack-dev
- 设计依据：`03-design/plan.md` §2/§3.2/§4 T-003/§5 R-3、`03-design/details.md` §1.1（引用检查契约）、§4 AC-001 测试策略、§5.2（ADR-002/Q-001）、§7 Q-001、§8 A-003、已确认原型 `02-prototype/interaction-spec.md` 媒体「删除前引用检查」与 `prototypes/FEAT-005/views.js`（`deletionCheckModal`/`applyMediaDelete`）。

## 1. 实现摘要

### 1.1 只读引用检查端点 `POST /api/media-tools/references`（`apps/cms/src/endpoints/media-tools.ts`）
- 注册在既有 `mediaToolsEndpoints`（`payload.config.ts` 已 `...mediaToolsEndpoints`），与现有端点一致风格：`unauthorized()` 401「Unauthorized」、`parseJsonBody`、`json()` 固定 `Cache-Control: no-store`、`errorResponse` 500 脱敏（记录日志，返回「服务器内部错误，请稍后重试」）。
- 输入 `{ ids: (number|string)[] }`：必须为非空数组且去重后 ≤100（原始数组长度 >100 即 400），元素必须为有限数字或非空字符串，否则 400（`Invalid JSON body` / `ids 必须是非空数组（最多 100 个媒体 ID）`）。非法请求同样带 `no-store`。
- 匹配口径（details §5.2 / ADR-002）：
  - 媒体匹配键：`serializeMedia` 口径的 `filename`、公开 URL `url`，以及原始 `url` 字段（相对路径）；去重后做 `contains` 双/三匹配（文件名可命中 `/api/media/file/<filename>` 等相对引用与绝对 URL）。
  - 文档字段：posts/products 的 `coverUrl`、`screenshots[].url`、`contentMarkdown`、`content`（Lexical JSON 序列化后 `contains`）、`seo.ogImage`；按字段实际存在内容扫描（posts 无 screenshots、products 无 content/contentMarkdown 时自然跳过）。
  - 查询口径：posts / products 各 1 次 `payload.find({ draft: true, depth: 0, pagination: false, locale: 'zh', overrideAccess: true, req })`，覆盖草稿与已发布最新版本（与 `dashboard-stats.ts` 同口径）；media 按数值 ID 1 次 `find`（`where.id.in`）。**每次请求固定 3 次查询**（不随 ids 数量做 N+1）；本文档规模下整表读取文章/产品并在内存匹配是可接受的最佳努力做法（见 §7 限制）。
  - 输出：`{ results: [{ id, filename, referenced, refs: [{ collection:'posts'|'products', docId, title, field, snippet }], missing? }] }`。
    - `title`：文章取 `title`，产品取 `name`，回退 `slug`/id；
    - `field` 严格使用契约枚举 `coverUrl | screenshots | content | contentMarkdown | seo.ogImage`；同一文档同一字段只产生 1 条 ref（多键命中取首个）；
    - `snippet`：命中键前后各约 30 字符的上下文，压缩空白并截断 ≤120 字符，不含完整大对象/敏感信息；
    - **不存在的 id**：不使整批 404/失败，该条目返回 `{ id, filename:'', referenced:false, refs:[], missing:true }`（契约字段外的附加 `missing` 标记，用于前端/调用方区分；非数字字符串 id 不查库直接按缺失处理，避免数据库类型转换报错）。
- 只读幂等：仅 `find`，不更新任何文档；未引用素材 `referenced:false, refs:[]`。

### 1.2 服务端 `beforeDelete` 守卫评估（A-003 结论：**不添加**）
- 实测/评估后决定**不加 `Media` `beforeDelete` 守卫**，删除执行仍走标准 REST `DELETE /api/media/:id`（单条；批量按所选逐条循环调用，未使用 Payload 批量 `DELETE /api/media?where=`）：
  - 守卫需要识别「force 上下文」，但标准 REST `DELETE /api/media/:id` 与既有 `DELETE /api/media-tools/media`、批量删除都无法可靠传递自定义 force 标志（hook 无稳定参数通道，需在 query/body 自造协议），且会与测试/脚本清理（`afterAll` 删除被测试文章引用的素材）及 Payload 原生批量删除/编辑页默认删除产生兼容风险；
  - 按 details §5.2/§5.9 回退口径：**守卫降级为提示，强制删除由前端显式确认承担**（Q-001 允许显式强制删除）；引用检查定位为最佳努力提示（可能误报/漏报），不阻断未引用删除。
  - 既有 `DELETE /api/media/:id` 权限仍由 `Media.access.delete`（`Boolean(req.user)`）保护，未登录 401/403 不变；本次未改 `Media.ts`、未改 `deleteMedia` 端点。

### 1.3 删除确认弹窗 `MediaDeleteConfirm.tsx`（复用 `MediaDialogShell`）
- 打开即以 `POST /api/media-tools/references` 检查（`phase: checking` → `ready`/`error`）：检查中 `.media-delete__loading[role=status]` 文案「正在检查所选素材的引用关系…」；失败 `.media-delete__error[role=alert]` +「重试检查」/「取消」。
- 结果摘要 `[data-delete-summary]`：「共选择 N 个素材：其中 X 个被内容引用，Y 个未被引用。」；有被引用时显示 `.media-delete__warning`（含「死链」风险说明与建议先处理引用）。
- 分组展示：
  - 未被引用（默认删除）：每项 `.media-delete__item[data-delete-item][data-referenced="false"]`，勾选框 `input[data-delete-pick]` **默认勾选**、可取消以调整删除数量；
  - 被内容引用（默认不删除）：每项 `[data-referenced="true"]`，展示引用位置 `ul.media-delete__refs`（每条 `[data-ref-collection][data-ref-field]`：集合标签「文章/产品」+ 文档标题链接 `/admin/collections/{collection}/{docId}` + 字段中文标签 + 片段），勾选框默认禁用未勾选；
  - 强制确认：`input[data-force-toggle]`「我已知悉删除会造成引用死链，仍要强制删除被引用的 X 个素材」；勾选后被引用项自动选中并启用勾选框，取消勾选则全部取消；被引用未确认时无法选中/无法删除。
- 底部按钮：取消 `[data-delete-cancel]`（不删除）；确认 `[data-delete-confirm]` 文案始终为「删除 N 个」（N = 当前选中数量；无选中或执行中禁用；执行中显示「删除中…」）；**没有单独的“未引用/强制全部”双按钮**（遵循任务「确认按钮显示将删除数量（如「删除 N 个」）」口径，混合时默认 N=未引用数）。
- 删除执行：逐条 `DELETE ${apiBase}/media/:id`（同源 Cookie、`Accept: application/json`，即标准 Payload REST `deleteByID`）；错误映射：404「素材不存在或已删除」、401 登录失效、403 无权限、400 服务端原因或「删除请求无效」、其他 `{ error/message }` 或「删除失败（HTTP N）」、网络错误「网络错误，删除失败，请重试」。逐项 `.media-delete__result`（成功「已删除」/失败「删除失败：原因」），完成后 `[data-delete-result-summary][role=status]`「已删除 X 个，失败 Y 个」，底部变为 `[data-delete-done]`「完成」。
- 执行完成即回调父组件（`onDeleted`）：清空选择、`refreshWorkbench()`（`router.refresh()` + 重载来源/缺 alt 计数）、设置提示条；弹窗保留结果摘要直到「完成」/关闭（关闭时 Esc 与焦点陷阱沿用 `MediaDialogShell`/`useModalFocusTrap`，删除进行中禁用关闭）。
- 父组件提示：成功「已删除 N 个素材：名称1、名称2[ 等 N 个][，M 个删除失败]」（有失败时 `role=alert`）；全部失败「删除失败：M 个素材未删除，请查看弹窗中的原因。」（`role=alert`）。

### 1.4 工作台集成（`MediaWorkbenchView.tsx`，保留 T-001/T-002 全部能力）
- 单条删除入口：网格卡片新增 `button[data-media-delete="<id>"][aria-label="删除素材 <name>"]`「删除」（卡片底部 `.media-card__actions`）；列表视图「操作」列保留「元数据」并新增同选择器的「删除」按钮（`.media-row__action-group`）；仅 `hasCreatePermission` 渲染。
- 批量入口：`.media-workbench__bulkbar` 新增 `button[data-bulk-action="delete"]`「批量删除」（危险样式），对当前选中项打开同一确认弹窗；与「批量补全 alt」「取消选择」并存，未改变既有 T-002 DOM/行为。
- 删除当前筛选/治理结果中的素材后 `router.refresh()` 由服务端列表重新取数；若整页删空由既有空态逻辑自然显示；选中项被清空后批量条消失。
- 未改 `MediaPicker`、单条上传、图库、AI 生图、元数据编辑、`Media.ts`、`/api/media-tools/upload`、`/api/media-tools/media`（PATCH/DELETE）、`payload.config.ts`、`importMap.js`（新组件由 `MediaWorkbenchView` 直接 import，无需注册）。

### 1.5 样式（`custom.scss` 末尾 T-003 组件级段）
- 新增 `.media-workbench__btn--danger`、`.media-card__actions/.media-card__delete`、`.media-row__action-group`、`.media-dialog--delete`、`.media-delete__*`（加载/错误/摘要/警示/分组/条目/引用列表/强制确认/结果/结果摘要）、`@media (prefers-reduced-motion: reduce)` 关闭 spinner 动画与 ≤640px 微调。
- 全部沿用既有 FEAT token（`--danger*`/`--warning*`/`--success*`/`--brand-*`/`--gray-*`/`--r-*`/`--fs-*`/`--sp-*`）；危险填充按钮悬停用 `color-mix`（不新增硬编码调色板），仅沿用既有 `#fff` 白字；未改既有规则与 token 定义。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/endpoints/media-tools.ts` | 修改：新增 `checkReferences`（`POST /api/media-tools/references`）及匹配/校验辅助函数，注册到 `mediaToolsEndpoints`（其他端点未改） |
| `apps/cms/src/components/MediaDeleteConfirm.tsx` | 新增：删除前引用检查确认弹窗（检查/结果/分组勾选/强制确认/逐条 DELETE/结果与错误展示） |
| `apps/cms/src/components/MediaWorkbenchView.tsx` | 修改：卡片/行「删除」入口、批量条「批量删除」、引用检查弹窗挂载与执行后刷新/清选择/提示（保留 T-001/T-002 全部功能与 DOM） |
| `apps/cms/src/app/(payload)/custom.scss` | 修改：末尾追加 T-003 组件级样式（危险按钮/引用检查弹窗/引用列表/强制确认/结果态/响应式，全部既有 token） |
| `tests/e2e-admin/media-references.spec.ts` | 新增：API 级（401/400/no-store/引用位置含草稿与各字段/missing/只读）+ UI 级（单条未引用与被引用/取消/强制确认、批量混合与取消勾选/清选择、404 失败反馈）4 用例（desktop/laptop 双视口项目） |
| `tests/e2e-admin/README.md` | 修改：新增 spec 说明行 + T-003 端点契约/弹窗 DOM/删除执行约定 |
| `docs/features/FEAT-005/05-delivery/T-003-report.md` | 新增：本报告 |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS 文档、`apps/web`、`Media.ts`、`Posts.ts`、`Products.ts`、`payload.config.ts`、`importMap.js`、其他端点/组件/既有 spec；`apps/cms/next-env.d.ts` 被 `next dev`/`next typegen` 改写后已 `git restore`，未提交；无新增 npm 依赖；无 DB 迁移；无密钥/`.env` 改动。工作区其他未追踪/未提交改动（`.opencode/agents/lead.md`、`AGENTS.md`、`FEAT-004/**`、`FEAT-005` 设计与原型文档等）未纳入本任务提交。

## 3. TDD 红 → 绿证据

- 先写 `tests/e2e-admin/media-references.spec.ts`（4 用例，数据前缀 `e2e-t3-<stamp>`，`afterAll` 按前缀清理 posts（`?draft=true`）/products（`?draft=true`）/media 并断言三类残留均为 0）。
- **红**（实现前，`--project admin-desktop --reporter=line`）：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts media-references.spec.ts --project admin-desktop --reporter=line`
  → **4 failed / 1 passed (2.5m)**（`admin-setup` 通过）。失败原因均为暴露缺失行为：API 用例 `POST /api/media-tools/references` 未注册（404/断言失败），UI 用例等待 `button[data-media-delete="<id>"]` 超时（15s→30s，元素不存在）；`afterAll` 清理正常（前缀查询 0 残留，见服务端日志 `DELETE /api/posts/...`、`/api/products/...`、`/api/media/...` 200）。
- **实现后首跑（desktop）**：**4 passed / 1 failed (1.4m)** —— 失败为测试断言字符串笔误（期望子串 `未被引用 1 个`，实际渲染为 `1 个未被引用`），非实现缺陷；修正该断言后复跑。
- **绿（本任务目标 spec，双项目）**：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts media-references.spec.ts --project admin-desktop --project admin-laptop --reporter=line`
  → **9 passed (1.2m)**（1 setup + 4 用例 × 2 视口）。

## 4. 执行过的命令与真实结果

| 命令 | 结果 |
|---|---|
| 红测（新 spec，desktop） | **4 failed / 1 passed (2.5m)**（缺失端点/入口元素；清理正常，无残留） |
| 实现后首跑（新 spec，desktop） | 4 passed / 1 failed (1.4m)（测试断言字符串笔误，修正后转绿） |
| `media-references.spec.ts`（desktop+laptop） | **9 passed (1.2m)** |
| `pnpm --filter @site/cms typecheck` | 通过（`next typegen` + `tsc --noEmit` 无错误） |
| 影响面回归（双项目）：`media-workbench.spec.ts` + `media-bulk-upload.spec.ts` + `media-alt-batch.spec.ts` + `media-references.spec.ts`（desktop+laptop） | **25 passed (3.6m)**（1 setup + 12 用例 × 2 视口；T-001/T-002 全部通过） |
| `visual-pages.spec.ts` + `regression.spec.ts` + `tokens.spec.ts`（desktop） | **13 passed (1.9m)**（媒体页 token/无旧硬编码色、MediaPicker/上传/元数据回归、全链路与 tokens 不回归） |
| `a11y-viewport.spec.ts`（desktop+laptop） | **9 passed (1.7m)**（登录页 + 8 关键后台页 1440/1280 无横向溢出、对比度、键盘与弹层冒烟不回归） |
| `pnpm typecheck` | 通过（cms Done；web 0 errors / 0 warnings / 5 hints） |
| `pnpm build` | 通过（web + cms；`Compiled successfully`，`/admin/[[...segments]]`、`/api/[...slug]` 动态路由构建成功） |
| `pnpm test` | **82 passed, 2 skipped (1.7m)**（与既有 82 passed 基线一致） |
| `git restore -- apps/cms/next-env.d.ts` | 已还原自动改写，不提交 |
| 测试残留检查 | `apps/cms/media/` 文件数 **0**；`media-references.spec.ts` 的 `afterAll` 断言 posts/products/media `e2e-t3-` 残留均为 0（运行日志可见按前缀清理与兜底查询为空） |
| `gh run view 52883784498 --json status,conclusion,jobs`（T-002 CI 回填查询，网络恢复前） | **失败**：`Get "https://api.github.com/repos/TSamSun/Monorepo/actions/runs/52883784498...": net/http: TLS handshake timeout`（网络问题，当时未取到结论；本次回填已补查，见下） |
| `gh run list --branch main --limit 3 ...`（网络恢复前） | **失败**：`TLS handshake timeout`（未取到）；GitHub Actions 页面：https://github.com/TSamSun/Monorepo/actions |
| `git push origin main`（网络恢复前，首次尝试） | **失败（网络问题）**：`Connection reset by 20.205.243.160 port 443`（共尝试 3 次仍失败）；本地 `main` 已提交 `a1c131f`/`0f91468`、`git status -sb` 为 `## main...origin/main [ahead 2]`；未 force push、未切分支/改 remote |
| 本次重试 `git push origin main`（2026-12-31，推送回填） | 第 1 次仍 `Connection reset by 20.205.243.160 port 443`；第 2 次 **成功**：`160483c..4bcaf8d  main -> main`（一次性推送 `a1c131f`、`0f91468`、`4bcaf8d`）；推送后 `git status -sb` 为 `## main...origin/main`（已同步，无 ahead/behind） |
| `gh run list --branch main --limit 5`（推送成功后单次查询；首次 `TLS handshake timeout`，重试 3 次内成功） | head 提交 `4bcaf8d`：`CI` run `52887284009` **in_progress**、`Build & Deploy` run `52887284043` **in_progress**；T-002：`CI` run `52884071150`（`160483c`）**completed / failure**（21m9s）、`CI` run `52883784498`（`0675776`）**completed / success**（19m56s）、`Build & Deploy` run `52883784382` completed / success（5m1s）；T-001 run 未在本次前 5 条内（此前已 success） |
| `gh run view 52887284009 --json status,conclusion,jobs`（T-003 代码+报告提交 `4bcaf8d` 的 CI run） | `status: in_progress`、`conclusion: ""`；job `Typecheck & Build`（`verify`）in_progress（停在 `Setup Node.js`）、`Admin E2E (Playwright)`（`admin-e2e`）in_progress（停在 `Setup Node.js`）；按纪律未等待/未轮询，链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284009 |
| `gh run view 52887284043 --json status,conclusion,jobs`（`Build & Deploy`） | `status: in_progress`、`conclusion: ""`；job `Deploy to Ubuntu Server` in_progress（`Upload source to server`）；链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284043 |
| `gh run view 52883784498 --json status,conclusion,jobs`（T-002 首次及代码 CI run，本次回填） | **completed / success**（19m56s）；`Typecheck & Build` success（`Typecheck`/`Build web & cms`/`Validate docker compose config` 全 success）、`Admin E2E (Playwright)` success（`Run admin E2E` 02:26:55 success）；链接：https://github.com/TSamSun/Monorepo/actions/runs/52883784498 |
| `gh run view 52884071150 --json status,conclusion,jobs` + `--log-failed`（T-002 最新 run，`160483c` 更新报告提交） | **completed / failure**（21m9s）；`Typecheck & Build` success；`Admin E2E (Playwright)` **failure**（步骤 `Run admin E2E` failure，02:30:25）；日志：`1 failed / 118 passed (20.1m)`，失败用例 `[admin-desktop] > tests/e2e-admin/list-status.spec.ts:283`「文章/产品列表状态筛选与徽标（AC-004）> 文章列表：搜索命中…」，`expect(table).toContainText(postPublishedTitles[0])` 30s 超时（期望 `e2e-list-myaxl01y-ndvq 已发布文章 01`，`.collection-list__tables table` 文本为 `…11`/`…10` 等行，日志截断），并伴随 webserver `uncaughtException: terminating connection due to administrator command` 日志；该提交仅为报告文档改动（未改代码/测试），失败 spec 为既有 `list-status.spec.ts`（非 FEAT-005 相关）；链接：https://github.com/TSamSun/Monorepo/actions/runs/52884071150 |
| `git status -sb`（回填提交前） | `## main...origin/main`（已同步）；工作区他任务未提交改动（`.opencode/agents/lead.md`、`AGENTS.md`、`.opencode/agents/researcher.md`、`.opencode/commands/research.md`、`.opencode/skills/content-research/`、`docs/features/FEAT-004/`、`docs/features/FEAT-005/{00-intake,02-prototype,03-design,STATUS.md}`、`prototypes/FEAT-004|005/`）未暂存、未纳入本任务提交 |

> 未运行：全量 `pnpm test:admin`（按测试纪律留给 T-010 一次执行）；无关 spec（`dashboard`/`sidebar`/`identity`/`edit`/`list-status`/`list-header-toolbar`/`navigation` 等）未改动其覆盖模块，未运行。Next dev 本次各轮未出现 RSC `enqueueModel` 异常。

## 5. 偏差与范围说明

- **未加 `beforeDelete` 守卫（A-003 结论，方案允许的回退口径）**：见 §1.2；标准删除/批量删除/测试清理保持兼容，强制删除由弹窗显式确认承担。已写入 README 约定。
- **确认弹窗形态与原型差异（方案内微调）**：原型为「删除未引用的 Y 个」+「强制删除全部 N 个」双按钮；本实现按任务说明「确认按钮显示将删除数量（如「删除 N 个」）」与「默认只删未引用」采用单一确认按钮 + 每项勾选：未引用默认勾选（可取消勾选调整数量）、被引用需先勾选 `data-force-toggle` 才可选；按钮始终显示 `删除 N 个`。混合场景默认点击仅删未引用；强制删除需显式勾选并确认。
- **弹窗关闭时机**：执行完成立即清选择、刷新工作台与设置提示条，弹窗保留结果摘要与逐项失败原因，需点「完成」/关闭才消失（以便展示部分失败原因并避免失败项无从查看）；与任务文字「执行删除后…关闭弹窗」略有差异，交互结果与测试一致。
- **不存在的媒体 id**：端点返回 `missing:true` 附加字段（`referenced:false, refs:[]`），非数字字符串 id 不查库直接按缺失返回，避免 500；`afterAll`/前端删除该 id 时仍按 404 展示「素材不存在或已删除」。契约未定义的该边界已在 §1.1 记录。
- **批量删除执行方式**：按选中项逐条 `DELETE /api/media/:id`（标准 REST `deleteByID`），未使用 Payload 批量 `DELETE /api/media?where=`（需传递 id 条件且错误粒度为请求级；逐条可获得单条 404/403 原因并支持部分失败反馈）。
- **引用匹配为文本最佳努力**：posts 的 `content` 以 Lexical JSON 序列化匹配、products 的 `description`（richText）不在 details §5.2 列出的字段内故不匹配；同名/子串可能误报；URL 编码/变体可能漏报（R-3）。
- **是否超出方案范围：无**。未新增依赖/字段/迁移/权限模型，未改其他集合/端点/组件/既有 spec，未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS。

## 6. 提交、推送与 CI

- 代码/测试/README 提交：`a1c131f` — `feat(FEAT-005): add media delete reference check [T-003]`（仅 6 个本任务文件：`endpoints/media-tools.ts`、`components/MediaDeleteConfirm.tsx`、`components/MediaWorkbenchView.tsx`、`custom.scss`、`tests/e2e-admin/media-references.spec.ts`、`tests/e2e-admin/README.md`；不含 `next-env.d.ts` 及工作区无关改动）。
- 报告提交：`0f91468` — `docs(FEAT-005): add T-003 delivery report [T-003]`。
- 推送：**已完成（2026-12-31 重试成功）**。此前 3 次 `git push origin main` 均因 `Connection reset by 20.205.243.160 port 443`（`fatal: Could not read from remote repository`）失败；本次重试第 1 次仍 `Connection reset`，第 2 次成功：`160483c..4bcaf8d  main -> main`，一次性推送 `a1c131f`（代码）、`0f91468`（报告）、`4bcaf8d`（报告推送状态更新）。推送后 `git status -sb` 为 `## main...origin/main`（已同步，无 ahead/behind）；未 force push、未切分支、未改 remote/config。工作区另有他任务未提交改动（`.opencode/agents/lead.md`、`AGENTS.md`、`.opencode/agents/researcher.md`、`.opencode/commands/research.md`、`.opencode/skills/content-research/`、`docs/features/FEAT-004/`、`docs/features/FEAT-005/{00-intake,02-prototype,03-design,STATUS.md}`、`prototypes/FEAT-004|005/`），未纳入本任务提交。
- **T-003 CI**（推送成功后单次查询 `gh run list --branch main --limit 5`，首次 `TLS handshake timeout`，重试后取到；按纪律未轮询/未等待）：三提交一次性推送，因此线上只有 head 提交 `4bcaf8d` 触发的 run（`a1c131f`/`0f91468` 无独立 run，代码即包含在该 run 中）：
  - `CI` run `52887284009`（head `4bcaf8d`，含 `a1c131f` 全部 T-003 代码与测试）：查询时刻 `status: in_progress`、`conclusion: ""`；jobs：`Typecheck & Build`（`verify`）in_progress（停在 `Setup Node.js`）、`Admin E2E (Playwright)`（`admin-e2e`）in_progress（停在 `Setup Node.js`）。**结论待查**。链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284009
  - `Build & Deploy` run `52887284043`（head `4bcaf8d`）：查询时刻 `in_progress`（`Deploy to Ubuntu Server` / `Upload source to server`）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284043
- **T-002 CI 结论（本次回填）**：
  - `CI` run `52883784498`（head `0675776`，`docs(FEAT-005): add T-002 delivery report [T-002]`，含 `95d5a28` 代码）：**completed / success**（19m56s）；`Typecheck & Build` success、`Admin E2E (Playwright)` success（`Run admin E2E` 02:26:55 success）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52883784498
  - `Build & Deploy` run `52883784382`（head `0675776`）：completed / success（5m1s）。
  - `CI` run `52884071150`（head `160483c`，`docs(FEAT-005): update T-002 report with CI results [T-002]`，纯文档提交）：**completed / failure**（21m9s）。`Typecheck & Build` success；`Admin E2E (Playwright)` failure（步骤 `Run admin E2E`，`1 failed / 118 passed (20.1m)`），唯一失败用例 `[admin-desktop] > tests/e2e-admin/list-status.spec.ts:283`「文章/产品列表状态筛选与徽标（AC-004）> 文章列表：搜索命中…」，`expect(table).toContainText(postPublishedTitles[0])` 30s 超时（期望 `e2e-list-myaxl01y-ndvq 已发布文章 01`，表格文本为 `…11`/`…10` 等行）；日志另有 webserver `uncaughtException: terminating connection due to administrator command`。该提交未改代码/测试，失败 spec 为既有 `list-status.spec.ts`（不属 FEAT-005 改动范围），需 lead 决定是否回 `/build` 复跑确认偶发/既有问题。链接：https://github.com/TSamSun/Monorepo/actions/runs/52884071150
- 本报告本轮回填提交：`docs(FEAT-005): backfill T-002/T-003 CI results [T-003]`（仅暂存本报告与 `T-002-report.md`，提交后 `git push origin main` 推送；短哈希见本轮交付汇报与 `git log`）。

## 7. 已知限制与后续建议

- **推送已完成；T-003 CI 结论待回填**：`a1c131f`/`0f91468`/`4bcaf8d` 已成功推送（`160483c..4bcaf8d`）。T-003 的 `CI` run `52887284009` 与 `Build & Deploy` run `52887284043`（head `4bcaf8d`，含 `a1c131f` 代码）在查询时刻均为 `in_progress`，按纪律未轮询等待；lead 可稍后单次执行 `gh run view 52887284009 --json status,conclusion,jobs` 回填结论，若任一 job 失败则按日志回到 `/build` 修复（本报告提交 `docs(FEAT-005): backfill T-002/T-003 CI results [T-003]` 会再触发一次 head 提交 run，可一并以最新 run 为准）。
- **T-002 最新 run 失败（既有 `list-status.spec.ts` 偶发/数据相关）**：`CI` run `52884071150`（head `160483c`，纯文档提交）`Admin E2E (Playwright)` 失败 1 例（`list-status.spec.ts:298` 搜索命中断言超时，118 passed），非 FEAT-005 改动模块；`CI` run `52883784498`（head `0675776`，含 T-002 代码 `95d5a28`）为 **success**。是否为 CI 偶发或既有用例在数据累积下的缺陷，由 lead 决定是否回 `/build`（或 `/bug`）复跑/修复。
- **引用检查性能（生产量级）**：每次请求读取全部 posts/products（含 Lexical 正文）并在内存匹配，固定 3 次查询、无 N+1；当前文章/产品数量小可接受。若生产数据量增大，建议改为先对候选文档做数据库 `contains` 预筛（`coverUrl`/`contentMarkdown`/`seo.ogImage` 等文本列）或加短 TTL 缓存（只读、no-store 现状）；T-010 或后续性能评估可关注。
- **匹配完整性**：仅覆盖 details §5.2 字段；产品 `description` richText、文章封面替代文本等不匹配；引用文档内容不因删除媒体而修改（死链风险由强制确认提示），与 Q-001 一致。
- **无服务端删除守卫**：绕过本弹窗直接调用 `DELETE /api/media/:id`（如编辑页默认删除按钮）不会被引用检查拦截；若后续要求服务端强制守卫，需在 `/design` 重新定义 force 协议（如自定义删除端点或 query 标志）并评估对批量删除/测试清理/原生编辑页的影响。
- **批量删除为串行逐条**：大数量批量删除耗时随数量线性增长、无进度条；弹窗仅显示当前结果。可后续一次批量端点/并发优化（非本期范围）。
- **失败重试**：执行后失败项保留在弹窗结果中但未提供「重试失败项」按钮，需关闭后重新选择/重新触发检查；部分成功场景已清空选择并刷新列表。
- **UI 可访问性/视口覆盖**：删除弹窗复用 `MediaDialogShell` 的焦点陷阱/Esc/portal 与 `role=dialog aria-modal`；`a11y-viewport.spec.ts` 未专门打开该弹窗检查对比度/键盘（弹窗内对比度按既有 token 设计）；新 spec 在 desktop/laptop 双视口运行但未单独断言弹窗内无横向溢出（640px 响应式已写样式未自动化覆盖）。
- **T-010 回归**：收尾任务需运行全量 `pnpm test:admin` 一次，确认既有套件（含 `media-*` 四份 spec）全绿，并复核无 `e2e-t3-` 残留（本 spec `afterAll` 已断言）。
