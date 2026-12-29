# T-002 交付报告 · 设计 token 与主题覆盖层

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-002「设计 token 与主题覆盖层」（规模 M，依赖 T-001 已完成）
- 覆盖验收标准：**AC-001**（统一设计 token 全局生效）、**AC-008**（对比度基础：正文/辅助文字 ≥ 4.5:1；双视口/键盘全量度量归 T-008）
- 状态：已完成（代码/测试 + 本地自查 + 推送 + CI 回填见 §8）

## 1. 变更摘要

将 `apps/cms/src/app/(payload)/custom.scss` 重构为三层（details.md §4 / ADR-002），并新增后台 E2E 视觉/对比度用例：

1. **① FEAT token 层**（`:root`）：照抄首版原型 `prototypes/FEAT-003/styles.css :root` 的 `--brand-*` / `--gray-*` / 状态色（`--success*`、`--warning*`、`--danger*`、`--info*`、`--neutral*`）/ `--fs-*` / `--lh-*` / `--font-sans` / `--font-mono` / `--sp-*` / `--r-*` / `--shadow-*` / `--sidebar-w` / `--topbar-h` / `--content-max`（未搬原型 `--theme-primary` 对照项：Payload 无该变量，实际以 `--color-success-*` 为准，见 details.md §4 / §10）。
2. **② Payload 变量覆盖层**（`:root`，无 `@layer` 包裹，优先级高于 `@layer payload-default`）：
   - `--color-success-50..950`：主色 ramp ← 品牌青绿，锚点 `--color-success-500: #0f766e`（= `--brand-700`），150/250/350/450/550/650/750/850 取相邻锚点线性插值（`#b3f9eb/#7cf0dc/#39d1bd/#12978a/#106a64/#125652/#114642/#0d3330`）；
   - `--color-base-0..1000`：中性 ramp ← 微绿底灰（正文 `--color-base-800: #1a2623`、辅助文字 `--color-base-500: #566863`、`--color-base-1000: #000000` 保持纯黑），按 details.md §4.2 表；
   - `--style-radius-s/m/l = 4px / 8px / 12px`；`--font-body` 在 Payload 默认栈后补 `'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC'`；`--accessibility-outline: 2px solid var(--brand-600)`（品牌焦点环，支撑 AC-008 键盘焦点可见）；
   - error / warning ramp 保留 Payload 默认；暗色映射（`html[data-theme='dark']` 的 `--theme-*`）自动跟随被覆盖的 `--color-*`。
3. **③ 组件微调层**：
   - 核实 Payload 3.93 源码后补充原生组件品牌化规则（详见 §4 偏差）：`.btn--style-primary:not(.btn--disabled)` 映射到 `--brand-700`/白字/`--brand-800` hover；`.card` 圆角 12px；`.field-description` 与 `.nav-group__toggle` 使用辅助文字色 `--theme-elevation-500`（`#566863`，≥4.5:1）；`.login__form a` 使用品牌色。
   - 现有局部组件样式（`.media-picker-*` / `.immersive-*` / `.ai-figure-*` / `.ai-provider-key-*` / `.markdown-import-*` / `.image-edit-*` / `.provider-list-*`）中 **333 处 `var(--theme-*, #fallback)` 回退硬编码色改为纯 `var(--theme-*)`**（消除 `#d8d8de` / `#7a7a86` / `#2563eb` / `#c8c8d0` / `#e6e6ea` 等旧配色，全部跟随主题 ramp 与暗色映射）。
   - 显式硬编码色收敛：弹层遮罩 `rgba(15,23,22,.55/.6/.5)`、`rgba(10,14,18,.55)`、`rgba(16,17,24,.56)` → `var(--theme-overlay)`；主按钮/AI 按钮白字 `#fff` → `var(--surface)`；代码块 `#17171c/#f7f7f5` → `var(--gray-900)/var(--gray-50)`；行内 code `rgba(127,127,127,.12)` → `var(--theme-elevation-100)`；AI 配图悬浮按钮/菜单/spinner 的 `#2f7d6d/#0f2e2a/#f5f2ea/#1f5b50` → `--brand-*`；`ai-provider-key-*` 结果、`image-edit-notice`、`provider-list__badge.is-on` / `provider-list__tag` / `provider-list__alert` / `provider-list__delete` 状态色 → FEAT 状态 token（`--success*` / `--danger*` / `--info*`）；`editor-image-edit-btn` 深色叠加按钮 → `--gray-800/900`。
   - 保留布局/尺寸/响应式与沉浸写作 `display: none` 守卫规则；未修改任何 TSX 逻辑。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/app/(payload)/custom.scss` | 三层重构（+① token 层、+② Payload 变量覆盖层、+③ 原生组件品牌化与 token 收敛），333 处回退色清除 + 26 组显式硬编码色替换 |
| `tests/e2e-admin/tokens.spec.ts`（新增） | AC-001、AC-008 对比度基础 E2E：3 个用例 × 双视口项目（desktop 1440×900 / laptop 1280×800） |
| `tests/e2e-admin/README.md` | 架构表新增 `tokens.spec.ts` 行；补充「文章新建/编辑页自动进入沉浸写作，标准编辑表单断言用产品新建页」约定 |

未改：`apps/` 其他生产代码（无 TSX 改动）、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖。

## 3. 测试与红→绿证据

### 3.1 新增测试（`tests/e2e-admin/tokens.spec.ts`）

| 用例 | 覆盖 | 断言要点 |
|---|---|---|
| 登录页（未登录上下文）`FEAT token 层与 Payload 变量覆盖生效（AC-001）` | AC-001 | `--brand-700/--brand-800/--gray-900/--gray-600/--surface` 值；`--color-success-500=#0f766e`、`--color-success-50/950`、`--color-base-800/500/0/1000`；`--style-radius-s/m/l = 4/8/12px`；`--font-body` 含 4 个 CJK 字体名；登录页正文色 `#1a2623`；提交按钮背景 `rgb(15,118,110)` + 白字 + 4px 圆角 + 对比度 ≥ 4.5；`.login__form a` 品牌色 |
| 后台页面 `首页卡片圆角与列表页主按钮跟随 token（AC-001）` | AC-001 | `/admin` 正文色 `#1a2623`、`.card` 圆角 12px、底色 `#f6f9f7`；`/admin/collections/posts` 主按钮（Create new）背景 `#0f766e`、白字、4px 圆角、对比度 ≥ 4.5 |
| 后台页面 `编辑页正文/辅助文字对比度 ≥ 4.5:1（AC-008）` | AC-008 | 产品新建页（标准 Payload 编辑表单）：`.field-label` 色 `#1a2623` 对比度 ≥ 4.5；`.field-description` 色 `#566863` 对比度 ≥ 4.5；`.nav-group__toggle` 色 `#566863` 对比度 ≥ 4.5；输入框圆角 4px、描边 `#dce5e1`；发布按钮背景 `#0f766e` + 白字对比度 ≥ 4.5 |
| 后台页面 `暗色模式冒烟：ramp 覆盖后无白底白字破损（不设计不验收）` | 暗色冒烟 | 切到 `html[data-theme='dark']`（等待 `.card` 背景 100ms 过渡结束）后正文/卡片文字对各自背景对比度仍 ≥ 4.5:1 |

对比度计算复用既有 `tests/helpers/contrast.ts`（`parseCssColor` / `contrastRatio`，WCAG 2.1 公式）。

### 3.2 红（实现前）

命令：`pnpm.cmd exec playwright test --config tests/playwright.admin.config.ts tokens.spec.ts`（当前样式，未改 `custom.scss`）

结果：**8 failed, 1 passed**（1 passed = `admin-setup`），失败原因符合预期：

- 登录页：`--brand-700` 为空（FEAT token 层缺失）→ `CSS 变量 --brand-700 应为可解析颜色，实际值为 ""`；
- 首页/列表页：正文色仍为 `rgb(47, 47, 47)`（Payload 默认 base-800），`颜色不符（实际 rgb(47, 47, 47)）`；
- 编辑页：首版用例用 `/admin/collections/posts/create`，因既有行为自动进入沉浸写作（底层表单 `display:none`），`.doc-header` hidden → 已调整为产品新建页 `/admin/collections/products/create`（Payload 默认编辑布局）；
- 暗色冒烟：`暗色卡片文字对比度 1.09:1 应 ≥ 4.5:1`（原 ramp 下卡片背景/文字对比不足）。

（红测日志留档：`C:\Users\liutong02\AppData\Local\Temp\opencode\t002-red.log`，临时目录非仓库文件。）

### 3.3 绿（实现后）

- 单跑 tokens spec：`9 passed (2.3m)`（1 setup + 8 用例；首次暗色用例 desktop 因 `.card` 背景 100ms 过渡竞态失败，测试改为等待过渡结束后 `9 passed`）。
- 全量后台套件 `pnpm test:admin`：**15 passed (3.5m)**（1 setup + 7 login 冒烟 × 双视口 + 6 新增 tokens 用例 × 双视口，既有 `login.spec.ts` 全通过）。

## 4. 对比度实测（token 色值 + WCAG 公式/计算样式）

| 前景 / 背景 | 比例 | 结论 |
|---|---|---|
| 正文 `--color-base-800 #1a2623` / 白底 `#ffffff` | 15.61:1 | ≥ 4.5 ✅（E2E 实测 `.field-label` / body） |
| 正文 `#1a2623` / `--color-base-50 #f6f9f7` | 14.73:1 | ✅ |
| 辅助文字 `--color-base-500 #566863` / 白底 | 5.91:1 | ≥ 4.5 ✅（E2E 实测 `.field-description` / `.nav-group__toggle`） |
| 辅助文字 `#566863` / `#f6f9f7` | 5.57:1 | ✅ |
| 主按钮白字 `#ffffff` / `--brand-700 #0f766e` | 5.47:1 | ≥ 4.5 ✅（E2E 实测登录/列表/发布按钮） |
| 链接 `#0f766e` / 白底 | 5.47:1 | ✅（E2E 实测 `.login__form a`） |
| 暗色正文 `#ffffff` / `--color-base-900 #101917` | 17.90:1 | ✅（E2E 暗色冒烟） |
| 暗色卡片文字 `#ffffff` / `--color-base-850 #14201d` | 16.75:1 | ✅（E2E 暗色冒烟） |
| 状态徽标：`--success #15803d` / `--success-bg #f0fdf4` | 4.79:1 | ≥ 4.5 ✅ |
| 状态徽标：`--danger #b91c1c` / `--danger-bg #fef2f2` | 5.91:1 | ✅ |
| 状态徽标：`--info #0369a1` / `--info-bg #f0f9ff` | 5.57:1 | ✅ |
| 禁用/占位 `--color-base-400 #93a29d` / 白底 | 2.66:1 | 豁免（details.md §4.2 明确仅禁用/占位，非常规正文） |

## 5. grep 审计：剩余硬编码色清单与归属

审计命令：`grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" apps/cms/src/app/\(payload\)/custom.scss`（共 147 行命中，其中绝大多数为 ①/② token 定义本身）：

| 类别 | 位置（当前文件行号范围） | 归属 / 说明 |
|---|---|---|
| ①/② token 定义值（`#hex`） | 14–144 | **允许**：token 层单一事实来源 |
| 阴影（`rgba(0,0,0,…)` / `rgba(15,46,42,.28)` 等） | 86–88、215、804、1081、1249、1663、1694、1712、1728、1839、2059、2327、2424、2533、2871、2930、2955、3032 | **允许**：阴影非色值硬编码，按任务口径保留 |
| `.immersive-markdown-editor` 选区高亮 `rgba(47, 125, 109, 0.22)` | 1055 | **T-007 收尾**（选区需半透明，届时换 `color-mix()` 或品牌半透明 token） |
| `.editor-image-edit-btn` 白色半透明描边 `rgba(255, 255, 255, 0.35)` | 2922 | **T-007 收尾**（叠在图片上的描边，非主题色；可评估保留） |
| `.markdown-import-*` 旧蓝/灰调色板（`#1c1c22`、`#3b5bdb`、`#6a6a74`、`#fffaf0` 等约 60 处） | 2524–2807 | **T-007 / 后续组件收尾**：Markdown 导入弹窗，本次仅遮罩改 `var(--theme-overlay)`；弹窗本体为浅色固定配色（暗色下仍深字浅底可读，无白底白字） |

已在本次收敛/核销：`#2563eb`（28 处回退 + 主按钮语义，0 残留）、`#d8d8de`/`#7a7a86`/`#c8c8d0`/`#e6e6ea` 等回退色（0 残留）、`rgba(15,23,22,.55/.6/.5)` 等遮罩（0 残留）、`#2f7d6d/#0f2e2a/#f5f2ea/#1f5b50`、`#ecfdf3/#bbf7d0/#166534/#fecaca/#fef2f2/#b91c1c/#eff6ff/#1d4ed8` 等状态色（0 残留）。

## 6. 自查命令与结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm test:admin`（全量后台 E2E） | ✅ 通过（exit 0） | `15 passed (3.5m)`；含 setup 1 + login 7 + tokens 6（双视口） |
| `pnpm typecheck` | ✅ 通过（exit 0） | `apps/web`/`apps/cms` 均 0 errors（仅既有 hints） |
| `pnpm build` | ✅ 通过（exit 0） | `@site/web` Complete；`@site/cms` Compiled successfully，`/admin/[[...segments]]` 路由正常 |
| `pnpm test`（前台回归） | ✅ 通过（exit 0） | `82 passed (1.6m)`（与 T-001 基线一致，无回归） |

- 本地运行期间 `apps/cms/next-env.d.ts` 若被 `next dev` 改写已还原，未提交。
- 未运行 `scripts/regression-immersive-save.mjs`（需先起 `pnpm dev`，非本任务范围；T-006/T-008 回归覆盖）。

## 7. 偏差与范围

- **偏差（均已核实源码并记录）**：
  1. **Payload 3.93 的 `.btn--style-primary` 默认用 `--theme-elevation-800`（深灰），并未消费 `--theme-success-500` 主色 ramp**（plan/details 中「success ramp 即按钮主色」与本地 3.93 源码不一致；`@payloadcms/ui` 的 Button `index.scss` 已核实）。因此除 ramp 覆盖外，在组件微调层显式将 `.btn--style-primary:not(.btn--disabled)` 映射到 `--brand-700`/白字/`--brand-800` hover，以满足 plan T-002「主按钮背景 = 品牌色 `#0f766e`」与 AC-001。Ramp 覆盖仍对焦点环、dropzone、toast、selection 等生效。
  2. **卡片圆角**：Payload `.card` 默认使用 `--style-radius-m`（覆盖后 8px），为满足 details.md §6「卡片圆角 12px」与原型 `--r-lg`，在组件微调层对 `.card` 设置 `border-radius: var(--style-radius-l)`（12px）；`--style-radius-s/m/l` 仍按 details §4.3 为 4/8/12px。
  3. **编辑页测试路径**：文章新建/编辑页会按既有逻辑自动进入沉浸写作并隐藏底层表单，故标准编辑表单断言改用产品新建页 `/admin/collections/products/create`（已在 `tests/e2e-admin/README.md` 记录约定）。
  4. **补充变量/规则**：新增 `--accessibility-outline: 2px solid var(--brand-600)`（键盘焦点品牌化，支撑 AC-008）；新增 `.field-description`/`.nav-group__toggle` 辅助文字色（默认 elevation-400 `#93a29d` 对比度仅 2.66:1，改为 elevation-500 `#566863` 5.91:1）与 `.login__form a` 品牌色。均属 token/组件微调层内，不扩 AC、不改 TSX。
  5. 首版原型 `:root` 中的 `--theme-primary` 未搬入（Payload 无该变量，details §4/§10 已说明以 `--color-success-*` 为准），已在 custom.scss 注释中留痕。
- **是否超出方案范围**：**无**（仅改 `custom.scss` + `tests/e2e-admin/` 本任务测试/README；无新接口/数据模型/依赖/TSX 逻辑；未改受保护文件）。
- 未改 `.github/`、`.opencode/`、分析/方案/原型文档。

## 8. 提交、推送与 CI

- 提交：`e93b29b` `feat(FEAT-003): add design tokens and Payload theme override layer [T-002]`（`custom.scss` + `tokens.spec.ts` + `tests/e2e-admin/README.md`）
- 推送：`git push origin main` 成功（`e715f6e..e93b29b  main -> main`）
- CI（run `52475222425`，commit `e93b29b`，2026-12-29 07:43:41Z 触发）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52475222425
  - job `Typecheck & Build`（`verify`）：**success** — https://github.com/TSamSun/Monorepo/actions/runs/52475222425/job/162336223865
  - job `Admin E2E (Playwright)`（`admin-e2e`）：**success**，日志 `15 passed (1.7m)` — https://github.com/TSamSun/Monorepo/actions/runs/52475222425/job/162336224161
- 报告提交：本报告以 docs-only 提交追加在 `e93b29b` 之后（推送后另起 CI run，仅文档变更；结论以 GitHub Actions 页面为准）。
- 另注：独立的 `Build & Deploy` workflow（run `52475222510`）在查询时为 in_progress（非本任务门禁）。

## 9. 已知限制与后续建议

- **暗色模式**：按口径不设计不验收；本次仅 E2E 冒烟确认 ramp 覆盖后正文/卡片可读（对比度 ≥ 4.5），不保证各局部组件暗色观感；`.markdown-import-*` 弹窗仍为固定浅色配色（可读但未 token 化）。
- **T-007 收尾项**：`.markdown-import-*` 旧调色板、`.immersive-markdown-editor` 选区半透明色、`.editor-image-edit-btn` 白色描边；以及用户/媒体/供应商/站点设置逐组件样式检查与状态徽标统一。
- **T-008 度量**：AC-008 双视口横向溢出/遮挡/键盘可达与 8 个关键页对比度全量度量在 T-008 补齐。
- 后续若用户希望主按钮以外的品牌化更强（如导航激活态、卡片底色），属 T-003（导航分组与品牌）/T-007 范围，不在本任务擅自扩展。
- 本地 `pnpm test:admin` 全量约 3.5 分钟；CI `admin-e2e` job 实测结论见 §8。
