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
- [ ] push 后 CI `ci` 通过
- [ ] 用户已确认 G5 交付（`main` 已推送且 CI 结果已确认）

---

## 交付记录

- 提交：
  - `b1d345d` `test(FEAT-001): add Playwright E2E harness and test suites [T-001~T-005]`（`package.json`、`pnpm-lock.yaml`、`tests/**`）
  - `6e4154e` `feat(FEAT-001): theme toggle icons and home cleanup [T-002~T-005]`（`apps/web` 6 个文件）
  - `c847b48` `docs(FEAT-001): add delivery docs and prototype [T-001~T-005]`（`docs/features/FEAT-001/**`、`prototypes/FEAT-001/**`）
  - `05c2be8` `docs(FEAT-001): record delivery and CI status [T-001~T-005]`（本交付记录）
  - 本交付记录自身的后续纯文档修订提交见 `git log 999d23d..main -- docs/features/FEAT-001/05-delivery/delivery.md`
  - 基线（首个提交的父提交）：`999d23d7e9e6b488c3920639a0a7b397186b9808`
- 分支：`main`（直接提交，无任务分支、无 PR）
- 已推送：**否（推送失败，网络不可达 github.com）**；`origin/main` 仍为 `999d23d7e9e6b488c3920639a0a7b397186b9808`，本地领先 4 个提交
- 推送尝试与错误（均为网络层，非权限/认证问题；`gh api` 可正常访问 `api.github.com`，`github.com:443` TCP 不可达）：
  - `git push origin main` → `schannel: failed to receive handshake, SSL/TLS connection failed`
  - `git push origin main` → `Recv failure: Connection was reset`
  - `git push origin main` → `Failed to connect to github.com:443 after 13536 ms: Could not connect to server`
  - `git ls-remote origin HEAD` → `Recv failure: Connection was reset`
  - `curl https://github.com/TSamSun/Monorepo.git/info/refs` → HTTP 000（连接失败）；`curl https://api.github.com/` → 200
- CI 状态：**待查看**（未推送，未触发 CI）
- CI 运行链接：待查看（推送成功后：https://github.com/TSamSun/Monorepo/actions/workflows/ci.yml，workflow `CI`，job `verify` / Typecheck & Build）
- 未纳入本次提交的工作区文件（与 FEAT-001 无关，按 QA m-1/m-2 保持未提交）：
  - modified：`.opencode/agents/{delivery-lead,implementer,verifier}.md`、`.opencode/commands/{accept,build,ship,verify}.md`、`.opencode/skills/delivery-workflow/SKILL.md`、`.opencode/skills/delivery-workflow/references/status-template.md`、`AGENTS.md`
  - untracked：`.opencode/commands/tweak.md`、`apps/cms/AGENTS.md`、`apps/cms/CLAUDE.md`
  - 已忽略：`tests/.output/`（由 `tests/.gitignore` 忽略）
- 下一步：
  1. 网络恢复后（可访问 `github.com:443`）执行 `git push origin main`（用户已批准本次交付推送；会再次请求批准）。
  2. 查看 `CI` workflow 的 `verify`（Typecheck & Build）结果并回填本节；CI 失败则回到 `/build` 修复。
  3. CI 通过后由用户确认 G5 交付，随后进入 `/accept`（用户验收；UAT 需覆盖 T-006 豁免项，`AC-022` 真机矩阵）。
