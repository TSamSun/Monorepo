# feat(FEAT-001): 主题图标化与首页清理交付记录 [T-001~T-005]

## 关联

- 功能 ID：`FEAT-001`（页面元素标注与改动备注 — Astro Web 功能迭代）
- 任务 ID：`T-001`、`T-002`、`T-003`、`T-004`、`T-005`（合并验证、合并交付；`T-006`/`T-007` 按用户豁免 waived）
- 设计/计划文档：`docs/features/FEAT-001/03-design/architecture.md`、`docs/features/FEAT-001/03-design/api-contract.md`、`docs/features/FEAT-001/03-design/test-strategy.md`、`docs/features/FEAT-001/04-plan/tasks.md`
- 覆盖的验收标准：`AC-001`~`AC-016`、`AC-020`~`AC-025`（共 22 条；`AC-022` 真机矩阵按豁免留待 UAT）
- 说明：`docs/features/FEAT-001/05-delivery/T-001-impl.md` ~ `T-005-impl.md`、`05-delivery/QA-consolidated.md`
- 流程依据：`STATUS.md`「流程豁免记录」（2026-12-28）—— T-002~T-005 合并实现、一次 verifier 整体验证；T-006（人工收尾）waived；T-007（CI e2e job + AGENTS.md §6）waived，CI 保持 typecheck + build；用户已批准本次精简交付（直接提交并推送 `main`）

## 变更内容

- **T-001 测试基建**：新增 `tests/`（Playwright 配置、stub CMS + 构建产物 webServer `serve.mjs`、CMS 夹具、`contrast.ts`）与根 `package.json`/`pnpm-lock.yaml` 的 `@playwright/test 1.66.1` devDependency + `test`/`test:e2e` 脚本。
- **T-002 主题图标化**：`apps/web/src/components/SiteHeader.astro` 桌面/移动主题组改为各 2 枚太阳/月亮 SVG 图标按钮（无文字、无 `system`）；`apps/web/public/assets/site.js` 最小 diff（选中判定按 `resolved`、`setMode` 白名单收窄 `light|dark`）；`apps/web/src/layouts/BaseLayout.astro` 仅 catch 分支加固；`apps/web/src/styles/style-07b-extra.css` 主题区样式适配（34×28 / 图标 15×15）。
- **T-003 首页清理**：`apps/web/src/pages/index.astro` 仅删除 5 处标注元素（`.hero-topline` 整容器、`#products .section-head > p`、`.about-by`、`dl.about-facts`、`div.newsletter-meta`），共 -14 行、0 新增。
- **T-004 死样式清理**：`apps/web/src/styles/style-07b.css`（-13 行）与 `style-07b-extra.css`（-13 行）删除 architecture §6.1 清单死规则，§6.2 共享规则（`.section-head > p`、`.theme-switch*`、`.page-topline`、`.newsletter-form*`、`--hero-*`）全部保留；`tests/e2e/source-contract.spec.ts` 静态断言 + T-14a git 包装。
- **T-005 跨页回归自动化**：`tests/e2e/cross-page.spec.ts` 扩展 T-14b/T-15/T-16/T-22/T-N6；未改生产代码，无 DEF 缺陷。
- **未改**：`apps/web/src/components/SiteFooter.astro`（AC-014 零 diff）、其它页面/组件、`apps/cms`、`packages/shared`、`deploy/`、`scripts/`、`.github/`。

## 测试与证据

（数据来自 `05-delivery/QA-consolidated.md` §5，verifier 独立运行；本子代理未重跑）

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm test` | 通过，退出码 0 | `76 tests` → `74 passed, 2 skipped (1.5m)`（skip = T-06 desktop、T-14a mobile，均为设计内跳过） |
| `pnpm typecheck` | 通过，退出码 0 | web 0 errors / 0 warnings / 5 既有 hints；cms Done |
| `pnpm build` | 通过，退出码 0 | web `[build] Complete!` + cms Next `Finished TypeScript` |
| `git diff --exit-code 999d23d7e9e6b488c3920639a0a7b397186b9808 -- apps/web/src/components/SiteFooter.astro` | 通过，退出码 0 | 零 diff（T-14a / AC-014） |

- verifier 结论：**PASS_WITH_NOTES**（总体；T-001~T-005 全部 PASS，见 `05-delivery/QA-consolidated.md`）
- 未执行的检查与原因：
  - T-006 人工项（双视口目视截图对比、真机浏览器矩阵、限速闪变观察、人工取色、Network 前后比对、屏幕阅读器抽读）：用户豁免，留待 UAT；`AC-022` 记「未验证」。
  - T-007（CI e2e job、`AGENTS.md` §6）：用户豁免，CI 仅 typecheck + build + compose 配置校验。
  - 本地未在 Node 22.23.4 下复跑（本机 Node 26，`engines` 满足）；以推送后 CI（Node 22.23.4）结果为准。

## 验收标准对照

| AC | 实现位置 | 验证方式 | 结果 |
|---|---|---|---|
| AC-001~AC-007 | `SiteHeader.astro`、`site.js`、`BaseLayout.astro`、`style-07b-extra.css`、`tests/e2e/theme.spec.ts`、`cross-page.spec.ts`(T-06) | Playwright 双视口自动化 | 通过（AC-007 人工 DevTools 复核豁免） |
| AC-008~AC-013 | `index.astro`、`style-07b.css`、`style-07b-extra.css`、`tests/e2e/home-removal.spec.ts`、`source-contract.spec.ts` | Playwright 双视口自动化 + 静态断言 + diff | 通过（目视部分豁免） |
| AC-014 | `SiteFooter.astro`（零改动）、`tests/e2e/source-contract.spec.ts`(T-14a)、`cross-page.spec.ts`(T-14b) | `git diff --exit-code` + 自动化 | 通过 |
| AC-015 | `tests/e2e/cross-page.spec.ts`(T-15/T-N6)、`source-contract.spec.ts` | 自动化 + 静态断言 | 通过（人工抽查豁免） |
| AC-016 | `SiteHeader.astro`、`tests/e2e/cross-page.spec.ts`(T-16) | 自动化双视口 + 真实点击跨页导航 | 通过 |
| AC-020 | `SiteHeader.astro`、`tests/e2e/theme.spec.ts`(T-17) | 自动化 | 通过 |
| AC-021 | `style-07b-extra.css`、`tests/e2e/theme.spec.ts`(T-18) | 自动化（contrast.ts ≥3:1）+ 尺寸契约 | 通过（人工取色豁免） |
| AC-022 | — | 人工真机矩阵（T-006 waived） | **未验证**（豁免，留待 UAT） |
| AC-023 | `BaseLayout.astro`、`site.js`、`tests/e2e/theme.spec.ts`(T-20/T-N2) | 自动化近似 | 通过（人工限速观察豁免） |
| AC-024 | 仓库根 `package.json`、`.github/workflows/ci.yml`（未改） | `pnpm typecheck` + `pnpm build` 退出码 0；CI 推送后验证 | 本地通过；CI 见下方交付记录 |
| AC-025 | `tests/e2e/cross-page.spec.ts`(T-22) | 自动化全同源断言 | 通过（人工 Network 比对豁免） |

## 风险、限制与回滚

- 风险/限制：
  - T-006 人工验收项（目视对比、真机矩阵、限速闪变、取色、Network、屏幕阅读器抽读）未执行，留待用户验收（UAT）。`AC-022` 记为未验证。
  - T-007 waived：CI 无 e2e job，`AGENTS.md` §6 仍写「尚无测试框架」，与现状不符（用户已知暂缓）。
  - T-14a 依赖完整 git 历史中的基线对象 `999d23d7e9e6b488c3920639a0a7b397186b9808`；浅克隆时该用例会 skip。
  - 本机 Node v26.15.1 运行测试（`.nvmrc` 22.23.4），CI 以 Node 22.23.4 为准。
  - 工作区另有与 FEAT-001 无关的改动未纳入本次提交（见下）。
- 回滚方式：`git revert <commit>`（三个任务提交可按需单独 revert）：
  - `b1d345d`（测试基建与用例）
  - `6e4154e`（`apps/web` 生产改动，含主题图标化、首页清理、死样式清理）
  - `c847b48`（FEAT-001 文档与原型）
  - 仅回滚生产改动可用 `git revert 6e4154e`；`SiteFooter.astro` 未改动无需处理。
  - `05c2be8` 为交付记录文档，无代码影响。

## 门禁

- [x] 用户已在 `docs/features/FEAT-001/STATUS.md` 确认 G4（2026-12-28）
- [x] 用户已批准本次精简交付（合并实现、一次验证、通过后提交并推送 `main`；T-006/T-007 waived）
- [x] push 后 CI `ci` 通过（run `52294417471`，`CI` / `Typecheck & Build` = success，head `0b6d0fb`；后续 main 提交 `2225765`、`a80719b`、`7b5dffe` 的 `CI` 亦全部 success）
- [x] 用户已确认 G5 交付（2026-12-28 用户回复「G5通过」；`main` 已推送且 CI 结果已确认；见 `STATUS.md`）
- [x] 用户已确认 G6 用户验收（2026-12-28 用户线上查看 https://aicoglab.com 后确认，原话：「我已经看到了这个效果。是之前要求改动的，效果没问题。」；见 `STATUS.md`；T-006 waived 的人工子项（真机矩阵/限速闪变/人工取色等）未单独执行，用户以线上目视结果作最终验收）

---

## 交付记录

- 提交：
  - `b1d345d` `test(FEAT-001): add Playwright E2E harness and test suites [T-001~T-005]`（`package.json`、`pnpm-lock.yaml`、`tests/**`）
  - `6e4154e` `feat(FEAT-001): theme toggle icons and home cleanup [T-002~T-005]`（`apps/web` 6 个文件）
  - `c847b48` `docs(FEAT-001): add delivery docs and prototype [T-001~T-005]`（`docs/features/FEAT-001/**`、`prototypes/FEAT-001/**`）
  - `05c2be8` `docs(FEAT-001): record delivery and CI status [T-001~T-005]`（本交付记录）
  - 本交付记录自身的后续纯文档修订提交见 `git log 999d23d..main -- docs/features/FEAT-001/05-delivery/delivery.md`
  - `0b6d0fb` `chore(workflow): add lightweight change channel /tweak (L0/L1 tiers)`（非 FEAT-001 产物：先前排除的 `.opencode/**` 与 `AGENTS.md` 工作流改动，由用户/并行工作在 FEAT-001 提交之上单独提交并推送；不含 FEAT-001 代码）
  - 基线（首个提交的父提交）：`999d23d7e9e6b488c3920639a0a7b397186b9808`
- 分支：`main`（直接提交，无任务分支、无 PR）
- 已推送：**是**。初推时 `origin/main` = `0b6d0fb527288484f885796a4cb80a8d68e86d85`（经 `git ls-remote origin main` 核实），包含 FEAT-001 上述全部提交；后续 `origin/main` 已推进至 `7b5dffe`（见下方「G5 确认与收尾」），本地与远端一致
  - 首次推送（2026-12-28 早前）因本机无法连通 `github.com:443` 失败（`schannel` 握手失败 / 连接重置 / 连接超时；`api.github.com` 可达），已重试 4 次后停止并记录。
  - 用户要求重试时，本机 `github.com:443` 已恢复可达；核实 `main` == `origin/main` == `0b6d0fb`（FEAT-001 提交已随该提交推送成功），无需再次推送历史提交。
  - 本交付记录的本次更新为纯文档提交，随后推送 `main`（用户已批准本次交付推送）。
- CI 状态：**通过（success）** —— workflow `CI`，run `52294417471`（event `push`，branch `main`，head `0b6d0fb`），job `verify` / `Typecheck & Build` = **success**；步骤全部 success：Checkout → Setup pnpm 10.12.4 → Setup Node.js 22.23.4 → Install dependencies (`--frozen-lockfile`) → **Typecheck** → **Build web & cms** → **Validate docker compose config**（耗时约 2m）
- CI 运行链接：https://github.com/TSamSun/Monorepo/actions/runs/52294417471 （job：https://github.com/TSamSun/Monorepo/actions/runs/52294417471/job/161725619620 ）
- 其他 workflow：同一推送同时触发 `Build & Deploy`（run `52294417550`），交付时仍为 `in_progress`，非本功能交付门禁（`.github/workflows/ci.yml` 的 `verify` 为 G5 CI 判据）
- 未纳入 FEAT-001 提交的工作区文件（与 FEAT-001 无关，按 QA m-1/m-2 排除）：
  - `.opencode/**` 与 `AGENTS.md`：已由 `0b6d0fb` 单独提交（非 FEAT-001 提交）
  - `apps/cms/AGENTS.md`、`apps/cms/CLAUDE.md`（next dev 自动生成）：已由 `2225765` 单独提交（非 FEAT-001 提交）
  - 已忽略：`tests/.output/`（由 `tests/.gitignore` 忽略）

### G5 确认与收尾（2026-12-28 晚更新）

- G5：用户回复「G5通过」，`STATUS.md` 已记录 G5 = approved（提交 `7b5dffe` `docs(FEAT-001): record G5 approval and delivery status [T-001~T-005]`）。
- `origin/main` 进展：`a80719b` → `7b5dffe`（含 `903dbfb` STATUS 更新、`2225765` apps/cms 生成文件、`7b5dffe` G5 记录；均为文档/非生产代码）。
- CI（`CI` workflow，job `verify` / Typecheck & Build）对 main 最新提交全部 success：
  - `7b5dffe`：run `52296379209` — success — https://github.com/TSamSun/Monorepo/actions/runs/52296379209
  - `a80719b`：run `52294874313` — success — https://github.com/TSamSun/Monorepo/actions/runs/52294874313
  - `2225765`：run `52294840805` — success — https://github.com/TSamSun/Monorepo/actions/runs/52294840805
  - `0b6d0fb`：run `52294417471` — success — https://github.com/TSamSun/Monorepo/actions/runs/52294417471
- 自动构建/部署（`Build & Deploy` workflow，job `Deploy to Ubuntu Server`，ubuntu-latest → SSH + `deploy/deploy.sh` 服务器本地 Docker Compose 构建）：
  - `2225765`（含 FEAT-001 全部生产改动；FEAT-001 之后的唯一代码树一致提交）：run `52294840944` — **success**（`12:35:55Z`–`12:43:29Z`，全程约 7.5 分钟；job：https://github.com/TSamSun/Monorepo/actions/runs/52294840944/job/161727026144 ）
  - `0b6d0fb`（含 FEAT-001 生产改动）：run `52294417550` — success（约 11 分钟）
  - 说明：`deploy.yml` 的 `paths-ignore` 含 `docs/**`、`prototypes/**`、`AGENTS.md`、`.opencode/**` 等，故纯文档提交（`a80719b`、`7b5dffe` 及本记录提交）**不会触发** `Build & Deploy`；FEAT-001 生产改动已随上述两次部署上线。
- 线上抽查（2026-12-28，读取 https://aicoglab.com 首页 HTML / `/products` / `/healthz`）：
  - `/healthz` 200；首页标题正常
  - 已删除元素计数均为 0：`hero-topline` 0、`about-facts` 0、`newsletter-meta` 0、`about-by` 0
  - 主题控件：`theme-switch` 3 处；`data-theme-set="light"` 2、`"dark"` 2、`"system"` **0**；内联 SVG 主题图标 4 个；`/products` 页面主题控件同构（`theme-switch` 3 处）
  - 结论：FEAT-001 改动已在线上生效（部署提交 `2225765` 的代码树与 `7b5dffe` 一致，仅文档差异）
- 下一步：
  1. ~~`/accept`（G6 用户验收）~~ → **已完成**：2026-12-28 用户线上查看 https://aicoglab.com 后确认验收通过（原话：「我已经看到了这个效果。是之前要求改动的，效果没问题。」），G6 = approved，FEAT-001 交付完成（见 `STATUS.md`）。T-006 waived 的人工子项（真机矩阵/限速闪变/人工取色等）未单独执行，用户以线上目视结果作最终验收。
  2. 可选后续：T-007（CI 新增 e2e job 与 `AGENTS.md` §6 更新）按用户需要恢复；如需后续变更使用 `/change FEAT-001 <描述>`。
