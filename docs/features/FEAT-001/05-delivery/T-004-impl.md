# 实现报告 — T-004 清理死样式（§6.1 清单）并以静态断言保护共享规则（§6.2）

- 功能：FEAT-001
- 日期：2026-12-28
- 分支：`main`（工作区未提交；HEAD = `999d23d7e9e6b488c3920639a0a7b397186b9808`，即 STATUS.md 记录的本期基线 SHA）
- 覆盖 AC：AC-008、AC-012、AC-013（对应死规则清理，防止隐藏残留/样式孤儿）、AC-010（`.section-head > p` 保留静态断言，测试 T-10 静态部分）、AC-015（测试 T-15 静态断言部分：死规则已移除 + 共享规则保留）
- 依据：`04-plan/tasks.md` T-004、`03-design/architecture.md` §6.1/§6.2/§11、`03-design/test-strategy.md` §5（T-10/T-15 静态断言）、`04-plan/risks.md` R-005/R-007
- **流程说明：合并实现（用户豁免逐任务 verify，见 `STATUS.md`「流程豁免记录」2026-12-28），待统一 verifier 验证。**

## 变更摘要与文件

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `apps/web/src/styles/style-07b.css` | 修改（-13 行纯删除，0 新增） | 按 architecture §6.1 删除 13 条死规则（见下表） |
| `apps/web/src/styles/style-07b-extra.css` | 修改（本任务 -13 行删除，0 新增；文件同时含 T-002 主题区改动） | 按 §6.1 删除 4 条死规则（home-newsletter 块、home-newsletter .newsletter-meta、暗色 about-facts div 整条、暗色分组规则中的 `.about-facts` 一行） |
| `tests/e2e/source-contract.spec.ts` | 新增 | 源码级静态断言：4 条用例（死选择器移除 / §6.2 共享规则保留（含 T-10 静态 `.section-head > p`）/ extra 暗色分组完整性 / T-14a git 包装） |
| `docs/features/FEAT-001/05-delivery/T-004-impl.md` | 新增 | 本报告 |

未改动：`apps/web/src/components/SiteFooter.astro`（`git diff --exit-code` 退出码 0）、组件/页面/脚本/CMS/部署配置、受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`04-plan/**`、需求/设计/原型）；未 commit / 未 push / 未切分支。

## §6.1 删除清单与 grep 复核证据

删除前 grep 口径：检索 `apps/web/src`（`pages/`、`components/`、`layouts/` 及 `public/`）与 `apps/cms/src`、`apps/web/public` 全部 `.astro/.ts/.tsx/.js/.jsx` 文件（排除 `node_modules`/`dist`/`.next`），确认下列选择器**除 CSS 外无任何标记/脚本使用**（被删元素已在 T-003 从 `index.astro` 移除；`home-newsletter` 为历史遗留，全仓从未有标记使用，R-009）：

- `hero-topline`、`about-by`、`about-facts`、`newsletter-meta`、`home-newsletter`：在 `apps/web/src` 非 CSS 源码、`apps/cms`、`apps/web/public` 中均为 **0 命中**；仅在两 CSS 中命中（即下表规则）。

| # | 文件 | 规则（选择器） | 删除前现行行号 | 原设计行号 | 删除依据 / grep 复核 |
|---|---|---|---|---|---|
| 1 | style-07b.css | `.hero-topline { … }` | L150 | L150 | 仅 CSS 命中；服务被删 A-02~04 容器 |
| 2 | style-07b.css | `.hero-topline-mid { … }` | L151 | L151 | 仅 CSS 命中；服务中 span |
| 3 | style-07b.css | `.hero-topline-right { … }` | L152 | L152 | 仅 CSS 命中；服务右 span |
| 4 | style-07b.css | `.hero-topline-right i { … }` | L153 | L153 | 仅 CSS 命中；服务装饰圆点 |
| 5 | style-07b.css | `@media (max-width:760px)` 块内 `.hero-topline { … }` | L613 | L613 | 仅 CSS 命中；响应式残留（否则窄屏仍有横线样式） |
| 6 | style-07b.css | `@media (max-width:760px)` 块内 `.hero-topline-mid { display:none; }` | L614 | L614 | 同上 |
| 7 | style-07b.css | `.about-by { … }` | L247 | L247 | 仅 CSS 命中；服务 A-06 |
| 8 | style-07b.css | `.about-facts { … }` | L250 | L250 | 仅 CSS 命中；服务 A-07 |
| 9 | style-07b.css | `.about-facts div { … }` | L251 | L251 | 同上 |
| 10 | style-07b.css | `.about-facts dt { … }` | L252 | L252 | 同上 |
| 11 | style-07b.css | `.about-facts dd { … }` | L253 | L253 | 同上 |
| 12 | style-07b.css | `@media (max-width:760px)` 块内 `.about-facts { grid-template-columns: 1fr; }` | L646 | L646 | 仅 CSS 命中；响应式残留 |
| 13 | style-07b.css | `.newsletter-meta { … }` | L265 | L265 | 仅 CSS 命中；服务 A-08 |
| 14 | style-07b-extra.css | `.home-newsletter { … }`（6 行） | L161–166 | L161–166 | 仅 CSS 命中（历史死类名，R-009） |
| 15 | style-07b-extra.css | `.home-newsletter .newsletter-meta { … }`（3 行） | L167–169 | L167–169 | 仅 CSS 命中；A-08 死分支 |
| 16 | style-07b-extra.css | `html[data-theme="dark"] .about-facts div { border-bottom-color: var(--line); }`（整条 3 行） | L2295–2297 | L2286–2288（T-002 使 extra 位移 +9） | 仅 CSS 命中；A-07 暗色覆写 |
| 17 | style-07b-extra.css | 分组规则中仅摘 `html[data-theme="dark"] .about-facts,` **一行** | L2530 | L2521（T-002 使 extra 位移 +9） | 仅 CSS 命中；分组其余 9 个选择器与声明块原样保留（由 source-contract 专项断言保护） |

> 合计：style-07b.css 13 行（13 条规则）；style-07b-extra.css 4 项 / 13 行（含分组规则仅摘 1 行）。行号以 T-002 改动后的现行文件为准，按选择器定位执行，未按原行号盲删。

### 删除后复核（grep）

`Select-String -Path apps/web/src/styles/*.css -Pattern 'hero-topline|about-by|about-facts|newsletter-meta|home-newsletter'`：**0 命中**。

## §6.2 保留项复核（未误删）

| 保留项 | 位置（删除后现行行号） | 结果 |
|---|---|---|
| `.section-head` / `h2` / `h2 em` / `.section-head > p` | style-07b.css L186–189；≤760 覆写 L615–617（含 `.section-head > p { text-align: left; max-width: none; }` L617） | 保留（产品详情页仍使用，R-005/R-007 最高风险点） |
| `.section-head h2` extra 字体分组 / 暗色分组 `.section-head` | style-07b-extra.css L628、L1613、L1643；暗色分组 L2513 | 保留 |
| `.theme-switch` / `.theme-switch button` / `button svg` / `:hover` / `[aria-pressed="true"]` / `.mobile-theme-switch` / `.mobile-theme-label` / 移动覆写 | style-07b-extra.css L2086、L2095、L2111、L2117、L2120、L2124、L2134、L2140、L2143 | 保留（按 §5.2 适配结果，未被 T-004 触碰） |
| `.page-topline` / `.page-topline span:last-child` / ≤760 覆写 | style-07b.css L744–745、L832 | 保留（/products、/blog 使用） |
| `.newsletter-form*` / `.form-note*` | style-07b.css L248–255、L635；extra 多处（L702 等） | 保留（§6.2 明确不清理） |
| `.hero-grid` / `.about-statement` / `.about-copy > p` / `.about-newsletter` 等其它规则 | style-07b.css L150、L241、L244、L245 等 | 保留（NG-2，未标注内容） |
| CSS 变量 `--hero-line` / `--hero-dim` / `--hero-faint` | style-07b.css L24–26；style-07b-extra.css L2168–2170 | 保留定义（含暂无消费方的 `--hero-faint`） |

未触碰任何 footer 规则；未做清单外 CSS 重构。

## 测试与验证

> 本机 PowerShell 说明（R-008）：将 pnpm 输出通过 `2>&1 | Select-Object` 管道时，PowerShell 会把 stderr 警告（`NO_COLOR` warning）记为 `NativeCommandError` 并导致工具显示退出码 1（实际 Playwright 已通过）。后续统一以 `cmd /c "pnpm ... > 日志 2>&1"` + `$LASTEXITCODE` 取值，日志位于已忽略的 `tests/.output/`。

| 命令 | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `cmd /c pnpm test tests/e2e/source-contract.spec.ts`（删除前，红） | TDD 红：死选择器仍在 CSS | **失败（按预期红）** | `4 failed, 3 passed, 1 skipped`：`T-15 静态：architecture §6.1 死选择器已从两 CSS 移除` ×2 project（`style-07b.css 不应再包含 .hero-topline`）、`T-15 静态：extra 暗色分组规则…` ×2 project（分组选择器仍含 `html[data-theme="dark"] .about-facts`）；通过项 = §6.2 保留断言 ×2 + T-14a desktop；skipped = T-14a mobile（设计仅 desktop 执行一次） |
| `cmd /c "pnpm test tests/e2e/source-contract.spec.ts > log 2>&1"`（删除后，绿） | TDD 绿：静态断言转绿 | **通过，`EXITCODE=0`** | `7 passed, 1 skipped (15.3s)` |
| `cmd /c "pnpm test tests/e2e/home-removal.spec.ts tests/e2e/harness.spec.ts > log 2>&1"` | 回归：删除样式后首页计算样式/结构断言与冒烟 | **通过，`EXITCODE=0`** | `22 passed (40.5s)`（home-removal 12 + harness 10） |
| `cmd /c "pnpm test > log 2>&1"`（全量；T-004 完成后、T-005 用例加入后的最终全量见 T-005 报告） | 全量回归 | **通过，`EXITCODE=0`** | `74 passed, 2 skipped (1.5m)`（统计含 T-005 新增用例，见 T-005-impl.md） |
| `cmd /c "pnpm typecheck > log 2>&1"` | 类型检查 | **通过，`EXITCODE=0`** | web `0 errors / 0 warnings / 5 hints`（hints 均为既有）；cms Done |
| `cmd /c "pnpm build > log 2>&1"` | 构建（CSS 语法 + 产物） | **通过，`EXITCODE=0`** | web（Astro）与 cms（Next）构建完成 |
| `cmd /c "git diff --exit-code 999d23d7e9e6b488c3920639a0a7b397186b9808 -- apps/web/src/components/SiteFooter.astro"` | T-14a 直接命令验证 | **通过，`T14A_EXIT=0`** | 零 diff |
| `git diff --numstat -- apps/web/src/styles/style-07b.css` | 改动范围核对 | 通过 | `0 13`（纯删除 13 行） |
| 端口检查 `netstat -ano \| findstr "LISTENING" \| findstr ":4399 :3199"` | 无残留服务（R-003/R-010） | 通过 | 所有运行结束后无 LISTENING 输出 |

- **先失败后通过证据（红→绿）**：
  - 红：删除前 `source-contract.spec.ts` = `4 failed, 3 passed, 1 skipped`。关键失败：`style-07b.css 不应再包含 .hero-topline`（Expected false / Received true）；分组选择器断言收到数组比预期多一项 `"html[data-theme=\"dark\"] .about-facts"`。
  - 绿：按 §6.1 删除 17 项规则后同命令 `7 passed, 1 skipped`、退出码 0；随后 home-removal/harness 回归 22 passed（T-08/T-10~T-13 计算样式与结构断言未受误删影响），全量 `pnpm test` 通过。
  - §6.2 保留断言与 T-14a 在删除前即为绿（它们保护的是既有保留项与零 diff 约束），未伪造红。
- **未执行或不存在的检查及原因**：
  - 人工双视口目视/截图对比（T-006 §7.1）未执行：按 `STATUS.md` 流程豁免记录留待用户验收目视；本任务以构建产物环境计算样式回归 + 静态断言为自动化证据。

## 与设计/计划的偏差

1. **T-14a 包装进 `source-contract.spec.ts`（可选口径）**：任务卡与 test-strategy 均标为可选（否则 verifier 手工执行）。实现选择包装：用 `node:child_process.spawnSync('git', ['diff', '--exit-code', <基线>, '--', 'apps/web/src/components/SiteFooter.astro'])`，仅 desktop project 执行一次；若本地处于浅克隆导致 `git cat-file -e <基线>^{commit}` 不可用则显式 `test.skip` 并给出原因（避免未来 CI 默认 fetch-depth=1 时误报坏对象，同时本地/完整历史仍强制断言）。直接运行命令 `git diff --exit-code ...` 也已单独验证退出码 0。
2. **行号位移处理**：style-07b-extra.css 因 T-002 主题区改动整体位移 +9，本任务按选择器定位删除（home-newsletter 块位于主题区之前行号未变 L161–169；暗色 about-facts 规则实际为 L2295–2297，分组行实际为 L2530），与设计原行号 L2286–2288 / L2521 对应。
3. 无其它偏离；未改任何需求/设计/计划文档，未改清单外 CSS。

## 已知限制、风险与后续建议

- **静态断言为子串匹配**：`source-contract.spec.ts` 以 `string.includes` 断言死选择器缺席/保留项在位，简单直接；若未来 CSS 注释中提及这些类名会被判失败，需同步调整（当前两 CSS 无此类注释）。
- **T-14a 浅克隆守卫**：若在浅克隆环境运行（如未来 CI e2e job 默认 `fetch-depth: 1`），T-14a 用例会显示 skipped 而非失败；此时需由 verifier/release 以完整 git 历史或手工执行 `git diff --exit-code` 兜底。
- **R-010 stale 产物**：每次运行前确认 4399/3199 无残留监听（本次确认无），webServer 会重新构建 `@site/web`；不要使用 `E2E_SKIP_BUILD=1` 或复用旧服务以证明 CSS 改动生效。
- 视觉类结论（删除后无空洞/失衡）最终以用户验收目视/截图对比为准（T-006 已按 STATUS 流程豁免留待 UAT）。
- 后续建议：T-005 已完成跨页回归（见 `T-005-impl.md`）；verifier 统一验证时可重点复核 extra 暗色分组（`.section-head` 等 9 个选择器 + `border-color: var(--line);`）与产品详情页 `.section-head > p` 计算样式。

## 待确认问题

- 无阻塞问题。供主代理/verifier 知悉：
  1. 本任务删除 07b 13 行 + extra 13 行（4 项），与 architecture §6.1 表 13 行逐条对应（其中 ≤760 响应式两行、extra 分组单行按设计分列）。
  2. PowerShell 管道显示退出码 1 为 stderr 警告导致的工具假象，日志与 `$LASTEXITCODE` 均为 0（见「测试与验证」说明）。
  3. `04-plan/tasks.md` 状态列与 `STATUS.md` 由 delivery-lead 维护，本任务未改。

## DoD 自查

- [x] §6.1 清单全部删除（07b 13 条规则/13 行；extra 4 项/13 行）且静态断言红→绿；§6.2 保留断言全绿。
- [x] `pnpm test` 全量通过（`74 passed, 2 skipped`，含 T-005 新增用例）；`pnpm typecheck`、`pnpm build` 退出码 0；两 CSS 之外无生产代码改动（extra 中 T-002 主题区改动为前序任务遗留，本任务未新增其它改动）。
- [x] 已写 `05-delivery/T-004-impl.md`（含删除规则清单与每条 grep 复核证据）。
- [ ] verifier 统一验证通过（本任务随 T-002~T-005 合并实现后一次性验证，待 `verifier` 执行）。
