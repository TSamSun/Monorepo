# T-006 交付报告 · 文章/产品编辑页分区与操作区

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-006「文章/产品编辑页分区与操作区」（规模 M，依赖 T-002 已完成）
- 覆盖验收标准：**AC-005**（文章编辑页具备清晰的信息分区（内容 / 发布 / SEO）与统一操作区（保存草稿 / 发布 / 预览）；校验错误集中提示且不丢失已填内容；现有沉浸写作与草稿预览能力不回归）
- 状态：已完成（测试先行 → 实现 → 本地自查通过 → main 提交推送 → CI 结果回填见 §7）

## 1. 变更摘要

按 `03-design/plan.md` T-006、`details.md` ADR-006 / §6 AC-005 与首版原型（`prototypes/FEAT-003/`）落地：

1. **`apps/cms/src/collections/Posts.ts`：tabs 重组为「内容 / 发布 / SEO」**（纯 admin UI 配置，无 DB 迁移）
   - 原「内容」tab：`title`、`slug`、`excerpt`、`contentFormat`、`contentFormatNotice`(ui)、`content`、`contentMarkdown`、`coverUrl`、`coverAlt`、`tags`；
   - 新增「发布」tab：`publishedAt`（从「内容」移入，`description` 改为「首次发布自动填充，可手动调整」）；
   - 「SEO」tab：`seo` 分组（`metaTitle`/`metaDescription`/`ogImage`/`noindex`）原样不动；
   - 字段 `name`/`type`/`validate`/`required`/`localized`/`unique`/`hooks`/`access`/`admin.preview`/`components` 全部未改；`beforeList` 与 `_status` Cell（T-005）未动。
2. **`apps/cms/src/collections/Products.ts`：同构重组为「产品信息 / 发布 / SEO」**
   - 原「产品信息」tab 保留全部产品字段（去掉 `publishedAt`）；新增「发布」tab 放 `publishedAt`（补 `description: '首次发布自动填充，可手动调整'`）；「SEO」tab 不动；字段定义/校验/hooks/access/`_status` Cell/`beforeList` 未改。
3. **`apps/cms/src/app/(payload)/custom.scss` 追加 T-006 段（54 行，仅 token 化微调）**
   - 编辑页 tabs：`.tabs-field__tabs` 分隔线 `--gray-200`；`.tabs-field__tab-button` 文字 `--gray-600` / hover `--gray-800` / 焦点环 `--accessibility-outline` / 激活 `--brand-700` 与下划线；错误态 `--danger`；
   - 校验错误：`.error-pill` 与 `.field-error.tooltip` 改用 FEAT `--danger*` token；
   - 操作区：`.doc-controls__controls` 增加 `flex-wrap` 与 `gap: var(--sp-2)`；
   - 未触碰 `.card` 规则与 `.doc-controls .btn--style-primary .btn` 主按钮映射（`tokens.spec.ts` 断言保持通过）。
4. **`apps/cms/src/payload-types.ts`**：`next typegen`/dev 自动再生（仅 `publishedAt` 字段注释变更），随代码提交。
5. **`tests/e2e-admin/edit.spec.ts`（新增，4 用例 × 双视口）**：
   - Products 新建/编辑页（标准编辑表单）：tabs「产品信息 / 发布 / SEO」顺序与切换、`publishedAt` 位于「发布」tab 且说明含「首次发布自动填充」、SEO 字段保留；填写名称/合法 slug → `#action-save-draft` 保存草稿（`.status__value` = Draft、API 草稿 `_status=draft`、`publishedAt` 为空）→ `#action-save` 发布（`.status__value` = Published、toast、API `_status=published` 且 `publishedAt` 自动补齐可解析为日期）。
   - Products 校验负面：空表单发布 → 行内 `.field-error` ×2 + toast + 「产品信息」tab `.tabs-field__tab-button--has-error` & `.error-pill`；填名称再发布 → 仍失败、名称输入保留、slug 行内错误可见、tab 仍标记错误；填非法 slug `Bad Slug!` 再发布 → 行内错误含 `slug 只能包含小写字母、数字和连字符`，名称与 slug 输入均保留；修正 slug 后保存草稿成功进入编辑页，API 校验已填名称/slug 确实入库。
   - Posts 编辑页（页面自动进入沉浸写作，底层表单 `display:none` 但保持挂载）：底层 `.tabs-field__tab-button` 为「内容 / 发布 / SEO」；DOM click 切到「发布」tab 后 `#field-publishedAt` 与「首次发布自动填充」说明挂载；`#preview-button`（`admin.preview`）href 含 `/blog/preview/<slug>?token=`。
   - Posts 沉浸写作回归：新建页自动进入（`.immersive-overlay` + `body.immersive-writing-open`）→ 填标题、元数据抽屉 slug、切 Markdown 并在 Milkdown 输入正文 → 保存草稿（URL 切编辑页、成功提示「草稿已保存」、API 草稿字段校验）→ 沉浸写作内发布（`.immersive-status-pill.is-published` = 「已发布」、API `publishedAt` 自动补齐）→ 再次进入编辑页自动打开沉浸写作、修改标题保存草稿成功；草稿预览 API：匿名 `preview-token` 401、登录签发 `token`/`previewUrl`、`/api/preview?token=` 读取草稿 200、无效 token 403。
   - 测试数据前缀 `e2e-edit-<stamp>`；`afterAll` 先按前缀 REST 查询 `posts`/`products`（`draft=true`）补齐记录，再逐条 `DELETE ...?draft=true` 彻底清理草稿/已发布版本。
6. **`tests/e2e-admin/README.md`**：架构表新增 `edit.spec.ts` 行；补充编辑页 tabs/操作区/校验/沉浸写作/预览 DOM 约定与注意点；
7. **`apps/cms/src/app/(payload)/admin/importMap.js` 未改**：本任务未新增自定义组件（操作区沿用 Payload `DocumentControls`，校验错误沿用 Payload 默认行内错误 + toast + tab 错误计数，按 ADR-006 不额外新增只读错误汇总组件）。

### tabs 重组前后字段归属对照

| 集合 | 重组前 | 重组后 |
|---|---|---|
| Posts | 内容：`title`、`slug`、`excerpt`、`contentFormat`、`contentFormatNotice`、`content`、`contentMarkdown`、`coverUrl`、`coverAlt`、`tags`、`publishedAt`；SEO：`seo` | 内容：`title`、`slug`、`excerpt`、`contentFormat`、`contentFormatNotice`、`content`、`contentMarkdown`、`coverUrl`、`coverAlt`、`tags`；**发布：`publishedAt`（description「首次发布自动填充，可手动调整」）**；SEO：`seo`（不变） |
| Products | 产品信息：`name`、`slug`、`summary`、`description`、`coverUrl`、`coverAlt`、`tags`、`features`、`screenshots`、`videoUrl`、`pricingRef`、`downloadUrl`、`downloadLabel`、`publishedAt`；SEO：`seo` | 产品信息：`name`、`slug`、`summary`、`description`、`coverUrl`、`coverAlt`、`tags`、`features`、`screenshots`、`videoUrl`、`pricingRef`、`downloadUrl`、`downloadLabel`；**发布：`publishedAt`（description「首次发布自动填充，可手动调整」）**；SEO：`seo`（不变） |

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/collections/Posts.ts` | tabs 重组为 内容/发布/SEO，`publishedAt` 移入「发布」并更新描述 |
| `apps/cms/src/collections/Products.ts` | tabs 同构重组为 产品信息/发布/SEO，`publishedAt` 移入「发布」并补描述 |
| `apps/cms/src/app/(payload)/custom.scss` | 追加编辑页 tabs / 错误提示（`.error-pill`、`.field-error.tooltip`）/ 操作区间距 token 化样式段（未触碰 `.card` 与主按钮规则） |
| `apps/cms/src/payload-types.ts` | 自动再生（仅 `publishedAt` 注释同步） |
| `tests/e2e-admin/edit.spec.ts`（新增） | T-006 E2E 4 用例（双视口），数据前缀 `e2e-edit-`，`afterAll` 按前缀 + 记录 id 清理 |
| `tests/e2e-admin/README.md` | 新增 edit.spec 行 + 编辑页 DOM/行为约定 |
| `docs/features/FEAT-003/05-delivery/T-006-report.md`（本文件） | 交付报告 |

未改：其他 `apps/` 文件（endpoints / Dashboard / 列表组件 / ImmersiveWriting / ImmersiveMetadataDrawer / payload.config.ts / importMap.js）、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖；未提交 `.env`/密钥；`apps/cms/next-env.d.ts` 的 `next dev` 改写已 `git restore` 还原且未提交；未 `git add .`（FEAT-003 文档与 prototypes 仍为未追踪状态，由 lead 管理）。

## 3. 测试与红→绿证据

### 3.1 红（实现前）

命令：`cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts edit.spec.ts --project admin-desktop --reporter=line"`（日志 `tests/.output/edit-red.log`）

结果：**4 failed, 1 passed (4.5m)**（passed 为 `admin-setup` 种子登录）：
- 用例 1（产品 tabs）：`toHaveText(['产品信息','发布','SEO'])` 失败 —— 当时仅 2 个 tab（缺「发布」），预期红；
- 用例 3（文章 tabs）：`toHaveCount(3)` 失败（Expected 3, Received 2），预期红；
- 用例 2（校验负面）：首轮空提交后行内错误 ×2 / toast / tab 错误计数均通过；「填名称后错误收敛为 1」断言失败（实际仍为 2）—— 实测 Payload 3.93 默认机制下服务端返回的字段错误在下次成功保存/刷新前保留，且创建态提交不做客户端校验（`disableValidationOnSubmit`），因此已按真实行为调整用例断言（不弱化：仍断言行内错误/错误集中计数/toast/内容保留，并新增「修正后保存草稿成功且入库」正向恢复）；
- 用例 4（沉浸写作/预览）：沉浸写作打开、保存草稿、发布、再次编辑保存全部成功；「未登录 `preview-token` 401」失败（实际 200）—— 匿名 `playwright.request.newContext` 需显式 `storageState: { cookies: [], origins: [] }`（否则沿用项目登录态），已修正测试。

### 3.2 绿（实现后）

- 目标 spec desktop 单跑：`5 passed (49.0s)`（日志 `tests/.output/edit-green.log`；随后同一命令复跑亦通过）。
- 目标 spec 双视口：`9 passed (1.2m)`（`admin-setup` + 4 用例 × desktop/laptop）。
- 校验负面用例适配说明：行内 `.field-error` 文案与「非法 slug」validate 文案、tab `.error-pill` 错误计数、toast、内容保留、修正后保存草稿入库均真实断言通过；未修改任何字段校验逻辑。

## 4. 自查命令与真实结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts edit.spec.ts --project admin-desktop --reporter=line"` | 红：4 failed 1 passed (4.5m)；绿：5 passed (49.0s) | 见 §3 |
| `cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts edit.spec.ts --reporter=line"`（双视口） | 通过（EXIT=0） | **9 passed (1.2m)** |
| `cmd /c "pnpm typecheck"` | 通过（EXIT=0） | `apps/cms typecheck: Done`；`apps/web` 0 errors / 0 warnings / 5 hints（既有） |
| `cmd /c "pnpm build"` | 通过（EXIT=0） | `@site/web` Build Complete；`@site/cms` `Compiled successfully in 6.4s`（含 `/admin/[[...segments]]`、`/api/[...slug]`） |
| `cmd /c "pnpm test"`（前台回归） | 通过（EXIT=0） | **82 passed, 2 skipped (1.9m)**（与基线一致） |
| `cmd /c "pnpm test:admin"`（全量后台，双视口，首次） | **54 passed, 1 failed (21.1m)** | 失败为 `dashboard.spec.ts:336` 一次瞬时 Next dev 运行时错误截图 `Runtime TypeError: chunk.reason.enqueueModel is not a function`（DefaultTemplate，.dash-view 未渲染）；与 T-006 改动无关 |
| `cmd /c "pnpm exec playwright test --config tests/playwright.admin.config.ts dashboard.spec.ts --project admin-desktop --reporter=line"`（复跑定位） | 通过（EXIT=0） | **7 passed (4.6m)**，确认为瞬时 dev-server chunk 异常 |
| `cmd /c "pnpm test:admin"`（全量后台，双视口，二次） | 通过（EXIT=0） | **55 passed (22.9m)**（`admin-setup` + login/navigation/tokens/dashboard/list-status 47 + edit 4×2 = 8；日志 `tests/.output/admin-full-t006-2.log`） |

- 测试库清理：`edit.spec.ts` 的 `afterAll` 按前缀查询并删除所有 `e2e-edit-*` 文章/产品（日志可见 `DELETE /api/posts/...?draft=true`、`DELETE /api/products/...?draft=true`）；全量运行中 `tokens.spec.ts`（依赖空列表主按钮）全部通过，无残留数据影响。
- 运行后 `apps/cms/next-env.d.ts` 被 `next dev` 改写，已 `git restore -- apps/cms/next-env.d.ts` 还原且未提交；`tests/.output/` 日志与测试产物 gitignored，未进入提交。

## 5. 偏差与范围

- **偏差 1（文章编辑页无「关闭回标准表单」入口，既有实现）**：文章新建/编辑页始终自动进入沉浸写作并通过 `body.immersive-writing-open` 隐藏底层表单；`ImmersiveWritingLauncher` 仅提供「← 返回（跳文章列表）」，没有关闭回底层表单的交互。按任务「不改沉浸写作组件」约束，处理为：文章 tabs「内容 / 发布 / SEO」、`publishedAt` 归属与 `#preview-button` 在挂载 DOM 层面断言（`toBeAttached` + DOM click 切 tab）；标准表单操作区（保存草稿/发布/校验错误/tabs 切换）在产品新建页与编辑页完整覆盖；文章通过沉浸写作自身保存草稿/发布/再次编辑保存回归。未改动沉浸写作与预览组件。
- **偏差 2（校验错误沿用 Payload 默认机制）**：按 ADR-006，未新增只读错误汇总组件。实测默认机制提供：字段行内 `.field-error`、错误 toast、tabs 错误计数 `error-pill`（跨 tab 集中提示）、提交失败内容保留；服务端返回的字段错误在下次成功保存/刷新前会保留在字段上（Payload 3.93 创建态 `disableValidationOnSubmit` 行为），因此测试断言按实际行为适配、未弱化。
- **测试数据清理**：`edit.spec.ts` 双重清理（按前缀查询 + 记录 id），实测全量运行后测试库无 `e2e-edit-*` 残留。
- **是否超出方案范围**：**无**（未新增接口/数据模型/页面/权限/依赖；未改受保护文件与既有测试；`importMap.js` 无需变更未改）。

## 6. 已知限制与后续建议

- 文章编辑页标准表单被沉浸写作覆盖是既有产品行为；若后续需要「关闭沉浸写作回标准表单」入口，建议在二期交互优化中评估（涉及 Q-d 离开拦截与抽屉交互协调）。
- 校验错误在修正字段后不会立即清除（Payload 默认机制，服务端再次校验/保存成功后消失）；如需即时清除需在二期评估自定义客户端校验或错误汇总组件（本期按 ADR-006 未扩范围）。
- 本地 `pnpm test:admin` 全量约 21–23 分钟（Next dev 按需编译 + 嵌入式 PG）；首次全量曾命中一次 Next dev 瞬时 `chunk.reason.enqueueModel` 运行时错误（复跑 dashboard 7 passed、二次全量 55 passed），如 CI 偶发同类失败建议重跑确认而非改动代码。
- `scripts/regression-immersive-save.mjs`（需本地 `pnpm dev` 3000 与默认管理员凭据）未在本任务运行，但其覆盖的沉浸写作保存/条件必填逻辑未被本任务改动，并由 `edit.spec.ts` 在真实 CMS harness 中对保存草稿/发布/预览做了 E2E 覆盖。

## 7. 提交、推送与 CI

- 代码/测试/README 提交：`4a8601e` `feat(FEAT-003): reorganize post/product edit tabs and edit controls [T-006]`（6 文件：`Posts.ts`、`Products.ts`、`custom.scss`、`payload-types.ts`、`tests/e2e-admin/edit.spec.ts`、`tests/e2e-admin/README.md`）
- 推送：`git push origin main` 成功（`f6d3e39..4a8601e  main -> main`；期间首次/二次推送因本机到 github.com TLS 握手/连接超时失败，重试后成功）。
- CI run `52523476494`（CI，commit `4a8601e`）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52523476494
  - job `Typecheck & Build`（verify）：**success**（12:45:37Z → 12:47:30Z，约 1m53s）— https://github.com/TSamSun/Monorepo/actions/runs/52523476494/job/162498521250
  - job `Admin E2E (Playwright)`（admin-e2e）：**success**（12:45:38Z → 12:55:23Z，约 9m45s）— https://github.com/TSamSun/Monorepo/actions/runs/52523476494/job/162498521567
  - 推送后 `gh run list --branch main --limit 3` / `gh run view 52523476494 --json status,conclusion,jobs` 读取结果（期间本机网络多次 TLS 握手超时，重试后成功获取完成态）。
- 报告提交：`docs(FEAT-003): add T-006 delivery report [T-006]`（本文件），提交哈希与推送状态见交付汇报。
