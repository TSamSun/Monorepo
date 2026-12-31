# T-008 交付报告：未保存离开拦截（与沉浸写作 / 抽屉 / 版本恢复协调）

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）
- 任务：T-008（规模 L，依赖 T-007）
- 覆盖 AC：**AC-004（编辑页体验增强——未保存离开拦截部分）**
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2 / §3.1 / §4 T-008 / §5 R-2、`03-design/details.md` §4 AC-004 / §5.5 ADR-005 / Q-006 / §8 A-005、`02-prototype/interaction-spec.md`（未保存离开拦截）、`prototypes/FEAT-005/`（已确认原型）、Payload 3.93 本地源码核实（`useFormModified` / `useForm` / `LeaveWithoutSaving` / `usePreventLeave` / `SaveDraftButton` / `Form.submit` / `Submit` 错误处理，访问 2026-12-31）

---

## 1. 实现摘要

### 1.1 dirty 判定与守卫生命周期
- `UnsavedLeaveGuard.tsx` 经 `Posts.ts` / `Products.ts` 的 `admin.components.edit.beforeDocumentControls` 注册（与 `ImmersiveWritingLauncher`、`VersionHistoryEntry` 共存，不覆盖既有组件；未改字段/校验/hooks/access/drafts/maxPerDoc）。
- dirty 判定使用 `useFormModified()`（标准表单与文章沉浸写作覆盖层共用同一 Payload form 状态）；守卫仅在 dirty 时启用点击拦截与 `beforeunload`；保存成功（Payload `submit` 内部 `setModified(false)` + 守卫 `setModified(false)`）、版本恢复 reload（恢复前清 modified）、放弃离开（清 modified）后均不再拦截，不误拦。
- 稳定监听：window/document 监听只注册一次（通过 ref 读取最新 `modified` / `initializing` / `saving` / `pending`），不订阅 `useAllFormFields`，避免影响沉浸写作输入性能与时序（沿用 T-007 的教训）。
- 弹窗打开期间通过 `leave-guard-bus` 广播 `leavePromptOpen`，沉浸写作自动保存/`Ctrl+S` 暂停，关闭后恢复。

### 1.2 站内导航拦截（锚点点击捕获）与 Payload 原生 `LeaveWithoutSaving` 协调
- **核实**：Payload 3.93 编辑页默认挂载原生 `LeaveWithoutSaving`（`@payloadcms/ui/dist/views/Edit/index.js:184,512`）：其 `usePreventLeave`（`elements/LeaveWithoutSaving/usePreventLeave.js`）在 **document 捕获阶段** 监听锚点点击，用英文 `ConfirmationModal`/`confirm` 提示并注册 `beforeunload`（默认英文文案）。本任务集合未启用 autosave，因此原生守卫默认处于激活状态。
- 本守卫在 **window 捕获阶段** 监听点击（先于 document 捕获）；命中条件：
  - dirty 且未 initializing/saving、无待处理弹窗、非版本恢复中；
  - 左键（`button === 0`）、无 Ctrl/Meta/Shift/Alt 修饰键；
  - 目标是 `a[href]`（`closest`）、不在守卫弹窗内、`target` 为空或 `_self`、无 `download`、无 `aria-disabled`、非 `#`/`javascript:`/`mailto:`/`tel:`；
  - 解析为同源 URL，且 pathname 与当前页不同（同页 hash/query 变化不拦截），且指向 admin 路由（`config.routes.admin` 下，默认 `/admin`）。
- 命中时 `preventDefault + stopPropagation + stopImmediatePropagation`，弹出中文未保存弹窗并记录目标地址（`pathname+search+hash`）。
- **协调原生 `LeaveWithoutSaving`**：确认是锚点点击且 dirty 后，无论是否由本守卫拦截，都先 `stopPropagation()` 阻止事件到达 document（原生监听），避免「放行」的外部/非 admin 链接弹出原生英文确认框；拦截项追加 `stopImmediatePropagation` 与 `preventDefault`。放行项不 `preventDefault`（保留新标签、下载、默认跳转等浏览器行为；仅在 dirty 期间走浏览器默认导航而非 Next Link SPA 跳转）。
- 程序化 `router.push` 无公开路由守卫钩子（A-005）：仅覆盖锚点点击 + `beforeunload` + 显式接入的沉浸写作「返回」/ 版本恢复 reload；未扩大改造路由。

### 1.3 确认弹窗（`UnsavedLeaveDialog.tsx` + `custom.scss`）
- 仅 `open` 时挂载内层组件（参照 `VersionDiffModal`/`MediaDialogShell`），portal 至 `document.body`，`.leave-guard-overlay`（z-index 100080，高于版本历史弹层 100030～100060），`custom.scss` 的 `body.immersive-writing-open` 隐藏白名单追加 `:not(.leave-guard-overlay)`；沿用既有 FEAT token，追加 ≤768px 响应式。
- 复用 `components/modal-focus.ts` 的 `useModalFocusTrap`：初始焦点在安全项「继续编辑」，Tab 循环，Esc 视为继续编辑，遮罩点击视为继续编辑（保存中禁用），关闭归还焦点。
- DOM 约定：`[data-leave-guard][role="dialog"][aria-modal="true"][aria-label="有未保存的更改"]`，标题「有未保存的更改」、副标题提示目标页（如「文章列表」）、说明与提示；按钮 `[data-leave-action="continue"]`「继续编辑」、`[data-leave-action="save"]`「保存草稿并离开」（保存中显示「保存中…」且三按钮禁用）、`[data-leave-action="discard"]`「放弃更改并离开」；错误 `[data-leave-error][role="alert"]`。
- 弹窗打开/关闭/切换与 `leave-guard-bus` 的 `setLeavePromptOpen` 同步，守卫卸载时清理标记。

### 1.4 三项操作
- **继续编辑**：关闭弹窗，留在当前页，表单内容保留。
- **放弃更改并离开**：`setModified(false)` 后经 Next `useRouter().push(target)` + `router.refresh()` 跳转（不触发 `beforeunload`），未保存修改不落库。
- **保存草稿并离开**：
  - 文章沉浸写作：优先使用 `leave-guard-bus.getLeaveSaveDraftHandler()`——`ImmersiveWriting.tsx` 注册的既有 `performSave('draft')`（自动保存在途时先等待结束，最多 10s；`isVersionRestorePending()` 期间返回失败；`modified=false` 直接成功）；成功才跳转，失败留在当前页（沉浸写作错误提示 + 守卫弹窗错误）。
  - 标准表单（作品）：复用 Payload `submit({ action: '/api/{slug}/{id}?locale=..&depth=0&fallback-locale=null&draft=true', method: PATCH/POST, overrides: { _status: 'draft' } })`（与 `SaveDraftButton` 相同的 action/method/overrides；不加 `skipValidation`）；仅 `result.res.ok` 为真才跳转；非 2xx/异常 → 留在当前页、弹窗展示 `[data-leave-error]`（Payload 同时展示错误 Toast/字段错误），不导航、不落库；保存中禁用按钮防重复。
  - **核实与差异**：Payload 3.93 更新表单 `validateBeforeSubmit` 初始为 `false` → `disableValidationOnSubmit=true`（`views/Edit/index.js:186-190,458`），客户端 `submit` 不调用 `validateForm`；同时 Posts/Products 的 `drafts: true` 未开启 `versions.drafts.validate`（`hasDraftValidationEnabled=false`），草稿保存服务端跳过字段校验（`collections/operations/create.js:234`、`update.js` 同口径）。因此清空必填名称后保存草稿在 Payload 原生语义下仍会成功；本守卫不绕过校验、也不修改集合配置，失败分支以服务端返回非 2xx 的通用处理承接（`submit` 的字段错误/Toast 逻辑）。Payload 草稿错误响应会把 `submitted` 置 `false`（`forms/Form/index.js:374-379`），行内 `.field-error` 不显示，仅 Toast + 守卫错误。
- 关闭/保存失败后弹窗保持打开并显示错误；「继续编辑」关闭后已填内容保留。

### 1.5 beforeunload 与版本恢复 reload 协调
- `beforeunload` 仅在 `modified && !initializing` 时注册：`event.preventDefault(); event.returnValue = ''`（浏览器原生确认）；`isVersionRestorePending()` 或 `savingRef` 为真时跳过；effect 清理移除监听。
- `VersionHistoryDrawer.tsx` 恢复成功 reload 前：调用 `form.setModified(false)`，并等待两次 60ms 定时器让 React 提交状态与卸载监听（含 Payload 原生 `LeaveWithoutSaving` 的 `beforeunload` 监听），随后再写 sessionStorage 提示并 `window.location.reload()`；`beginVersionRestore()` 标记持续到 reload（恢复失败才 `endVersionRestore()`），守卫据此跳过。已用「dirty 状态恢复旧版本」用例验证 reload 正常完成并显示恢复后的内容。
- 自动化验证范围：`beforeunload` handler 以合成可取消事件断言 `defaultPrevented`（clean=false、dirty=true），并验证 dirty 恢复 reload 不被阻断；未在 Playwright 中断言 Chromium 原生 beforeunload 确认框的出现/取消（headless 对 beforeunload dialog 行为不稳定），已在 README/本报告记录。

### 1.6 沉浸写作协调（`ImmersiveWriting.tsx`，最小改动）
- `useEffect` 注册 `registerLeaveSaveDraftHandler`（使用 `performSaveRef`，不改变保存核心流程）。
- `handleBackToList`：在上传/保存中检查后，若 `modified && !initializing` 且 `requestGuardedLeave('/admin/collections/posts')` 返回 true（守卫接管弹窗）则直接返回；否则保留原有「自动保存草稿后返回」逻辑（守卫不可用时回退）。
- 订阅 `subscribeLeavePrompt(setLeavePromptOpen)`：弹窗打开期间暂停自动保存（effect 依赖 `leavePromptOpen`，定时器回调再检查 `isLeavePromptOpen()`）与 `Ctrl+S`；关闭弹窗后自动保存恢复。保留 T-007 的 `isVersionRestorePending()` 暂停逻辑。

### 1.7 已知限制（A-005 与边界）
- 程序化导航缺口：Next App Router `router.push` 无公开守卫钩子；未接入守卫的程序化跳转不会被拦截（已接入：沉浸写作「返回」、版本恢复 reload、本守卫三操作自身导航）。
- 原生 `LeaveWithoutSaving` 的 `beforeunload` 仍在（未改 Payload 内部组件）；`dirty` 且表单 `isValid=false` 时恢复版本 reload 仍可能触发原生 beforeunload（已清 `modified`，但无法直接清除 `isValid` 状态；本任务未测试该边界）。
- 放行链接（外部/`target=_blank`/修饰键/下载/同页 hash/非 admin 同源）在 dirty 时因 `stopPropagation` 不走 Next Link SPA 处理器，按浏览器默认方式跳转（仅 dirty 期间；正常行为等价且不误弹英文原生确认）。
- 版本历史抽屉/差异弹窗/元数据抽屉内的按钮与遮罩交互不触发拦截（仅锚点点击/已接入返回按钮触发）；抽屉内指向其他 admin 文档的锚点同样受守卫拦截（符合 details §5.5）。

---

## 2. 变更文件清单

| 类型 | 文件 | 说明 |
|---|---|---|
| 新增 | `apps/cms/src/components/UnsavedLeaveGuard.tsx` | dirty 守卫：锚点捕获、beforeunload、三操作、保存草稿走 `submit` / 沉浸写作 handler、router 跳转 |
| 新增 | `apps/cms/src/components/UnsavedLeaveDialog.tsx` | 仅 open 时挂载的确认弹窗（portal、焦点陷阱、三按钮、错误区） |
| 新增 | `apps/cms/src/components/leave-guard-bus.ts` | 守卫 ↔ 沉浸写作跨组件协调（保存草稿 handler、程序化离开请求、弹窗打开状态订阅） |
| 修改 | `apps/cms/src/collections/Posts.ts` | `edit.beforeDocumentControls` 追加注册 `UnsavedLeaveGuard`（与既有入口共存） |
| 修改 | `apps/cms/src/collections/Products.ts` | `edit.beforeDocumentControls` 追加注册 `UnsavedLeaveGuard` |
| 修改 | `apps/cms/src/components/ImmersiveWriting.tsx` | 注册既有保存草稿 handler、返回按钮走守卫、弹窗打开期间暂停自动保存/Ctrl+S（最小改动） |
| 修改 | `apps/cms/src/components/VersionHistoryDrawer.tsx` | 恢复成功 reload 前 `setModified(false)` + 短延时卸载 beforeunload 监听 |
| 修改 | `apps/cms/src/app/(payload)/custom.scss` | `.leave-guard-*` 弹窗样式（既有 FEAT token，z-index 100080）；沉浸写作隐藏白名单放行 `.leave-guard-overlay` |
| 修改 | `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm --filter @site/cms generate:importmap` 再生（新增 `UnsavedLeaveGuard` 映射） |
| 新增 | `tests/e2e-admin/leave-guard.spec.ts` | 3 个用例 × 双视口（作品站内导航全流程/作品 beforeunload 与恢复协调/文章沉浸写作） |
| 修改 | `tests/e2e-admin/README.md` | 新增 spec 说明行与「FEAT-005 T-008 未保存离开拦截约定」 |
| 新增 | `docs/features/FEAT-005/05-delivery/T-008-report.md` | 本报告 |

未新增 npm 依赖、无 DB 迁移、未改其他 `apps/` 文件与受保护配置/文档；`apps/cms/next-env.d.ts` 已 `git restore` 不提交。

---

## 3. TDD 红 → 绿证据

### 红（实现前）
- 先写 `tests/e2e-admin/leave-guard.spec.ts`，执行：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts leave-guard.spec.ts --project admin-desktop --grep "站内导航弹窗" --reporter=line`
- 实际失败（按预期）：`expect(probe.internal, '站内 admin 链接在 dirty 时应被拦截').toBe(true)` → `Expected: true, Received: false`（守卫不存在，锚点未被拦截；1 failed / setup passed，36.4s；数据清理正常）。失败原因 = `UnsavedLeaveGuard` / 弹窗未实现。

### 实现过程中的真实缺陷与修复（按测试暴露）
1. **初始焦点不在「继续编辑」**：首次实现后弹窗可见、文案正确，但 `toBeFocused` 失败；调试发现活跃元素是 Payload 原生 `LeaveWithoutSaving` ConfirmationModal 的按钮——测试中「外部链接放行」探测虽被本守卫放行但 DOM 合成点击继续传播到 document，触发了 Payload 原生英文确认弹窗并抢走焦点。修复：锚点点击且 dirty 后先 `stopPropagation()`（拦截项 `stopImmediatePropagation`）阻止到达原生 document 监听；同时参照 `VersionDiffModal` 将 `UnsavedLeaveDialog` 改为仅 `open` 时挂载内层组件。
2. **「保存草稿并离开」失败留页用例首版行为不符预期**：清空必填名称后保存仍然成功并跳转——核实为 Payload 更新表单 `disableValidationOnSubmit=true` 且草稿保存服务端跳过字段校验（`versions.drafts.validate` 未开启）。修复：守卫保持复用 Payload `submit` 的真实响应判定；测试失败分支改为通过 `page.route` 对 `PATCH /api/products/:id` mock 400 字段错误，断言留在编辑页、`[data-leave-error]` + Toast 可见、不落库、内容保留；并移除了与 Payload 草稿语义不符的 `.field-error` 断言（草稿错误响应下 Payload 将 `submitted` 置 false，行内错误不展示）。

### 绿（实现后）
- 单用例迭代：desktop `--grep "站内导航弹窗"`、`--grep "beforeunload"`、`--grep "沉浸写作"` 分别通过（各含 admin-setup 与数据清理）。
- 整 spec 双项目：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts leave-guard.spec.ts --project admin-desktop --project admin-laptop --reporter=line`
  → **7 passed (1.4m)**（admin-setup 1 + 3 用例 × 2 视口 1440×900 / 1280×800）。

---

## 4. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts leave-guard.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **7 passed (1.4m)** |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts version-history.spec.ts edit.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **19 passed (1.8m)**（版本历史/恢复 reload 清脏协调、编辑页标准表单与沉浸写作保存/发布/校验均不回归） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts regression.spec.ts tokens.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **13 passed (1.3m)**（沉浸写作全链路输入/保存/预览/发布不回归；tokens 计算样式与对比度通过） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts saved-views.spec.ts list-status.spec.ts a11y-viewport.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **25 passed (2.4m)**（双视口无横向溢出/对比度/键盘/弹层冒烟不回归） |
| `pnpm typecheck` | 通过（`packages/shared`、`apps/cms`、`apps/web`；web 仅既有 4 hints / 0 errors） |
| `pnpm build` | 通过（Next 16.3.3 Turbopack 生产构建 + TS + 静态生成成功） |
| `pnpm test`（前台 E2E） | **143 passed / 3 skipped (1.8m)**（0 failed；任务说明中的 82 passed 基线已因 FEAT-006 新增前台用例增长） |
| 测试库残留检查（嵌入式 PG 5433，`site_admin_e2e`；临时脚本已删除） | `posts` slug like `e2e-t8-%` = 0；`products` slug like `e2e-t8-%` = 0；`_posts_v` = 0；`_products_v` = 0 |
| `git restore -- apps/cms/next-env.d.ts` | 已恢复，未提交 |
| `git grep` 调试残留检查（`DEBUG` / `console.log`） | 守卫/弹窗/bus/spec 无残留 |

- 本任务未运行全量 `pnpm test:admin`（按纪律留 T-010 一次）；未运行 `sidebar.spec.ts` / `identity.spec.ts`（本任务未改侧栏 DOM/样式与身份区，且 `a11y-viewport.spec.ts` 双项目通过）。
- 本轮回归未出现 Next dev 既有 RSC 瞬时异常（`chunk.reason.enqueueModel` / `chunk.reason.enqueueModel`），无需复跑记录。
- `beforeunload` 验证方式：合成可取消事件断言 handler（clean false / dirty true）+ dirty 状态版本恢复 reload 成功；未断言浏览器原生 beforeunload 确认框弹出（见 §1.5 / §7）。

---

## 5. 偏差、范围与与方案/原型差异

- **Payload 原生 `LeaveWithoutSaving`**：实现期核实 Payload 3.93 自带英文离开确认（document 捕获 + beforeunload）。本守卫在 window 捕获阶段接管锚点点击并 `stopPropagation` 抑制原生英文弹窗；未修改 Payload 内部组件。对应 `beforeunload` 浏览器原生确认仍存在（文案由浏览器决定，无法自定义）。
- **保存草稿并离开的校验语义**：原型要求「先校验并保存草稿，校验失败留页」。Payload 3.93 更新表单 `disableValidationOnSubmit=true` 且 Posts/Products 草稿保存不启用服务端校验（`versions.drafts.validate` 未开启，方案要求不改集合配置），清空必填字段仍可保存草稿成功；守卫复用 Payload `submit` 真实响应处理失败（非 2xx/异常留页 + 错误 Toast + 弹窗错误），并以路由 mock 400 验证失败分支；未擅自开启 `drafts.validate`（需改集合配置/可能影响既有草稿流程，超出本任务范围）。已在 README 与报告记录。
- **放行链接的 SPA 行为**：dirty 时对锚点统一 `stopPropagation` 以避免触发原生英文确认框，放行链接按浏览器默认行为跳转（非 Next Link 客户端导航）；仅影响 dirty 编辑页的放行链接，属实现折衷，已记录。
- **弹窗 DOM 顺序**：按钮按原型视觉顺序排列（放弃更改并离开 / 保存草稿并离开 / 继续编辑），初始焦点在「继续编辑」，与任务文字列举顺序不同但语义一致。
- **beforeunload 自动化范围**：未断言浏览器原生确认框，仅断言 handler 行为与恢复 reload 不被阻断；已记录。
- **是否超出方案范围**：**无**（无新端点、无新依赖、无 DB 迁移、未改字段/校验/hooks/access/drafts/maxPerDoc；未纳入 P2-6；未改 admin 路由/Next 路由框架）。

---

## 6. 提交、推送与 CI 状态

- 代码/测试/README 提交：`8f92701` — `feat(FEAT-005): add unsaved changes leave guard [T-008]`（11 files changed, 1190 insertions(+), 5 deletions(-)；含 `UnsavedLeaveGuard.tsx`、`UnsavedLeaveDialog.tsx`、`leave-guard-bus.ts`、`leave-guard.spec.ts`、README、Posts/Products/ImmersiveWriting/VersionHistoryDrawer/custom.scss/importMap）
- 推送：**成功** `git push origin main`（`32bdf35..8f92701 main -> main`）
- CI（push 后单次查询，不轮询/不等待）：
  - 代码提交 `8f92701` 推送后立即查询时 run 尚未创建/索引（`gh run list --branch main --limit 3` 仍为 FEAT-006 旧 run；`gh run list --commit 8f92701` 返回 `[]`）。
  - 报告提交推送后单次 `gh run list --branch main --limit 3` 查到本提交 run（GitHub Actions 正常执行）：
    - `CI` run **`52950522557`**（head `8f92701`，2026-12-31T10:45:44Z，查询时 **in_progress**，已运行 1m2s）：`https://github.com/TSamSun/Monorepo/actions/runs/52950522557`
    - `Build & Deploy` run **`52950522666`**（同提交，查询时 **in_progress**，已运行 1m2s）：`https://github.com/TSamSun/Monorepo/actions/runs/52950522666`
  - 按纪律未 watch/未循环等待；最终 conclusion 待后续或 T-010 收尾查看 Actions 回填。
- 报告提交：`e72914c` — `docs(FEAT-005): add T-008 delivery report [T-008]`（推送成功 `8f92701..e72914c`；纯文档提交不触发 CI）；本次 CI 回填更新以 `docs(FEAT-005): backfill T-008 CI run status [T-008]` 追加并 push。

---

## 7. 已知限制与后续建议

- **A-005 程序化导航**：`router.push` 等程序化跳转不在锚点捕获范围；如后续需要覆盖，评估包装 navigation 或路由变更提示（超本期最简口径，需另议）。
- **beforeunload 原生确认**：由浏览器展示通用确认框；自动化仅断言 `preventDefault` 与恢复 reload 不被阻断。若需要端到端验证浏览器原生 dialog，可在具备稳定 Chromium 行为的 CI 环境补充。
- **`isValid=false` 边界**：表单处于无效状态（例如曾提交失败留下 `isValid=false`）时恢复版本 reload，Payload 原生 `LeaveWithoutSaving` 的 beforeunload 可能仍弹浏览器确认（本守卫已清 `modified` 并跳过自身 handler）。如需彻底消除，可在恢复成功后调用 `form.reset(restoredDoc)` 或关闭原生守卫（需评估对其它流程的影响，本期未改）。
- **草稿校验语义**：如产品后续希望「保存草稿前强校验必填」，需在集合 `versions.drafts.validate` 或业务规则层面决策，属需求变更，本任务未擅自开启。
- **后续**：T-009（Dashboard 内容日历）、T-010（全量 `pnpm test:admin` 一次 + 前台 `pnpm test` + typecheck/build + CI 回填；本提交 `8f92701` CI 结果届时一并回填）。
