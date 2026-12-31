# T-007 交付报告：编辑页版本历史 UI（列表 / 查看差异 / 恢复）

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）
- 任务：T-007（规模 L，依赖无，顺序在 T-006 后）
- 覆盖 AC：**AC-004（编辑页体验增强——版本历史部分）**；T-008（未保存离开拦截）不在本任务范围
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2 / §3.1 / §3.2 / §4 T-007 / §5、`03-design/details.md` §1.4 / §2 / §4 / §5.4 / §6、`02-prototype/` 与 `prototypes/FEAT-005/`（已确认原型）、`00-intake/intake-sheet.md` AC-004、Payload 3.93 本地源码核实（访问 2026-12-31）

---

## 1. 实现摘要

### 1.1 入口位置（文章 + 产品编辑页均可见可操作）
- 新增 `components/VersionHistoryEntry.tsx`（按钮文案「版本历史」，带时钟图标与 `aria-haspopup="dialog"`，`data-vh-entry="doc-controls" | "immersive"`）。
- **产品编辑页**：`Products.ts` 增加 `admin.components.edit.beforeDocumentControls` 注册 `/components/VersionHistoryEntry#VersionHistoryEntry`（渲染于 `.doc-controls__controls`，在保存/发布按钮之前，不覆盖原生按钮）。
- **文章编辑页**：文章新建/编辑默认进入沉浸写作全屏覆盖层（底层标准表单被隐藏），因此：
  - `Posts.ts` 的 `edit.beforeDocumentControls` 在既有 `ImmersiveWritingLauncher` 后追加注册 `VersionHistoryEntry`（与既有组件共存，保留标准表单槽位）；
  - `components/ImmersiveWriting.tsx` 做**最小改动**：在 `.immersive-topbar__actions` 首部挂载 `<VersionHistoryEntry entrySource="immersive" />`（不改编辑器/保存逻辑）；文章沉浸写作界面入口可见可点（`[data-vh-entry="immersive"]`）。
- 入口组件常驻但不订阅表单数据；抽屉打开时才在 `VersionHistoryDrawer` 内订阅 `useAllFormFields`/`useForm`/`useFormModified` 并取当前编辑内容（含未保存修改）——避免沉浸写作每键全量 reduce/unflatten 的性能开销（实现期发现该开销会放大既有 Milkdown 输入同步时序，见 §4 回归说明）。

### 1.2 版本 API 核实结果与请求细节（Payload 3.93 本地源码）
复用原生 REST，无自定义端点；**未改字段/校验/hooks/access/drafts/`versions.maxPerDoc: 20`**；无 DB 迁移。
- **列表**：`GET /api/{posts|products}/versions?where[parent][equals]=<docId>&sort=-updatedAt&limit=20&depth=0`
  - 来源：`payload/dist/collections/endpoints/index.js`（`GET /versions` → `findVersionsHandler` → `findVersionsOperation`），返回 `{ docs: [{ id, parent, version: {...字段含 _status}, createdAt, updatedAt, latest }], totalDocs, ... }`；
  - 权限：`access.readVersions`（`findVersions.js` → `executeAccess` 回落 `req.user`），未登录 403（实测匿名 GET 403）；登录管理员可读；
  - **排序口径偏差（已记录）**：details §1.4 示例为 `sort=-createdAt`；核实 `restoreVersion` 保存新版本时 `createdAt` 取快照文档旧值（`payload/dist/versions/saveVersion.js`：`createdAt: operation === 'restoreVersion' ? versionData.createdAt : now`），按 `-createdAt` 会把恢复生成的版本排到较旧位置；因此列表统一请求 `sort=-updatedAt`（`updatedAt` 为该版本保存时间，恢复时为 `now`），客户端再按 `updatedAt`/`createdAt`/`id` 稳定排序；`limit=20` 与 `maxPerDoc: 20` 对应；客户端过滤 `snapshot === true`（与原生 Versions 视图一致，当前数据不会产生此类记录）。
- **单版本快照**：`GET /api/{slug}/versions/:versionId?depth=0`（`findVersionByIDHandler` → `findVersionByIDOperation`，返回 `{ id, parent, version: {...}, ... }`）；差异弹窗打开时读取（加载/失败重试状态）。
- **恢复**：`POST /api/{slug}/versions/:versionId?draft=false&depth=0`（`restoreVersionHandler` → `restoreVersionOperation`；响应为恢复后的文档 + `message`）；权限 `access.update`（未登录 403，实测）；
  - 语义已实测：生成**新版本**（历史不丢，`maxPerDoc: 20` 保留），`draft=false` 时文档内容与 `_status` 以该版本快照为准；`draft=true` 仅恢复为草稿（本 UI 采用 `draft=false`，与 Payload 原生版本视图默认「恢复此版本」行为一致）。

### 1.3 版本历史抽屉（`VersionHistoryDrawer.tsx`）
- portal 至 `document.body`，复用 `components/modal-focus.ts` 的 `useModalFocusTrap`（焦点锁定/循环、Esc 关闭、关闭归还焦点到入口）；z-index 100030（高于沉浸写作覆盖层 99990）；`custom.scss` 的 `body.immersive-writing-open > :not(...)` 隐藏白名单追加 `:not(.vh-overlay):not(.vh-toast)`，保证文章沉浸写作打开时抽屉与恢复提示仍可见。
- 内容：标题/集合与文档信息、提示「最多保留 20 个版本记录（`versions.maxPerDoc: 20`）；恢复任意版本会生成一条新的版本记录，历史记录不会丢失。」；「当前」编辑内容卡（标题/名称、Slug、草稿/已发布徽标、未保存更改标记）；历史版本列表（vN 版本号、标题/名称、状态徽标、本地时间 `YYYY-MM-DD HH:mm`、最新保存标记、Slug/发布时间、查看差异/恢复按钮）。
- 状态：加载、错误（`role="alert"`，脱敏固定文案 + HTTP 状态，不回显服务端原始 message；重试按钮）、空态（新建未保存：「新建文档保存后才会生成版本记录」，且**不发起列表请求**；已保存但无版本：「暂无版本历史记录」）；底部刷新列表/关闭；点击遮罩或 Esc 关闭；抽屉不离开编辑上下文。
- 只读：`canUpdate = Boolean(docPermissions?.update) || Boolean(hasSavePermission)`，为假时隐藏「恢复」（抽屉与差异弹窗）；现状无角色模型（管理员均可更新），未改权限模型；匿名 API 403 已测。

### 1.4 查看差异与正文快照（`VersionDiffModal.tsx`）
- 叠加弹层（z-index 100040，抽屉保留在下方）：关闭差异（「返回版本列表」或右上角关闭）回到抽屉；恢复确认弹窗打开时差异弹层焦点陷阱暂停。
- 字段级差异（Q-005 粒度）：左列当前编辑内容（含未保存修改）、右列该版本快照，`data-diff-changed` 标注并高亮变化行；全部一致时显示「无字段差异」；空值显示「（空）」；只读展示不改数据。
  - 文章字段：标题、Slug、摘要、正文格式、状态、发布时间、标签、封面图 URL、SEO 标题、SEO 描述；
  - 产品字段：产品名称、Slug、摘要、状态、发布时间、标签、封面图 URL、下载链接 URL、下载按钮文案、核心功能、产品截图、演示视频 URL。
- 正文快照：文章优先展示 `contentMarkdown` Markdown 原文（`.vh-snapshot` 可滚动 pre），否则 `content` Lexical 纯文本摘要（`extractLexicalArticle`，不渲染富文本避免风险）；产品展示 `description` Lexical 纯文本摘要；无内容给出友好空提示（文章「该版本没有正文内容。」/ 产品「该版本没有详细介绍内容。」）。

### 1.5 恢复流程与自动保存协调
- 点击「恢复」/「恢复此版本」→ 确认弹窗（`aria-label="确认恢复版本"`，默认聚焦「取消」）：说明恢复为 vN 快照（含状态）、**恢复会生成一条新的版本记录，历史版本不会丢失**、编辑器中尚未保存的修改将被覆盖；取消不改内容；恢复中按钮禁用并显示「恢复中…」；失败显示脱敏错误（可重试/取消）。
- 确认 → `POST /api/{slug}/versions/:id?draft=false&depth=0` → 成功后写 sessionStorage 一次性提示并 `window.location.reload()`，编辑页重新加载显示恢复后的内容（产品标准表单字段 / 文章沉浸写作标题与正文）；入口读取提示后以 `.vh-toast[role="status"]`（portal 至 body）展示「已恢复为 vN 快照，并生成新的版本记录（历史版本保留）。」；重新打开抽屉列表已刷新（新版本 +1，旧历史全部保留）。
- **与沉浸写作自动保存协调**：`version-history-utils.ts` 暴露模块级标记 `beginVersionRestore/endVersionRestore/isVersionRestorePending`；执行恢复请求前置位，沉浸写作自动保存定时器回调与 `Ctrl+S` 在该标记为真时暂停（失败时复位，后续编辑重新触发）；成功即 reload。避免旧未保存编辑内容在恢复落库后被自动保存覆盖。通用未保存离开拦截由 **T-008** 承接（本任务未实现）。

### 1.6 样式（`custom.scss`）
- 追加组件级段 `.version-history-trigger*`、`.vh-*`（抽屉/当前卡/状态/列表/按钮/差异/快照/确认/Toast），全部沿用既有 FEAT token（`--brand-*` / `--gray-*` / 状态色 / 圆角阴影），不新增 token；响应式（≤768px / ≤480px）；`prefers-reduced-motion` 下关闭 spinner 动画；`focus-visible` 使用 `--accessibility-outline`。
- 调整既有 `body.immersive-writing-open` 隐藏规则白名单（仅追加 `:not(.vh-overlay):not(.vh-toast)`，见 §1.3）。

---

## 2. 变更文件清单

| 类型 | 文件 | 说明 |
|---|---|---|
| 新增 | `apps/cms/src/components/VersionHistoryEntry.tsx` | 版本历史入口按钮 + 一次性恢复提示 Toast（portal） |
| 新增 | `apps/cms/src/components/VersionHistoryDrawer.tsx` | 抽屉列表（当前内容/历史版本/加载/错误重试/空态）、查看差异与恢复确认弹层、恢复请求与 reload |
| 新增 | `apps/cms/src/components/VersionDiffModal.tsx` | 版本快照读取、字段级差异、正文快照（只读） |
| 新增 | `apps/cms/src/components/version-history-utils.ts` | 类型/字段定义/差异格式化/快照构建/REST helper/脱敏错误/恢复中标记 |
| 修改 | `apps/cms/src/collections/Posts.ts` | `edit.beforeDocumentControls` 追加注册 `VersionHistoryEntry`（与 `ImmersiveWritingLauncher` 共存） |
| 修改 | `apps/cms/src/collections/Products.ts` | 新增 `admin.components.edit.beforeDocumentControls` 注册 `VersionHistoryEntry` |
| 修改 | `apps/cms/src/components/ImmersiveWriting.tsx` | topbar 挂载版本历史入口；自动保存定时器与 Ctrl+S 尊重 `isVersionRestorePending()`（最小改动） |
| 修改 | `apps/cms/src/app/(payload)/custom.scss` | 版本历史入口/抽屉/差异/确认/Toast 样式；沉浸写作隐藏白名单放行 `.vh-*` |
| 修改 | `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm --filter @site/cms generate:importmap` 再生（新增 `VersionHistoryEntry` 映射） |
| 新增 | `tests/e2e-admin/version-history.spec.ts` | 3 个用例 × 双视口（产品完整流程/错误重试+新建提示/文章沉浸写作完整流程+新建提示+匿名拒绝） |
| 修改 | `tests/e2e-admin/README.md` | 新增 spec 说明行与「FEAT-005 T-007 版本历史约定」（DOM/API/恢复语义/只读/性能约定） |
| 新增 | `docs/features/FEAT-005/05-delivery/T-007-report.md` | 本报告 |

未新增 npm 依赖、无 DB 迁移、未改其他 `apps/` 文件与受保护配置/文档；`apps/cms/next-env.d.ts` 被 Next 改写已 `git restore` 不提交。

---

## 3. TDD 红 → 绿证据

### 红（实现前）
- 先写 `tests/e2e-admin/version-history.spec.ts`，执行：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts version-history.spec.ts --project admin-desktop --grep "列表 / 查看差异"`
- 实际失败（按预期）：`expect(locator).toHaveCount(expected) failed — Locator: locator('[data-vh-entry="doc-controls"]:visible'), Expected: 1, Received: 0, Timeout: 120000ms`（等待版本历史入口按钮不存在；1 failed，数据清理正常执行）。失败原因 = 入口/抽屉/差异/恢复 UI 尚未实现。

### 绿（实现后）
- 迭代说明：首次实现后 4/5（desktop）通过，仅「列表加载失败错误重试」用例失败——经 trace 定位：Next dev React StrictMode 双次 effect 导致首次 mock 500 请求被 abort/重试，测试 mock 只拦截一次（`times:1`/单次消费）不够；改为错误持续 mock 直到点击重试后正常（错误态/重试 UI 本身无缺陷）。
- 另在回归阶段发现 `regression.spec.ts` 沉浸写作输入仅同步了部分正文（`contentMarkdown` 为 `# e2e-\n`）——定位为入口常驻订阅 `useAllFormFields` + 每键 `getData()` reduce/unflatten 放大了既有 Milkdown 输入同步时序；将表单订阅移入抽屉（仅打开时订阅）后回归通过。
- 最终双项目运行：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts version-history.spec.ts --project admin-desktop --project admin-laptop --reporter=line`
  → **9 passed (1.2m)**（admin-setup 1 + 3 用例 × 2 视口；含桌面 1440×900 与 1280×800）。

---

## 4. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts version-history.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **9 passed (1.2m)**（优化后复跑；优化前同口径亦 9 passed） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts edit.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **9 passed (1.2m)**（产品 tabs/保存/发布/校验、文章底层 tabs/预览、沉浸写作自动打开/保存/发布/再次编辑、预览令牌均不回归） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts tokens.spec.ts saved-views.spec.ts regression.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | 20 passed / 1 failed（失败为 `regression.spec.ts` 沉浸写作输入部分同步：`contentMarkdown` 为 `# e2e-`，见 §3；`tokens.spec.ts`、`saved-views.spec.ts` 全部通过） |
| 优化后复跑 `regression.spec.ts` 双项目 | **5 passed (1.1m)**（2 用例 × 2 视口 + setup；全链路回归恢复通过） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts a11y-viewport.spec.ts list-status.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **17 passed (2.0m)**（a11y 双视口 8 + list-status 双视口 8 + setup；无横向溢出、对比度、键盘、弹层冒烟不回归） |
| `pnpm typecheck` | 通过（`packages/shared`、`apps/cms`、`apps/web`；astro 仅 5 hints 0 errors） |
| `pnpm build` | 通过（`@site/web` astro build + `@site/cms` next build 编译/TS/静态生成成功） |
| `pnpm test`（前台 E2E） | **82 passed / 2 skipped**（与 82 passed 基线一致） |
| 测试库残留检查 | 直连 `tests/.output/pgdata`（嵌入式 PG 5433）查询：`posts`/`products` 中 `slug like 'e2e-t7-%'` → 0 行；`media` 中 `original_name/filename like 'e2e-t7-%'` → 0 行；`_posts_v` 与 `_products_v`（版本表）count = 0（版本随父文档删除，无残留） |
| `git restore -- apps/cms/next-env.d.ts` | 已恢复，未提交 |

- 本任务未运行全量 `pnpm test:admin`（按纪律留 T-010 一次；本任务只跑受影响 spec + 目标 spec）。
- 未出现 Next dev RSC 瞬时异常（`chunk.reason.enqueueModel`）导致的本任务失败。

---

## 5. 偏差、范围与与方案/原型差异

- **排序字段偏差**：details §1.4 示例 `sort=-createdAt` → 实际使用 `sort=-updatedAt` + 客户端稳定排序（原因见 §1.2：`restoreVersion` 新版本 `createdAt` 取快照旧值）；已写入 README 约定与本报告。
- **入口注册**：除 plan/任务允许的 `edit.beforeDocumentControls` 外，因文章默认进入沉浸写作覆盖层，最小改动 `ImmersiveWriting.tsx`（topbar 挂载入口 + 恢复中暂停自动保存/Ctrl+S），已在本报告与 README 说明。
- **样式白名单**：`custom.scss` 既有 `body.immersive-writing-open > :not(...)` 隐藏规则追加 `.vh-overlay`/`.vh-toast` 放行（不改其他选择器，tokens/a11y/regression 回归通过）。
- **恢复后刷新方式**：采用 `window.location.reload()` + sessionStorage 一次性 Toast（原型为页内回填 + Toast；实现选择最可靠的表单/沉浸写作状态同步方式，功能等价：编辑页显示恢复后的内容、版本列表刷新、历史保留）。
- **性能协调**：表单数据订阅仅在抽屉打开时挂载；恢复请求期间暂停沉浸写作自动保存与 Ctrl+S（避免旧内容覆盖恢复结果）。T-008 的通用未保存离开拦截未实现（按任务边界）。
- **原型只读角色**：原型只读为演示概念；现状无角色模型，按 `docPermissions.update`/`hasSavePermission` 条件隐藏「恢复」，未改权限模型。
- **是否超出方案范围**：**无**（无新端点、无新依赖、无 DB 迁移、未改字段/校验/hooks/access/`maxPerDoc`；未纳入 P2-6）。

---

## 6. 提交、推送与 CI 状态

- 代码/测试/README 提交：`ace8fe8` — `feat(FEAT-005): add editor version history drawer and restore [T-007]`（11 files changed, 2677 insertions(+), 3 deletions(-)；含 4 个新组件/utils、`version-history.spec.ts`、README、Posts/Products/ImmersiveWriting/custom.scss/importMap）
- 推送：**成功** `git push origin main`（`f918930..ace8fe8 main -> main`）
- CI（push 后查询）：`gh run list --commit ace8fe8` 初期返回空（查询时点切换/索引延迟），随后 `gh run list --branch main --limit 100 --json ...` 与 `gh run view 52902220300 --json status,conclusion,jobs,url` 查到：
  - `CI` run **`52902220300`**（headSha `ace8fe8`，2026-12-31T04:34:14Z，completed **failure**，≈8s）：jobs `Admin E2E (Playwright)`、`Typecheck & Build` 均 `failure` 且 `steps: []`（启动即失败，与此前 T-004～T-006 相同的 GitHub 账号计费/额度阻塞，**非代码失败**）；job 链接 `.../runs/52902220300/job/163779461816`、`.../job/163779462055`
  - `Build & Deploy` run **`52902220308`**（同 headSha）**failure**（同为计费/额度启动失败）
  - 同 headSha 的 `Progress Dashboard` run `52923953933` failure（非本任务 CI）
  - 后续仓库提交（FEAT-006+，晚于本提交）的 CI 已恢复 success（如 `03b8b38` 的 CI run `52942684573` success ≈9m44s、`Build & Deploy` `52942684651` success），说明平台后续恢复；本提交 `ace8fe8` 本身没有成功的 CI 运行记录，建议 T-010 收尾时在恢复后的 CI 上重跑全量 `admin-e2e` 并回填（本任务按纪律未轮询/watch，也未强推）。
- 报告提交：`docs(FEAT-005): add T-007 delivery report [T-007]` → 见 §8 回填（本报告提交后 push）
- **T-006 CI 回填**（本次查询）：`gh run list --branch main --limit 3` 显示 `52897652303`（`feat(FEAT-005): localize bulk publish confirmation…`）与 `52897759868`（T-006 报告提交）均 `failure`，`Build & Deploy` `52897652298` `failure`；`gh run view 52897652303 --json status,conclusion,jobs` → 两 job（`Admin E2E (Playwright)`、`Typecheck & Build`）均 `failure`、`steps: []`（启动即失败，GitHub 账号计费/额度阻塞，非代码失败），需恢复 Billing & plans 后重跑回填。
- **说明（提交历史上下文）**：本次恢复执行收尾时，本地/远端 `main` 已在本提交 `ace8fe8` 之后推进了 FEAT-006/007/008 的后续提交（`ace8fe8` 仍为 `HEAD` 祖先，本任务文件存在且未被回滚）；本次仅在当前 `main` 上追加本报告提交并 push，未改动其他特性文件、未执行 pull/rebase/force push。工作区中非本任务的未提交改动（`.opencode/`、`AGENTS.md` 等）保持未暂存、未提交。

---

## 7. 已知限制与后续建议

- **T-008 衔接**：本任务只做恢复前暂停自动保存与 reload；通用「未保存离开拦截」（`useFormModified` + `beforeunload` + 站内锚点点击捕获 + 恢复后清脏不误拦）由 T-008 实现；T-008 可复用 `version-history-utils.isVersionRestorePending` 或改为共享 dirty 状态，注意抽屉/差异/确认弹层打开时与离开守卫的焦点/弹层协调（本任务弹层共用 `modal-focus.ts`，层叠 z-index 100030/100040/100050，Toast 100060）。
- **差异口径**：字段级对比（非逐字符 diff）；Lexical 正文展示为纯文本摘要（不做富文本渲染）；产品截图/核心功能以文本形式对比；`saved` 未保存内容与版本并排对比时当前列为本地表单值。
- **恢复语义**：`draft=false` 恢复会同时恢复该版本快照的 `_status`（草稿/已发布）；如需「恢复为草稿」后续可在确认弹层增加选项（当前范围未含，与原生默认行为一致）。
- **版本上限**：`maxPerDoc: 20` 保持；列表 `limit=20` 与之一致；数量超过 20 时由 Payload 淘汰最旧版本（既有行为）。
- **排序**：`-updatedAt` + 客户端稳定排序（依赖版本记录 `updatedAt` 为保存时间；已由 restoreVersion 语义验证）。
- **只读隐藏**：现状无角色模型，只读路径仅实现条件隐藏与匿名 API 403；若未来引入只读角色，需要补充真实权限 E2E。
- **测试数据**：cleanup 后 `_posts_v`/`_products_v` 为 0、`posts/products/media` 无 `e2e-t7-` 残留；测试中观察 `tests/.output` 下 trace/截图均为 gitignored。
- **后续**：T-009（Dashboard 内容日历）、T-010（全量回归一次 + 前台 `pnpm test` + typecheck/build + CI 回填）。

---

## 8. 回填区（提交/推送/CI 完成后填写）

- 代码提交：`ace8fe8`（`feat(FEAT-005): add editor version history drawer and restore [T-007]`）
- 代码推送：成功（`f918930..ace8fe8 main -> main`）
- 代码 CI：`CI` run `52902220300` failure（jobs `Admin E2E (Playwright)` / `Typecheck & Build`，`steps: []`，GitHub 计费/额度启动失败，非代码失败）；`Build & Deploy` run `52902220308` failure；后续 FEAT-006+ 提交 CI 已恢复 success（`52942684573`/`52942684651`），本提交待后续重跑
- 报告提交：`a58e83f`（`docs(FEAT-005): add T-007 delivery report [T-007]`），基于当时 `main`（`7055b0b`，已包含 FEAT-006/007/008 后续提交）追加
- 报告推送：成功（`7055b0b..a58e83f main -> main`）
- 报告 CI：`gh run list --commit a58e83f` 返回 `[]`（未创建 run）；当时 `main` 已包含后续 FEAT-007 的 CI 触发门控（`paths-ignore`/docs-only 不触发 CI，workflow 见 `48a7a38`），纯文档提交不触发 `CI`/`Build & Deploy`，属预期；本次 `gh run list --branch main --limit 5` 最新成功 run 为 FEAT-006 的 `52942684573`/`52942684651`。
- 本报告回填提交：`docs(FEAT-005): backfill T-007 report commit and CI status [T-007]`（仅更新本报告 §8）。
