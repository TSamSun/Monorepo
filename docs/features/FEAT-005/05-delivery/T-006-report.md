# T-006 交付报告 · 批量发布确认（原生 PublishMany + i18n 中文；产品 SSG 提示）

- 功能：FEAT-005（FEAT-003 第二期后台增强）· 阶段 3 开发与测试 · 日期：2026-12-31
- 任务：T-006（规模 M）· 覆盖 AC：**AC-003（批量增强部分：批量发布确认与结果反馈）**；依赖 T-005（已完成，已确认 `35c8807` 已推送）
- 用户定夺：Q-007 **保留原生 PublishMany + 中文文案**（不做自定义动态计数弹窗，记录为与原型 fidelity 差异）
- 方案依据：`03-design/plan.md` §2 批量发布选型、§4 T-006、§5 R-5；`03-design/details.md` §1/§2、§4 AC-003、§5.7 ADR-007/Q-007、§7、§10；`00-intake/intake-sheet.md` AC-003；`02-prototype/interaction-spec.md` 与 `prototypes/FEAT-005/app.js:792-840`（仅参考，动态计数不采用）
- 结论：**已完成**（仅追加 i18n 中文覆盖，无自定义组件/端点/字段/迁移/新依赖；代码+测试+README 已提交并推送；CI 受 GitHub 账号计费/额度阻塞，详见 §7）

---

## 1. 实现摘要

### 1.1 源码核实（本地 Payload 3.93，只读，2026-12-31）

- `apps/cms/node_modules/@payloadcms/ui/dist/elements/ListSelection/index.js` / `views/List/ListSelection/index.js`：批量条在选中行后渲染 `ListSelection`（`.list-selection`，含 `Edit` / `PublishMany` / `UnpublishMany` / `DeleteMany` 按钮）。
- `@payloadcms/ui/dist/elements/PublishMany/index.js:95-97`：批量发布按钮为原生 `ListSelectionButton`，`aria-label` 与文案均为 `t('version:publish')`；仅当集合开启 `versions.drafts`、`count>0` 且有 `update` 权限时渲染。
- `@payloadcms/ui/dist/elements/PublishMany/DrawerContent.js:54-153`：
  - 确认弹窗为原生 `ConfirmationModal`：`heading: t('version:confirmPublish')`、`body: t('version:aboutToPublishSelection', { label: getTranslation(plural, i18n) })`（**仅 `{{label}}` 变量**，值为集合复数 `文章` / `产品`）、`cancelLabel: t('general:cancel')`、`confirmLabel: t('general:confirm')`、`confirmingLabel: t('version:publishing')`；
  - 请求：`PATCH /api/{slug}?...where[_status][not_equals]=published...&draft=true`，body `{ _status: 'published' }`（原生自动跳过已发布、只处理选中 id）；
  - 成功：`toast.success(t('general:updatedCountSuccessfully', { count: docs.length, label }))`，响应 `json.errors` 非空时追加错误 Toast，`onSuccess()` 清空选择；
  - 失败：逐条错误 Toast 或默认 `error:unknown`。
- `@payloadcms/translations/dist/languages/en.js`：`version:aboutToPublishSelection`（`You are about to publish all {{label}} in the selection. Are you sure?`）、`version:confirmPublish`、`version:publish`、`version:publishing`、`general:confirm`、`general:cancel`、`general:updatedCountSuccessfully`（`Updated {{count}} {{label}} successfully.`）键名与占位符核实一致。
- 单条编辑页发布按钮：`@payloadcms/ui/dist/elements/PublishButton/index.js:63` 使用 `version:publishChanges`（不是 `version:publish`），**不受本次覆盖影响**；`version:draft` / `version:published` 未覆盖，`edit.spec.ts` 的 `.status__value`（Draft/Published）与 `#action-save` 断言不变。
- `ConfirmationModal`（`@payloadcms/ui/dist/elements/ConfirmationModal/index.js` + `@faceless-ui/modal`）：`<dialog class="payload__modal-item … confirmation-modal">` 内 `.confirmation-modal__content`（`h1` 标题 + `.confirmation-modal__content p` 正文）与 `#confirm-cancel` / `#confirm-action` 按钮；关闭后整体卸载。
- 原生 bulk 行为（`payload/dist/collections/operations/update.js:102`、`utilities/update.js:41`）：`draft=true` 且 `_status=published` 时 `isSavingDraft=false`，按发布更新主文档并写版本；Posts/Products `beforeChange` 在 `_status==='published' && !publishedAt` 时自动补 `publishedAt`。

### 1.2 i18n 覆盖内容（`apps/cms/src/payload.config.ts` `i18n.translations.en`）

仅追加键（保留占位符原样，深度合并到你原有局部中文覆盖）：

| 键 | 覆盖值 | 使用处 |
|---|---|---|
| `general:confirm` | `确认` | 原生 `ConfirmationModal` 确认按钮（批量发布弹窗） |
| `general:cancel` | `取消` | 原生 `ConfirmationModal` 取消按钮 |
| `general:updatedCountSuccessfully` | `已成功更新 {{count}} 个{{label}}` | 批量发布/取消发布成功计数 Toast |
| `version:publish` | `批量发布` | 原生 `PublishMany` 按钮文案与 `aria-label`（ScheduleDrawer/BulkUpload ActionsBar 未在本项目启用） |
| `version:confirmPublish` | `确认批量发布` | 确认弹窗标题 |
| `version:aboutToPublishSelection` | `即将批量发布所选的{{label}}：已发布的{{label}}会自动跳过；未填写发布时间的会自动补为当前时间。文章发布后前台立即生效；产品页为构建时生成，需下次构建后生效。` | 确认弹窗正文（`{{label}}` = 文章/产品） |
| `version:publishing` | `发布中…` | 确认后执行中的确认按钮禁用态标签 |

**产品 SSG 提示方式**：原生 `aboutToPublishSelection` 只提供 `{{label}}`，静态文案无法按集合区分；按任务约定在共用说明中同时写明「文章发布后前台立即生效；产品页为构建时生成，需下次构建后生效」，未新增自定义弹窗/组件。

### 1.3 原生行为保留（未改动任何集合/端点/组件/CSS）

- 保留原生 `PublishMany` 全部行为：确认弹窗、`_status not_equals published` 自动跳过已发布、bulk PATCH `draft=true` + `_status=published` 触发 `beforeChange` 自动补 `publishedAt`、计数 Toast 与错误聚合；不隐藏/不替换原生按钮。
- 批量删除：原生 `DeleteMany` 按钮保留可用（`general:delete` 未覆盖，仍显示英文 `Delete`；与原生 `Edit`/`Unpublish` 一致，不在本次 i18n 键范围内）。
- 未改 `custom.scss`（确认弹窗与批量条沿用原生/既有批量条样式，无新增 token）、未改 `Posts.ts`/`Products.ts`、未新增自定义组件/端点/字段/迁移/依赖、未改 `importMap.js`。

---

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/payload.config.ts` | `i18n.translations.en` 追加 `general.confirm` / `general.cancel` / `general.updatedCountSuccessfully` 与 `version.publish` / `version.confirmPublish` / `version.aboutToPublishSelection` / `version.publishing` 中文覆盖（含核实来源与设计说明注释）；其他配置不变 |
| `tests/e2e-admin/bulk-publish.spec.ts` | 新增：T-006 E2E（3 用例 × 双项目）：文章批量发布确认+跳过已发布+补 `publishedAt`+计数 Toast+批量删除保留；取消不发布；产品同构+产品页构建提示 |
| `tests/e2e-admin/README.md` | 表格新增 bulk-publish spec 行；新增「FEAT-005 T-006 批量发布约定」（DOM/选择器/键名/原生行为/已知差异） |
| `docs/features/FEAT-005/05-delivery/T-006-report.md` | 本报告 |

未改动：`apps/web`、其他 `apps/` 文件、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/STATUS 文档；未新增 npm 依赖；未提交 `.env`/密钥；`apps/cms/next-env.d.ts` 被 `next dev` 改写后已 `git restore`（未提交）。工作区既有非本任务未提交改动（`.opencode/`、`AGENTS.md`、FEAT-004/005 文档与原型）均未暂存。

---

## 3. TDD 红 → 绿证据

1. **红（先写测试后实现）**：
   `pnpm exec playwright test --config tests/playwright.admin.config.ts bulk-publish.spec.ts --project admin-desktop --grep "文章列表：原生批量发布" --reporter=line`
   → **failed**（预期）：`批量条应提供中文「批量发布」按钮（保留原生 PublishMany）`
   `Expected substring: "批量发布"` / `Received string: "已选 3 个 — 选择全部 (4) — Edit Publish Unpublish Delete"`（i18n 未覆盖前原生按钮为英文 `Publish`）。`afterAll` 已按 id+前缀清理干净（无残留）。
2. **绿（实现后）**：
   `pnpm exec playwright test --config tests/playwright.admin.config.ts bulk-publish.spec.ts --project admin-desktop --reporter=line`
   → **4 passed (42.5s)**（`admin-setup` + 3 用例）。真实请求日志证实原生行为：`PATCH /api/posts?...where[and][0][_status][not_equals]=published&where[and][1][id][in][0..2]=…&draft=true`（含已发布 id 也被 `_status not_equals published` 跳过，Toast 计数 2）；产品同理计数 1；草稿发布后 `GET /api/{collection}/:id?depth=0` 返回 `_status=published` 且 `publishedAt` 非空；已发布项 `publishedAt`/`updatedAt` 与发布前一致。
3. **双项目**：`bulk-publish.spec.ts` 2 用例×双视口 + 取消用例 1 用例×双视口，均在下方组合回归中通过（`admin-desktop` + `admin-laptop`）。
4. 用例覆盖：
   - 用例 1（文章）：批量条显示「已选 3 个」+ 中文「批量发布」；原生 `Delete` 批量删除按钮可见且可用（未弱化）；确认弹窗 `dialog.confirmation-modal` 标题「确认批量发布」、正文含「即将批量发布所选的文章」「自动跳过」「未填写发布时间的会自动补为当前时间」「文章发布后前台立即生效」「产品页为构建时生成，需下次构建后生效」、按钮「取消」「确认」，且不含 `You are about to publish` / `Confirm publish` / `Cancel` / `Confirm`；确认后 Toast「已成功更新 2 个文章」、弹窗关闭、批量条隐藏；两篇草稿 `_status=published` 且 `publishedAt` 自动补齐（合法日期）；已发布文章 `publishedAt`/`updatedAt` 未被改写。
   - 用例 2（文章取消）：选择草稿 → 打开确认弹窗 → 点「取消」→ 弹窗关闭 → 该草稿仍 `_status=draft` 且 `publishedAt` 为空。
   - 用例 3（产品）：选择 1 草稿 + 1 已发布 → 中文「批量发布」→ 弹窗正文含「即将批量发布所选的产品」「已发布的产品会自动跳过」「产品页为构建时生成，需下次构建后生效」→ 确认后 Toast「已成功更新 1 个产品」→ 草稿发布并补 `publishedAt`，已发布产品 `publishedAt`/`updatedAt` 不变。
   - 数据：前缀 `e2e-t6-`；`beforeAll` 先清理残留并创建 4 篇文章（1 已发布 + 3 草稿）+ 2 篇产品（1 已发布 + 1 草稿）；`afterAll` 按记录 id + 前缀查询清理，并断言 `limit=0` 前缀计数为 0（双项目均通过）。

---

## 4. 实际执行的命令与结果

| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts bulk-publish.spec.ts --project admin-desktop --reporter=line -g "文章列表：原生批量发布"`（红） | 1 failed（预期，见 §3）1 passed（admin-setup） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts bulk-publish.spec.ts --project admin-desktop --reporter=line`（绿） | **4 passed (42.5s)** |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts bulk-publish.spec.ts list-status.spec.ts list-header-toolbar.spec.ts tokens.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **31 passed (2.5m)**（含 bulk-publish 双项目 6 用例、list-status、list-header-toolbar、tokens 回归） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts saved-views.spec.ts edit.spec.ts a11y-viewport.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **25 passed (2.7m)**（保存视图、单条编辑发布/Status Draft→Published、双视口 a11y 回归） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts regression.spec.ts --project admin-desktop --project admin-laptop --reporter=line` | **5 passed (1.1m)**（沉浸写作/发布/预览全链路回归） |
| `pnpm typecheck` | 通过（packages/shared、apps/cms、apps/web 均 Done；web 仅既有 hints 5，0 errors） |
| `pnpm build` | 通过（astro build Server built + next build：`Compiled successfully in 7.0s`、`Finished TypeScript in 9.0s`、静态页生成完成） |
| `pnpm test`（仓库根前台套件） | **82 passed (1.4m)、2 skipped**（与基线一致） |
| `git restore -- apps/cms/next-env.d.ts` | 已还原（未提交 Next dev 生成噪声） |

未运行全量 `pnpm test:admin`（按纪律留待 T-010 收尾一次）；本次未出现需要复跑的 Next dev RSC 瞬时异常。

---

## 5. 偏差与范围

- **与方案偏差**：无（严格按 details §5.7 方案 A + Q-007：仅 i18n 覆盖，无自定义确认弹窗/组件/端点/CSS/迁移）。
- **是否超出方案范围**：无。
- **与原型 fidelity 差异（已知）**：原型为「动态计数 + 逐条列出」确认弹窗；Q-007 用户拍板保留原生静态确认弹窗 + 中文文案，不动态计数/不逐条列出，结果反馈为原生计数 Toast（`已成功更新 N 个文章/产品`）。（方案阶段已记录为已知差异）
- **共用说明**：原生 `aboutToPublishSelection` 仅有 `{{label}}` 变量，无法按集合选择不同正文，故文章与产品弹窗均展示「文章发布后前台立即生效；产品页为构建时生成，需下次构建后生效」；已在 `payload.config.ts` 注释与 README 约定中说明。
- **副作用说明**：`general:confirm` / `general:cancel` 为 Payload 通用键，覆盖后其他原生确认弹窗的默认「确认/取消」也会变中文（`edit.spec`、`tokens.spec`、`saved-views.spec`、`a11y-viewport.spec`、`regression.spec` 回归均通过，无测试依赖英文 `Cancel`/`Confirm` 文本）；`version:publish` 在 Payload `ScheduleDrawer` / `BulkUpload ActionsBar` 亦被引用，但本项目未启用定时发布与媒体原生批量上传，无可见影响。
- **未本地化的原生批量按钮**：`Edit`（`general:edit`）、`Unpublish`（`version:unpublish`）、`Delete`（`general:delete`）保持英文，不在本次方案列出的键范围（AC-003 要求批量发布确认交互与结果反馈中文；原生批量删除能力保留未弱化）。

---

## 6. 提交与推送

- 代码/测试提交：**`32936f7`** `feat(FEAT-005): localize bulk publish confirmation and product build hint [T-006]`（`payload.config.ts`、`bulk-publish.spec.ts`、`README.md`）
- 推送：`git push origin main` **成功**（`fad0537..32936f7 main -> main`；`git status -sb` 显示 `## main...origin/main`）
- 报告提交：`docs(FEAT-005): add T-006 delivery report [T-006]`（见 `git log`；推送状态见 lead/后续回填）

---

## 7. CI 状态回填（推送后单次查询，不轮询）

- **T-006 代码提交 `32936f7`**：
  - `CI` run **`52897652303`**（`https://github.com/TSamSun/Monorepo/actions/runs/52897652303`）：`completed` / **`failure`**；两个 job（`Admin E2E (Playwright)`、`Typecheck & Build`）均 `completed/failure`，**`steps: []`** 且 6-7s 内结束，与 T-004/T-005 相同的 GitHub 账号计费/额度导致 job 未实际启动模式（非代码失败）。
  - `Build & Deploy` run **`52897652298`**：查询时为 `in_progress`。
- **T-005 CI 回填**（`gh run view 52895490171 --json status,conclusion,jobs,url`）：`CI` run `52895490171`（`https://github.com/TSamSun/Monorepo/actions/runs/52895490171`）`completed/failure`，`Admin E2E (Playwright)` 与 `Typecheck & Build` 均 `steps: []`、约 9s 结束（同样为计费/额度阻塞，非代码失败）。`Build & Deploy` `52895490154` 亦为 failure（见 `STATUS.md`）。
- 说明：GitHub Actions 未给出可归因于代码的失败日志（steps 为空）；需恢复账号 Billing & plans 后重跑 `CI`/`Build & Deploy` 并回填真实 `verify`（`Typecheck & Build`）+ `admin-e2e` 结果。
- 本地证据：目标 E2E 双项目 + 受影响回归（含 `edit`/`tokens`/`a11y-viewport`/`regression`/`saved-views`/`list-status`/`list-header-toolbar`）+ `typecheck` + `build` + 前台 `pnpm test` 均通过（§4）。

---

## 8. 已知限制与后续建议

- 原型动态计数/逐条列出确认弹窗不采用（Q-007 决策，fidelity 差异已知）；若未来需要，需改走自定义确认组件并处理 `views.list.actions` 顶栏落位成本（方案细节 §5.7 方案 B）。
- 产品/文章共用一段确认说明，无法只在产品弹窗显示 SSG 提示；如需按集合区分，需自定义组件或 Payload 侧扩展（超出本期范围）。
- 原生确认弹窗非全部中文（`Edit`/`Unpublish`/`Delete` 批量按钮仍英文）；如需统一中文化，可作为后续小变更覆盖 `general.edit`/`version.unpublish`/`general.delete` 等键并同步回归。
- 测试数据库 `payload-query-presets` 等无 `e2e-t6-` 残留（`afterAll` 断言双项目通过）；注意 `e2e-t5-`/`e2e-t12-` 等其他 spec 数据各自清理。
- T-010 收尾时按纪律一次全量 `pnpm test:admin` + 前台 `pnpm test` + `typecheck`/`build`，并在 GitHub 计费恢复后回填 `CI` 真实结果。
