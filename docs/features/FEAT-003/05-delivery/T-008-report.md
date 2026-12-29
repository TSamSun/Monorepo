# T-008 交付报告：回归套件与 AC-008 度量

- 日期：2026-12-29（缺陷回补修复与 CI 回填：2026-12-30）
- 任务：T-008「回归套件与 AC-008 度量」（规模 M）
- 覆盖 AC：AC-008、AC-010；复核 AC-003（待处理深链）、AC-006/AC-007（一期口径不回归）
- 状态：**已完成**——新增回归/度量测试落地；度量暴露的站点设置「Add 渠道」按钮对比度缺陷与必填标记对比度经 lead 明确授权后按 FEAT-003 视觉 token 范围回补修复（`custom.scss`）；本地 `pnpm test:admin` 全量 **79 passed**、`pnpm test` **82 passed / 2 skipped**、`typecheck`/`build` 通过；已推送 `main`，CI `verify` 与 `admin-e2e` 均 **success**（详见 §5、§8）。

## 1. 任务与范围核对

- 范围（plan.md T-008）：`tests/e2e-admin/` 新增用例 + README 调整、`docs/features/FEAT-003/05-delivery/T-008-report.md`。
- 后续授权变更（记录在案）：首次交付时度量暴露生产样式缺陷（§7.1/§7.2），按流程未自行修改 `apps/**` 并上报；lead 同意按 FEAT-003 视觉 token 范围内的小缺陷回补，授权在 `apps/cms/src/app/(payload)/custom.scss` 修复，并同步调整 `a11y-viewport.spec.ts` 将必填标记纳入对比度扫描。
- 未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖。
- 是否超出方案范围：**无**（生产改动仅限 lead 授权的 `custom.scss` 两处对比度回补，属 AC-001/AC-008 token 口径内）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `tests/e2e-admin/a11y-viewport.spec.ts`（新增） | AC-008 全量度量：登录页 + 8 个关键后台页双视口（`admin-desktop` 1440×900 / `admin-laptop` 1280×800）无横向溢出、可见文本对比度 ≥4.5:1（大号 ≥3:1）、键盘 Tab 可达侧边导航与主要操作且焦点可见、弹层（Markdown 导入 / 媒体选择器）无遮挡可关闭；后续将必填标记 `.required` 纳入对比度样本 |
| `tests/e2e-admin/regression.spec.ts`（新增） | AC-010 全链路回归（匿名上下文真实 UI 登录 → 沉浸写作新建/保存草稿/预览/发布 → MediaPicker 上传与选中封面 → AI 供应商 Key 留空保存）+ 缺 alt 深链筛选行复核 |
| `tests/e2e-admin/README.md`（修改） | 架构表新增两个 spec 行；「给后续任务的约定」补充 T-008 度量口径（对比度阈值/豁免、键盘焦点断言、缺 alt 深链与造数据方式） |
| `apps/cms/src/app/(payload)/custom.scss`（修改，lead 授权回补） | 追加「AC-008 对比度回补」：`.array-field__add-row.btn` 的 `--btn-color` 改为 `--theme-elevation-500`（悬停 `800`、禁用保持 `400`）；`.required` 颜色改为 FEAT `--danger` token |
| `docs/features/FEAT-003/05-delivery/T-008-report.md`（本文件） | 交付报告（含修复与 CI 回填） |

## 3. 新增用例与断言说明

### 3.1 `a11y-viewport.spec.ts`（AC-008）

数据：`beforeAll` 经 API 创建 `e2e-t8-a11y-<stamp>` 前缀的草稿文章、上传素材（含 alt）、AI 供应商（带 Key、非默认）保证列表有真实数据行；`afterAll` 按记录 id + 前缀兜底彻底删除。

| 用例 | 断言 |
|---|---|
| 登录页无横向溢出、文本对比度达标、键盘可达表单与提交按钮（未登录上下文） | `/admin/login`：`documentElement.scrollWidth <= innerWidth`；可见文本对比度扫描（含必填标记 `.required` 星号）；Tab 轨迹覆盖 `input[name=email]`、`input[name=password]`、`button[type=submit]`，均 `:focus-visible`；输入框以「聚焦后描边色变化」、提交按钮以「computed outline/box-shadow」断言焦点可见 |
| 8 个关键后台页面无横向溢出且可见文本对比度达标（双视口） | 页面：仪表盘 `/admin`、文章列表、文章编辑（沉浸写作）、媒体库、AI 供应商、图库供应商、用户管理、站点设置（加登录页共 9 个页面 ≥8）；每页断言 `scrollWidth <= innerWidth`（表格容器内横滚允许）与可见文本对比度（复用 `tests/helpers/contrast.ts` 的 `contrastRatio/parseCssColor`；逐元素采集直接文本节点，沿祖先合成有效背景色；常规文本 ≥4.5:1、大号文本（≥24px 或 ≥18.66px 加粗）≥3:1；跳过禁用态/`aria-disabled`/`aria-hidden`/`inert`/`sr-only`/透明元素/渐变或图片背景文字并记录数量；必填标记 `.required` 现按常规文本纳入测量） |
| 键盘 Tab 可达侧边导航与 Dashboard 主要操作，焦点轮廓可见 | `/admin` 从初始焦点 Tab 遍历：先命中 `button.nav-toggler`（≤1440px 侧栏折叠）并校验焦点轮廓 → Enter 展开 `aside.nav`（`nav--nav-open` 且无 `inert`）→ 命中 `aside.nav a` 导航项（校验 `:focus-visible` 且 computed outline/box-shadow/下划线可见）→ 命中 `.dash-hello a.btn--style-primary`「写文章」（校验 `:focus-visible` + computed outline/box-shadow，href `/admin/collections/posts/create`） |
| 弹层冒烟：Markdown 导入弹窗与媒体选择器 | 文章编辑页切 Markdown 格式 → 可见工具栏「插入 → 导入 Markdown」→ `.markdown-import-overlay` 可见、命中测试 `elementFromPoint` 位于弹窗内（最上层无遮挡）、无页面横向溢出、对话框边界完全位于视口内、点 `.markdown-import-close` 关闭；元数据抽屉「从媒体库选择」→ `.media-picker-overlay` 同上校验（命中测试、无溢出、视口内、关闭按钮可用并关闭） |

### 3.2 `regression.spec.ts`（AC-010，复核 AC-003/AC-006）

数据：统一前缀 `e2e-t8-<stamp>`；`afterAll` 按记录 id + 前缀兜底清理 posts/products（含草稿版本）、media、ai-providers。

| 用例 | 断言 |
|---|---|
| 全链路回归（匿名上下文，先真实 UI 登录） | 1) `/admin/login` 登录 → `/admin` `.template-default` + `.dash-view`；2) Dashboard 快捷入口 `[data-quick="new-post"]` 1 击进入新建页 → 沉浸写作填标题/slug/Markdown 正文 → 保存草稿（URL `posts/<id>`、`草稿已保存`、API `_status=draft`/内容正确）；3) 重新进入编辑页：`#preview-button` 为 attached 且 href 含 `/blog/preview/<slug>?token=`，取其中的 token 调 `/api/preview?token=` 返回同一 post；`/api/preview-token?slug=` 200 返回 token/previewUrl；匿名上下文请求 preview-token 401；4) 元数据抽屉「从媒体库选择」→ MediaPicker 上传 `e2e-t8-*-cover.png`（16×16 校验）→ `.media-picker-selected` 选中插入封面 → 保存草稿 → API `coverUrl` 含 `/api/media/file/<filename>`；5) 发布 → `.immersive-status-pill.is-published`「已发布」、API `_status=published`、`publishedAt` 非空、封面保留；6) AI 供应商：API 创建带 Key（末四位 abcd）→ 编辑页 `#field-apiKeyInput` 为空、`#field-apiKeyLast4=abcd` → 仅改名称保存 → 跳回列表；API 响应不含明文 Key、`apiKeyLast4=abcd`、`apiKeyInput=''`、`apiKeyEncrypted` 不下发 |
| Dashboard「缺 alt」待处理深链筛选行复核（默认登录态） | 经 `POST /api/media-tools/upload` 造一条缺 alt（`e2e-t8-*-noalt.png`）+ 一条带 alt（`e2e-t8-*-withalt.png`）素材；Dashboard `[data-todo="media-alt"] a` href = `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`；点击落点媒体列表；断言缺 alt 素材行可见、带 alt 对照行不出现（验证真实筛选生效；T-004 备注项已补齐） |

## 4. 红 → 绿证据（TDD）

1. **红（测试落地并暴露问题）**：首轮 `a11y-viewport.spec.ts --project admin-desktop`（4 failed / 1 passed，`tests/.output/t8-a11y-run1.log`）暴露测试自身问题与真实对比度缺陷：
   - 测试自身问题（已修）：弹层用例 `button[aria-label="插入"]` 同时命中 Lexical 与 Markdown 两套工具栏（改为 `:visible` 作用域）；导航项焦点在 Payload 默认 `a:focus { outline: none }` 下不呈现 outline（实际为 `text-decoration: underline`，调整为链接焦点可见断言接受 computed underline，按钮/主操作仍严格要求 outline/box-shadow）。
   - 生产缺陷：① 站点设置页「Add 渠道」按钮文字 `span.btn__label` 前景 rgb(147,162,157) / 白底 = **2.66:1**；② 必填星号 `span.required` 前景 rgb(218,75,72) / 白底 = **4.13:1**。
2. **修复测试自身问题后的红**：定向运行 desktop/laptop 均 6 passed / 1 failed，唯一失败为站点设置按钮 2.66:1（双视口复现）；全量首跑 76 passed / 3 failed（两处同一缺陷 + 一处既有 Next dev 瞬时噪声，复跑通过）。当时按任务约束未改 `apps/**`，上报 lead。
3. **绿（lead 授权回补）**：
   - `custom.scss`：`.array-field__add-row.btn { --btn-color: var(--theme-elevation-500) }`（base-500 `#566863`，白底 ≈5.91:1；hover `--theme-elevation-800`；disabled 保持 `400` 弱化）；`.required { color: var(--danger) }`（`#b91c1c`，白底 ≈6.47:1）。
   - `a11y-viewport.spec.ts`：移除必填标记豁免，`.required` 星号纳入对比度扫描并必须 ≥4.5:1（加强而非弱化断言）。
   - 定向验证 `a11y-viewport.spec.ts` 双视口 **9 passed**（含 admin-setup，5.4m）；全量 `pnpm test:admin` **79 passed**（30.1m，0 failed）。

## 5. 自查命令与真实结果

| 命令 | 结果摘要 |
|---|---|
| `a11y-viewport.spec.ts --project admin-desktop`（首轮红） | 1 passed（admin-setup）/ 4 failed（测试自身问题 + 生产缺陷；`tests/.output/t8-a11y-run1.log`） |
| `a11y-viewport.spec.ts regression.spec.ts --project admin-desktop`（修复前） | 6 passed / 1 failed（唯一失败：站点设置 `Add 渠道` 2.66:1；`tests/.output/t8-run2.log`，3.6m） |
| `a11y-viewport.spec.ts regression.spec.ts --project admin-laptop`（修复前） | 6 passed / 1 failed（同一缺陷；`tests/.output/t8-run3-laptop.log`，3.6m） |
| `pnpm test:admin` 全量（修复前，79 tests） | 76 passed / 3 failed（26.8m；`tests/.output/t8-admin-full.log`）：2 处为同一对比度缺陷（双视口），1 处 `navigation.spec.ts` laptop 为既有 Next dev 瞬时异常 `chunk.reason.enqueueModel is not a function`，复跑 `navigation.spec.ts --project admin-laptop` **7 passed**（3.4m，exit 0；`tests/.output/t8-nav-rerun.log`） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts a11y-viewport.spec.ts`（**修复后，双视口**） | **9 passed**（5.4m，exit 0；`tests/.output/t8-fix-a11y.log`）——含登录页、8 页对比度/溢出、必填标记、键盘、弹层 |
| `pnpm test:admin`（**修复后全量**，79 tests = 基线 67 + 新增 12） | **79 passed / 0 failed**（30.1m，exit 0；`tests/.output/t8-fix-admin-full.log`），含 `tokens.spec.ts`、`visual-pages.spec.ts`、`navigation.spec.ts`、`a11y-viewport.spec.ts`、`regression.spec.ts` 双视口全部通过，本次无瞬时异常 |
| `pnpm typecheck` | **通过**（exit 0；apps/cms Done；apps/web 0 errors、5 hints；`tests/.output/t8-fix-typecheck.log`） |
| `pnpm build` | **通过**（exit 0；apps/web + apps/cms 编译成功；`tests/.output/t8-fix-build.log`） |
| `pnpm test`（前台回归） | **通过**（exit 0；**82 passed / 2 skipped**，1.3m，与基线一致；`tests/.output/t8-fix-front-test.log`） |

## 6. 偏差与超范围

- 偏差：原方案 T-008 仅写测试；因度量发现真实对比度缺陷且 lead 明确授权按 FEAT-003 视觉 token 范围回补，追加 `custom.scss` 两处小修复（`.array-field__add-row.btn`、`.required`）并加强 `a11y-viewport.spec.ts` 测量范围。其余无偏差。
- 测试口径说明：① 对比度扫描大号文本按 WCAG 2.1 采用 3:1，常规文本 ≥4.5:1；② 渐变/图片背景文字无法静态求背景对比度，跳过并记录数量；③ 禁用态/占位符（非文本节点）/`aria-hidden`/`inert`/`sr-only` 按 details 豁免；④ 侧边导航链接焦点可见性接受 Payload 默认下划线（按钮/主操作以 outline/box-shadow 断言）。
- 是否超出方案范围：**无**（生产改动仅限 lead 授权的 AC-008 对比度回补）。

## 7. 缺陷 / 已知限制

### 7.1 已修复的对比度缺陷（lead 授权回补，commit `b3fdf80`）

1. **站点设置「Add 渠道」按钮文字对比度**（修复前 **2.66:1**）
   - 元素：`.array-field__add-row.btn` 内 `span.btn__label`；根因：Payload 默认 `--btn-color: var(--theme-elevation-400)`（base-400 `#93a29d`）未被 token 收敛覆盖。
   - 修复：`apps/cms/src/app/(payload)/custom.scss` 追加无层规则 `.array-field__add-row.btn { --btn-color: var(--theme-elevation-500) }`（base-500 `#566863`，白底 ≈5.91:1），`:hover:not(:disabled)` 用 `--theme-elevation-800`，`:disabled` 保持 `--theme-elevation-400`（禁用豁免）。
   - 复查：双视口 8 页对比度度量通过（`t8-fix-a11y.log`；`t8-fix-admin-full.log` 79 passed）。
2. **必填标记 `.required` 对比度**（修复前 **4.13:1**）
   - 根因：Payload 默认 `color: var(--theme-error-500)`（`#da4b48`）。
   - 修复：`.required { color: var(--danger) }`（FEAT danger token `#b91c1c`，白底 ≈6.47:1），仅影响必填标记符号；测试侧已将 `.required` 纳入常规文本对比度测量（不再跳过）并全量通过。

### 7.2 观测项 / 已知限制

- **链接焦点环**：Payload 基础样式 `a:focus { outline: none }` 特异性高于全局 `:focus-visible { outline: var(--accessibility-outline) }`，普通链接（含侧边导航项）键盘聚焦时显示 Payload 默认下划线而非品牌 2px 焦点环；按钮/输入/标签页仍显示 `--accessibility-outline`。AC-008「键盘可达 + 焦点可见」以 underline 满足；如后续希望所有链接统一品牌焦点环，可在 `custom.scss` 覆盖 `a:focus-visible { outline: var(--accessibility-outline); outline-offset: var(--accessibility-outline-offset); }`（本次未改，记入后续建议）。
- **Next dev 瞬时噪声**：修复前全量本地运行中 `navigation.spec.ts` laptop 曾出现既有 `chunk.reason.enqueueModel is not a function` 瞬时异常，复跑通过；修复后全量 79 passed 无异常；CI 全量通过。不属本次改动引入。
- **暗色模式**：按口径不设计不验收；双视口度量在浅色（`colorScheme: 'light'`）下进行。
- **未覆盖验证**：未运行 `scripts/regression-immersive-save.mjs`（需真实 CMS 手工环境；T-006/T-008 E2E 已覆盖保存/发布/预览）；未做人工浏览器视觉抽查（用户验收阶段进行）。
- **对 `progress` / 验收的建议**：T-008 可标记 done 并更新 STATUS/progress（CI 已全绿）；用户验收时可抽查站点设置「添加渠道」按钮与表单必填星号视觉；链接焦点环可作为第二期样式优化项。

## 8. 提交、推送与 CI

- 提交（均已推送 `main`）：
  - `d60d678` `test(FEAT-003): add T-008 a11y viewport metrics and full-chain regression [T-008]`（测试 + README，3 文件）
  - `ae1d546` `docs(FEAT-003): add T-008 delivery report [T-008]`
  - `b3fdf80` `fix(FEAT-003): fix site settings add-channel button contrast [T-008]`（`custom.scss` + `a11y-viewport.spec.ts`，2 文件，+24/-12）
  - 本报告更新提交：`docs(FEAT-003): update T-008 report with fix and CI results [T-008]`（随后推送）
- 推送：首次推送因本机到 github.com 的 HTTPS 连接重置/超时失败（多次重试记录：Connection reset / timed out after 300013 ms / Failed to connect / Empty reply）；网络恢复后重试成功：`c323aba..b3fdf80  main -> main`（一次推送包含上述 3 个提交），未使用 force push 或绕过方式；`git ls-remote origin main` 与 GitHub Actions 运行记录确认 `b3fdf80` 已在远端 `main`。
- CI（head `b3fdf80`）：
  - 工作流 `CI` run **`52560405272`**：**success**（12m7s）https://github.com/TSamSun/Monorepo/actions/runs/52560405272
    - job `Typecheck & Build`（verify）：**success**（16:10:04Z → 16:12:03Z，约 1m59s）https://github.com/TSamSun/Monorepo/actions/runs/52560405272/job/162625848440
    - job `Admin E2E (Playwright)`（admin-e2e）：**success**（16:10:02Z → 16:22:01Z，约 11m59s）https://github.com/TSamSun/Monorepo/actions/runs/52560405272/job/162625848809
  - 工作流 `Build & Deploy` run `52560405266`：**success**（8m17s）https://github.com/TSamSun/Monorepo/actions/runs/52560405266
  - `gh run list --branch main --limit 3` 最新两条均 success（`fix(FEAT-003): fix site settings add-channel button contrast [T-008]`）。
  - 本报告更新提交（仅文档）推送后将触发新的 CI run，其状态记录于最终汇报。
