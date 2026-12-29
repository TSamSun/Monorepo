# T-008 交付报告：回归套件与 AC-008 度量

- 日期：2026-12-29
- 任务：T-008「回归套件与 AC-008 度量」（规模 M）
- 覆盖 AC：AC-008、AC-010；复核 AC-003（待处理深链）、AC-006/AC-007（一期口径不回归）
- 状态：**被阻塞（生产缺陷）**——新增测试已提交本地 commit `d60d678`，但 `a11y-viewport.spec.ts` 的 8 页对比度度量在「站点设置」页发现 1 处真实对比度缺陷（见 §7），本任务不修改 `apps/**`，待 lead 决定回对应任务修复；另本机到 github.com 推送网络持续失败（见 §8），commit 尚未推送，CI 待查看。

## 1. 任务与范围核对

- 范围（严格按 plan.md T-008）：仅 `tests/e2e-admin/` 新增用例 + README 调整、`docs/features/FEAT-003/05-delivery/T-008-report.md`。
- 未改生产代码（`apps/**` 0 改动）、未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖。
- 是否超出方案范围：**无**（发现的生产缺陷仅记录，未自行修复、未静默扩范围）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `tests/e2e-admin/a11y-viewport.spec.ts`（新增） | AC-008 全量度量：登录页 + 8 个关键后台页双视口（项目 `admin-desktop` 1440×900 / `admin-laptop` 1280×800）无横向溢出、可见文本对比度 ≥4.5:1（大号 ≥3:1）、键盘 Tab 可达侧边导航与主要操作且焦点可见、弹层（Markdown 导入 / 媒体选择器）无遮挡可关闭 |
| `tests/e2e-admin/regression.spec.ts`（新增） | AC-010 全链路回归（匿名上下文真实 UI 登录 → 沉浸写作新建/保存草稿/预览/发布 → MediaPicker 上传与选中封面 → AI 供应商 Key 留空保存）+ 缺 alt 深链筛选行复核 |
| `tests/e2e-admin/README.md`（修改） | 架构表新增两个 spec 行；「给后续任务的约定」补充 T-008 度量口径（对比度阈值/豁免、键盘焦点断言、缺 alt 深链与造数据方式） |
| `docs/features/FEAT-003/05-delivery/T-008-report.md`（本文件） | 交付报告 |

## 3. 新增用例与断言说明

### 3.1 `a11y-viewport.spec.ts`（AC-008）

数据：`beforeAll` 经 API 创建 `e2e-t8-a11y-<stamp>` 前缀的草稿文章、上传素材（含 alt）、AI 供应商（带 Key、非默认）保证列表有真实数据行；`afterAll` 按记录 id + 前缀兜底彻底删除。

| 用例 | 断言 |
|---|---|
| 登录页无横向溢出、文本对比度达标、键盘可达表单与提交按钮（未登录上下文） | `/admin/login`：`documentElement.scrollWidth <= innerWidth`；可见文本对比度扫描；Tab 轨迹覆盖 `input[name=email]`、`input[name=password]`、`button[type=submit]`，均 `:focus-visible`；输入框以「聚焦后描边色变化」、提交按钮以「computed outline/box-shadow」断言焦点可见 |
| 8 个关键后台页面无横向溢出且可见文本对比度达标（双视口） | 页面：仪表盘 `/admin`、文章列表、文章编辑（沉浸写作）、媒体库、AI 供应商、图库供应商、用户管理、站点设置（加登录页共 9 个页面 ≥8）；每页断言 `scrollWidth <= innerWidth`（表格容器内横滚允许）与可见文本对比度（复用 `tests/helpers/contrast.ts` 的 `contrastRatio/parseCssColor`；逐元素采集直接文本节点，沿祖先合成有效背景色；常规文本 ≥4.5:1、大号文本（≥24px 或 ≥18.66px 加粗）≥3:1；跳过禁用态/`aria-disabled`/`aria-hidden`/`inert`/`sr-only`/透明元素/渐变或图片背景文字/单字符必填标记 `span.required` 并记录数量） |
| 键盘 Tab 可达侧边导航与 Dashboard 主要操作，焦点轮廓可见 | `/admin` 从初始焦点 Tab 遍历：先命中 `button.nav-toggler`（≤1440px 侧栏折叠）并校验焦点轮廓 → Enter 展开 `aside.nav`（`nav--nav-open` 且无 `inert`）→ 命中 `aside.nav a` 导航项（校验 `:focus-visible` 且 computed outline/box-shadow/下划线可见）→ 命中 `.dash-hello a.btn--style-primary`「写文章」（校验 `:focus-visible` + computed outline/box-shadow，href `/admin/collections/posts/create`） |
| 弹层冒烟：Markdown 导入弹窗与媒体选择器 | 文章编辑页切 Markdown 格式 → 可见工具栏「插入 → 导入 Markdown」→ `.markdown-import-overlay` 可见、命中测试 `elementFromPoint` 位于弹窗内（最上层无遮挡）、无页面横向溢出、对话框边界完全位于视口内、点 `.markdown-import-close` 关闭；元数据抽屉「从媒体库选择」→ `.media-picker-overlay` 同上校验（命中测试、无溢出、视口内、关闭按钮可用并关闭） |

### 3.2 `regression.spec.ts`（AC-010，复核 AC-003/AC-006）

数据：统一前缀 `e2e-t8-<stamp>`；`afterAll` 按记录 id + 前缀兜底清理 posts/products（含草稿版本）、media、ai-providers。

| 用例 | 断言 |
|---|---|
| 全链路回归（匿名上下文，先真实 UI 登录） | 1) `/admin/login` 登录 → `/admin` `.template-default` + `.dash-view`；2) Dashboard 快捷入口 `[data-quick="new-post"]` 1 击进入新建页 → 沉浸写作填标题/slug/Markdown 正文 → 保存草稿（URL `posts/<id>`、`草稿已保存`、API `_status=draft`/内容正确）；3) 重新进入编辑页：`#preview-button` 为 attached 且 href 含 `/blog/preview/<slug>?token=`，取其中的 token 调 `/api/preview?token=` 返回同一 post；`/api/preview-token?slug=` 200 返回 token/previewUrl；匿名上下文请求 preview-token 401；4) 元数据抽屉「从媒体库选择」→ MediaPicker 上传 `e2e-t8-*-cover.png`（16×16 校验）→ `.media-picker-selected` 选中插入封面 → 保存草稿 → API `coverUrl` 含 `/api/media/file/<filename>`；5) 发布 → `.immersive-status-pill.is-published`「已发布」、API `_status=published`、`publishedAt` 非空、封面保留；6) AI 供应商：API 创建带 Key（末四位 abcd）→ 编辑页 `#field-apiKeyInput` 为空、`#field-apiKeyLast4=abcd` → 仅改名称保存 → 跳回列表；API 响应不含明文 Key、`apiKeyLast4=abcd`、`apiKeyInput=''`、`apiKeyEncrypted` 不下发 |
| Dashboard「缺 alt」待处理深链筛选行复核（默认登录态） | 经 `POST /api/media-tools/upload` 造一条缺 alt（`e2e-t8-*-noalt.png`）+ 一条带 alt（`e2e-t8-*-withalt.png`）素材；Dashboard `[data-todo="media-alt"] a` href = `/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`；点击落点媒体列表；断言缺 alt 素材行可见、带 alt 对照行不出现（验证真实筛选生效；T-004 备注项已补齐） |

## 4. 红 → 绿证据（TDD）

本任务为**纯测试/度量任务，无生产代码实现**（按 plan T-008 不改 `apps/**`），因此「红→绿」体现为先落地失败断言再校准测试自身、并由度量暴露生产缺陷：

1. 首轮运行 `a11y-viewport.spec.ts --project admin-desktop`（4 failed / 1 passed，见 `tests/.output/t8-a11y-run1.log`）暴露：
   - 测试自身问题（已修）：弹层用例 `button[aria-label="插入"]` 同时命中 Lexical 与 Markdown 两套工具栏（改为 `:visible` 作用域）；导航项焦点在 Payload 默认 `a:focus { outline: none }` 下不呈现 outline（实际为 `text-decoration: underline`，调整为链接焦点可见断言接受 computed underline，按钮/主操作仍严格要求 outline/box-shadow）；必填星号 `span.required` 属单字符符号标记（见 §7 观测）。
   - 真实生产缺陷：站点设置页「Add 渠道」按钮文字 `span.btn__label` 前景 rgb(147,162,157) / 白底 = **2.66:1**（见 §7）。
2. 修复测试自身后，定向运行（desktop：6 passed / 1 failed；laptop：6 passed / 1 failed）剩余唯一失败即上述生产缺陷（双视口一致）；登录页、仪表盘、文章列表、文章编辑、媒体库、AI 供应商、图库供应商、用户管理 7 个后台页对比度与溢出均通过；键盘、弹层、全链路回归、缺 alt 深链均通过。
3. 修复测试自身的问题仅为测试口径修正（选择器作用域、Payload 既有焦点样式识别、符号标记不计入「正文/辅助/按钮/链接」文本样本），未弱化 AC 断言：站点设置按钮文字低对比度保留为失败断言，等待生产修复。

## 5. 自查命令与真实结果

| 命令 | 结果摘要 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts a11y-viewport.spec.ts --project admin-desktop`（首轮） | 1 passed（admin-setup）/ 4 failed（测试自身问题 + 生产缺陷；`tests/.output/t8-a11y-run1.log`） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts a11y-viewport.spec.ts regression.spec.ts --project admin-desktop`（修正后） | **6 passed / 1 failed**（唯一失败：站点设置 `Add 渠道` 对比度 2.66:1；`tests/.output/t8-run2.log`，3.6m） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts a11y-viewport.spec.ts regression.spec.ts --project admin-laptop` | **6 passed / 1 failed**（同一生产缺陷；`tests/.output/t8-run3-laptop.log`，3.6m） |
| `pnpm test:admin`（**全量**，79 tests = 基线 67 + 新增 12） | **76 passed / 3 failed**（26.8m，exit 1；`tests/.output/t8-admin-full.log`）：① `a11y-viewport.spec.ts` 8 页度量 desktop —— 站点设置 `Add 渠道` 2.66:1 生产缺陷；② 同测试 laptop —— 同一缺陷；③ `navigation.spec.ts` laptop「首页经侧边导航 ≤2 击」—— Next dev 客户端瞬时异常 `chunk.reason.enqueueModel is not a function`（与 T-006/T-007 记录同类的既有瞬时噪声，非本次改动；`navigation.spec.ts --project admin-laptop` 复跑 **7 passed / 0 failed**，3.4m，exit 0，`tests/.output/t8-nav-rerun.log`）。除此以外基线 67 条与新增 10 条全部通过（含 regression 2 条×双视口、缺 alt 深链筛选行断言通过） |
| `pnpm typecheck` | **通过**（exit 0；apps/cms typecheck Done；apps/web 0 errors、5 hints；`tests/.output/t8-typecheck.log`） |
| `pnpm build` | **通过**（exit 0；apps/web + apps/cms 均编译成功；`tests/.output/t8-build.log`） |
| `pnpm test`（前台回归） | **通过**（exit 0；**82 passed / 2 skipped**，1.3m，与基线一致；`tests/.output/t8-front-test2.log`） |

> 说明：`pnpm test:admin` 全量运行中两处 `a11y-viewport` 失败为同一生产缺陷（双视口各计 1）；`navigation` 瞬时失败复跑通过。若生产缺陷修复后，预计全量为 79 passed（CI 环境无本地瞬时噪声）。

## 6. 偏差与超范围

- 偏差：无方案范围偏差（测试任务）。测试口径说明：① 对比度扫描按 WCAG 2.1 对「大号文本」采用 3:1（常规文本仍要求 ≥4.5:1）；② 渐变/图片背景文字无法静态求背景对比度，跳过并在测试注解记录数量；③ 单字符必填标记 `span.required` 不计入正文/辅助/按钮/链接文本样本（另有观测记录，见 §7）；④ 侧边导航链接焦点可见性接受 Payload 默认下划线（按钮/主操作仍以 outline/box-shadow 断言）。
- 是否超出方案范围：**无**。

## 7. 发现的缺陷 / 已知限制

### 7.1 阻塞缺陷（生产代码，未修改；需 lead 决定回对应任务修复）

- **站点设置页「Add 渠道」按钮文字对比度不达标（AC-008）**
  - 页面：`/admin/globals/site-settings`（1440×900 与 1280×800 均复现）。
  - 元素：数组字段添加行按钮 `.array-field__add-row.btn` 内的 `span.btn__label`，文案「Add 渠道」。
  - 实测：前景 `rgb(147, 162, 157)`（= `--color-base-400` `#93a29d`）/ 背景 `rgb(255,255,255)` = **2.66:1 < 4.5:1**。
  - 根因：Payload 默认样式 `@layer payload-default` 中 `.array-field__add-row.btn { --btn-color: var(--theme-elevation-400) }`、`.array-field__add-row.btn .btn__label { color: var(--btn-color) }`；T-002/T-007 token 收敛覆盖了 `#field-socialChannels .array-field__row` 卡片，但未覆盖数组「添加行」按钮（该按钮为启用可点击状态，非禁用/占位豁免项）。
  - 建议修复（属 `custom.scss`，超出 T-008 允许写入范围）：在 `apps/cms/src/app/(payload)/custom.scss` 追加无层规则，例如
    ```scss
    .array-field__add-row.btn {
      --btn-color: var(--theme-elevation-500); /* base-500 #566863 on white ≈5.9:1 */
      &:hover:not(:disabled) { --btn-color: var(--theme-elevation-800); }
      &:disabled { --btn-color: var(--theme-elevation-400); }
    }
    ```
    修复后 T-008 用例无需改动，重跑 `pnpm test:admin` 即可转绿。

### 7.2 观测项 / 后续建议（不阻塞本任务断言）

- **必填标记对比度**：登录页（及表单页）Payload 默认必填星号 `span.required` 使用 `--theme-error-500`（`rgb(218, 75, 72)` on 白底 = 4.13:1，略低于 4.5）。details §4.3 明确保留 Payload 默认 error/warning ramp，本次按「单字符符号标记非正文/辅助/按钮/链接文本」不计入样本并在测试注解记录。如需严格达标，可后续对 `.required` 单独覆盖为更深红色（如 FEAT danger token `#b91c1c`），不影响其它 error 样式。
- **链接焦点环**：Payload 基础样式 `a:focus { outline: none }` 特异性高于全局 `:focus-visible { outline: var(--accessibility-outline) }`，因此普通链接（含侧边导航项）键盘聚焦时显示 Payload 默认下划线而非品牌 2px 焦点环；按钮/输入/标签页等仍按 `--accessibility-outline` 显示。当前 AC-008「键盘可达 + 焦点可见」以 underline 满足；如需所有链接统一品牌焦点环，可后续在 `custom.scss` 覆盖 `a:focus-visible { outline: var(--accessibility-outline); outline-offset: var(--accessibility-outline-offset); }`（亦属生产样式，本任务未改）。
- **Next dev 瞬时噪声**：本地全量 `pnpm test:admin` 期间 `navigation.spec.ts` laptop 出现既有的 `chunk.reason.enqueueModel is not a function` 客户端瞬时异常（`/admin` 未渲染 `.template-default`），复跑通过；T-006/T-007 已记录同类现象，CI 此前全量通过。不属于 T-008 改动引入。
- **暗色模式**：按口径不设计不验收；本次双视口度量在浅色（配置 `colorScheme: 'light'`）下进行。
- **未覆盖验证**：未运行 `scripts/regression-immersive-save.mjs`（需真实 CMS 手工环境；T-006/T-008 E2E 已覆盖保存/发布/预览）；未做人工浏览器视觉抽查（用户验收阶段进行）；未人工验证媒体文件删除后磁盘残留（Payload 删除记录的常规行为，`apps/cms/media/` 已 gitignore）。
- **对 `progress` / 验收的建议**：T-008 暂不标记 done，待 7.1 生产缺陷修复且 CI `admin-e2e` 全绿（预计 79 passed）后再由 lead 更新 STATUS/progress；用户验收时可重点复核站点设置页「添加渠道」按钮视觉与键盘焦点样式；若接受 7.2 两项观测项，可在验收记录中记为第二期/后续优化。

## 8. 提交、推送与 CI

- 本地提交（代码/测试/README）：`d60d678` `test(FEAT-003): add T-008 a11y viewport metrics and full-chain regression [T-008]`（3 文件，+1152/-1）。
- 本报告提交：`docs(FEAT-003): add T-008 delivery report [T-008]`（哈希见 `git log --oneline -2`；写入时本地提交、推送状态见下）。
- **推送状态：失败（网络）**。多次重试 `git push origin main` 均失败，如实记录：
  - 第 1 次：`fatal: unable to access 'https://github.com/TSamSun/Monorepo.git/': Recv failure: Connection was reset`
  - 第 2 次：`Connection timed out after 300013 milliseconds`
  - 第 3 次：`Recv failure: Connection was reset`
  - 第 4 次：`Failed to connect to github.com:443 after 13570 ms: Could not connect to server`
  - 第 5 次：`Empty reply from server`
  - 未使用 force push 或任何绕过方式；本地 `origin/main` 仍指向 `c323aba`。
- **CI 状态：待查看（未触发）**。因推送未成功，`verify` 与 `admin-e2e` 未运行新 commit；推送成功后的 Actions 页面：https://github.com/TSamSun/Monorepo/actions （`gh run list --branch main --limit 3` / `gh run view <run-id> --json jobs` 在本机网络恢复后回填）。
- 预期 CI 结论：`verify`（typecheck/build）应通过；`admin-e2e` 将在双视口 `a11y-viewport.spec.ts` 站点设置对比度断言失败（7.1 生产缺陷），需先由 lead 安排修复 7.1 后重跑。
