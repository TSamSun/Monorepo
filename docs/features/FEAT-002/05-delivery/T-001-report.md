# FEAT-002 T-001 交付报告

- 日期：2026-12-29
- 任务：T-001 修复首页国学名句 ticker 在 `prefers-reduced-motion: reduce` 下被禁用滚动的问题并补回归测试
- 来源：`docs/features/FEAT-002/07-changes/CR-001.md`（用户确认方案 A；Q-002 未提出调整，维持 84s）
- 覆盖 AC：AC-001、AC-002、AC-003

## 变更摘要

### 1. 样式修复（`apps/web/src/styles/style-07b.css`，L727-732）

仅在 `@media (prefers-reduced-motion: reduce)` 块内变更：

- 移除原 ticker 静态换行降级规则：`.ticker-track { display:block; width:100%; animation:none }`、`.ticker-group[aria-hidden="true"] { display:none }`、`.ticker-group { flex-wrap:wrap; justify-content:center; … }`、`.ticker-entry` / `.ticker-item` / `.ticker-source` 覆写。
- 将通配降速规则选择器改为排除 ticker 轨道：
  `*:not(.ticker-track), *:not(.ticker-track)::before, *:not(.ticker-track)::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }`
- 显式保留滚动动画：`.ticker-track { animation: ticker var(--ticker-duration, 84s) linear infinite; }`
- `html { scroll-behavior: auto; }` 及非 ticker 元素（`.btn`、`.site-header`、`.product-card` 等）的过渡/动画降级保持不变。
- 未改动 HTML 结构（`apps/web/src/pages/index.astro`）与 12 条名句数据，滚动时长仍为 `--ticker-duration` = 84s。

### 2. 回归测试（新增 `tests/e2e/home-ticker.spec.ts`）

- 默认上下文（桌面 1440×900 + 移动 390×844，均运行）：
  - AC-001：2 组 × 12 条名句与 12 个分隔符 `i`、第二组 `aria-hidden="true"` 且可见、`animation-name: ticker`、`play-state: running`、`infinite`、`linear`、`duration: 84s`、间隔 600ms 两次采样 `transform` 的 `translateX` 持续向左变化；桌面端额外断言单行（`groupHeight < 50px`、`flex-wrap: nowrap`、`white-space: nowrap`）、两组宽度一致（≤1px）且轨道宽 ≈ 2×组宽（无缝循环）、`.ticker` `overflow-x: hidden`、页面 `scrollWidth <= innerWidth` 无横向溢出。
  - AC-003：`.hero-grid`、`#products .section-head h2`、`.site-header` 可见；`.btn` `transition-duration` 保留 `0.24s`；`html scroll-behavior: smooth` 保留。
- `reducedMotion: 'reduce'` 上下文（`test.use({ reducedMotion: 'reduce' })`，桌面 + 移动）：
  - AC-002：`matchMedia('(prefers-reduced-motion: reduce)').matches === true`；`animation-name: ticker`、`play-state: running`、`infinite`、`linear`、`duration: 84s`（未被压缩为 `.01ms`）；两次采样 `translateX` 持续向左变化；第二组未被 `display:none` 隐藏；track/group/entry/item 均为 `nowrap`，track 为 `inline-flex`，group `justify-content` 不为 `center`；桌面端额外断言单行高度 < 50px、轨道宽 > 视口宽、无横向溢出。
  - AC-003：`html scroll-behavior: auto`；`.btn`、`.site-header`、`.product-card` 的 `transition-duration` 仍被压缩到 ≤ 0.001s（`.01ms`）。

## 红 → 绿证据

### 红（修复前，CSS 仍为旧降级规则）

命令：`pnpm.cmd test home-ticker --reporter=line`
（注：本机 PowerShell 执行策略禁止 `pnpm.ps1`，`pnpm` 命令报 `PSSecurityException`，故改用 `pnpm.cmd`。）

结果：8 个用例中 3 failed / 5 passed，关键失败输出：

- `[mobile]` / `[desktop]` AC-002：`Error: animation-name 为 ticker` — `Expected: "ticker"  Received: "none"`（旧规则 `.ticker-track { animation: none }` 生效）。
- `[desktop]` AC-001：`Error: .ticker-group 为 inline-flex — Expected: "inline-flex" Received: "flex"`。这是测试自身断言口径问题：`.ticker-group` 作为 `display:inline-flex` 轨道的 flex item，`inline-flex` 会被块化为计算值 `flex`，与 CSS 修复无关；已将断言改为 `['flex','inline-flex']`（仍断言以 flex 布局单行排列，非降级为 `block`），未弱化行为断言。

### 绿（应用 CSS 修复后）

命令：`pnpm.cmd test home-ticker --reporter=line`
结果：`8 passed (26.0s)`（desktop + mobile 各 4 个用例全部通过）。

## 自查命令与结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm.cmd test home-ticker --reporter=line`（修复前，红） | 失败（预期） | 3 failed / 5 passed；AC-002 两个 project 均 `animation-name` 为 `none` |
| `pnpm.cmd test home-ticker --reporter=line`（修复后，绿） | 通过 | 8 passed (26.0s) |
| `pnpm.cmd test --reporter=line`（全量） | 通过 | 82 passed, 2 skipped (1.6m)；84 个用例共 2 skipped 为既有项目维度跳过（如 T-14a 全局 git 断言仅 desktop 执行） |
| `pnpm.cmd typecheck` | 通过 | `packages/shared`、`apps/cms` 通过；`apps/web` astro check 0 errors / 0 warnings / 5 hints |
| `pnpm.cmd build` | 通过 | `@site/web` astro build 完成；`@site/cms` next build 完成（Compiled successfully） |

## 偏差与范围

- 与方案/任务偏差：无。实现严格按方案 A：仅调整 `style-07b.css` reduced-motion 媒体查询；未改 HTML、名句数据、84s 时长；未引入新依赖。
- 超出方案范围：无。
- 受保护文件：未改动 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`CR-001.md`、`STATUS.md` 及其他已确认文档。

## 变更文件清单

- `apps/web/src/styles/style-07b.css`（修改，reduced-motion 媒体查询）
- `tests/e2e/home-ticker.spec.ts`（新增）
- `docs/features/FEAT-002/05-delivery/T-001-report.md`（新增，本报告）

## 提交、推送与 CI

- 实现提交：`bcf3b6c` — `fix(FEAT-002): keep home ticker scrolling under reduced motion [T-001]`（含 CSS + 测试）
- 推送：`git push origin main` 成功（`cdd501c..bcf3b6c  main -> main`）
- CI（推送后查询 `gh run list --branch main --limit 3`）：
  - 工作流 `CI`：run `52434071606`，推送后即时状态 `in_progress`，链接 https://github.com/TSamSun/Monorepo/actions/runs/52434071606
  - 工作流 `Build & Deploy`：run `52434071508`，推送后即时状态 `in_progress`，链接 https://github.com/TSamSun/Monorepo/actions/runs/52434071508
  - 说明：按「不长时间阻塞」约定仅记录推送后即时状态，最终结论请 lead 在 Actions 页面或 `gh run view <run-id>` 查看。
- 报告提交：本报告随后以 `docs(FEAT-002): add T-001 delivery report [T-001]` 提交并推送（其哈希见 `git log -1`）。

## 已知限制 / 未验证项 / 建议

- 未做用户侧真实浏览器目检（系统/浏览器开启「减少动态效果」）+ 截图；已用 Playwright `reducedMotion: 'reduce'` 上下文以计算样式 + transform 采样覆盖 AC-002，建议 lead 在验收阶段按 CR-001「手工验证」条目让用户目检确认。
- 测试中 `transform` 采样依赖 84s 线性动画，单次 600ms 位移约十几像素，断言阈值为 > 1px；在极端低帧率环境下若出现偶发抖动，可重试一次。
- 方案 A 在减少动态效果下仍强制滚动（用户已确认）；如未来需要兼顾无障碍暂停，可另开需求按备选方案 B 增加暂停控件。
