# FEAT-007 状态

- 功能标题：CI 用量优化：GitHub Actions 分钟数治理（轻量变更工作区）
- 类型：变更 / 轻量修复（`/bug` 流程，跳过原型与方案阶段）
- 创建日期：2026-12-31
- 当前阶段：已完成（验收通过，收尾中）
- 当前建议命令：无（已关单）

## 阶段与确认

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 / 方式 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 0 修复方案确认 | `/bug` | lead | approved | 用户 / 2026-12-31 / 输入框卡片确认 | `07-changes/CR-001.md` | Q-001 方案 B；Q-002 progress 仅 push + 手动（移除每日定时）；Q-003 认可 AC-001～AC-005 与范围；Q-004 不需要原型 |
| 1 原型（按需） | `/proto` | prototype-designer | waived | 用户 / 2026-12-31 / 输入框卡片确认 | — | 仅 CI 配置改动，无 UI/接口变化（Q-004 确认不需要） |
| 2 开发方案 | `/design` | architect | waived | — | — | 轻量修复走 CR-001 修复方案，不另出方案文档 |
| 3 开发与测试 | `/build` | fullstack-dev | done（待验收） | — | 配置、`05-delivery/T-001-report.md`、main 提交与 CI | 无用户门禁；T-001 完成（`ci.yml` + `progress.yml` 均已改并推送） |
| 4 用户验收与收尾 | `/accept` | lead + 用户 | approved | 用户 / 2026-12-31 / 对话确认（「FEAT-007 验收通过」） | `06-acceptance/uat-checklist.md`、`signoff.md` | 用户自己执行验收，不得代签；UAT-001～UAT-005 覆盖 AC-001～AC-005；签收单由 lead 按用户指示代录 |

状态取值：`pending`（未开始）、`awaiting_user`（待用户确认）、`approved`（用户确认通过）、`changes_requested`（需返工）、`waived`（用户明确豁免或按需跳过，需备注原因）。

## 任务

| 任务 | 状态 | 报告 | 覆盖 AC | 提交 | 推送 | CI | 备注 |
|---|---|---|---|---|---|---|---|
| T-001 按确认方案调整 `ci.yml` / `progress.yml` 并验证 | done | `05-delivery/T-001-report.md` | AC-001～AC-005 | `48a7a38`（ci.yml）、`348fb0f`/`b1304aa`（报告）、`15bb085`/`e6abca1`（重试记录）、`32830df`（progress.yml）、`6113c51`（报告完成回填）、`f20ce8d`（progress/README.md） | 已推送 `main` | CI run `52939323751`（48a7a38）：Detect changed paths success、admin-e2e queued（run_e2e=true）；纯 docs 提交 `348fb0f`/`15bb085`/报告回填均无 CI run（AC-001 线上实证）；`32830df` 无 run（progress.yml 命中 paths-ignore）；`457cd76`（FEAT-008）触发的 CI `52940317566` 含新配置 | 方案 B：`ci.yml` 加 `concurrency: ci-${{ github.ref }}` + cancel-in-progress、push `paths-ignore` 9 项、新增零依赖 `changes` job（`fetch-depth:0` + `git diff`，fail-safe 保守跑 E2E）、`admin-e2e` 用 `needs`+`if: needs.changes.outputs.run_e2e == 'true'` 门控；`verify` 与 `admin-e2e` steps 逐字未改；`progress.yml` 移除 `schedule` 定时（保留 push paths + workflow_dispatch，其余逐字未变）；`deploy.yml`/业务/测试未改；`check.mjs` 19/19、detect 19/19、`pnpm typecheck` exit 0、`gh workflow view` 两 workflow 可识别；权限放行（lead 在 `.opencode/agents/fullstack-dev.md` 加 progress.yml edit allow）后应用补丁；`progress/README.md` 已由 lead 更新并提交；未线上直接观察：AC-002 连续 push 取消旧 run、AC-003 纯非忽略 *.md push 时 admin-e2e skipped |

## 待确认问题（已确认，无阻塞）

- Q-001：**方案 B 已确认**（2026-12-31 输入框卡片）：`ci.yml` 加 `concurrency`（cancel-in-progress）+ push `paths-ignore`；`admin-e2e` 仅代码/测试/依赖路径变化时运行；`progress.yml` 按 Q-002。
- Q-002：**`progress.yml` 改为仅 push（paths 限定）+ `workflow_dispatch`**，移除每日 09:00 定时（2026-12-31 输入框卡片）。
- Q-003：**认可 AC-001～AC-005 与范围**（只改 `.github/workflows/ci.yml`、`progress.yml`；不动 `deploy.yml`、业务代码、测试）。
- Q-004：**不需要原型**（轻量修复）。

## 当前风险 / 阻塞

- FEAT-006 T-004 正在由 fullstack-dev 交付（改动 `apps/web` + `tests`），本 CR 改 `.github/workflows/**` 无文件重叠，但建议在 T-004 完成后 `/build FEAT-007 T-001`，避免并发 push 互相干扰。
- GitHub Actions 额度/计费阻塞仍在：实际触发类 AC（AC-001～AC-003、AC-005 的 run 证据）在额度未恢复时只能做配置与 `gh workflow view` 级校验，实际 run 证据待恢复后复核。
- 私有仓库免费额度 2,000 分钟/月（以 GitHub 账单页为准）；本 CR 目标是把推送级消耗压到额度内，不替代付费。（2026-12-31 仓库已改 public，标准 runner 分钟免费）
- T-001 阻塞已解除：2026-12-31 lead 在 `.opencode/agents/fullstack-dev.md` 增加 `.github/workflows/progress.yml` edit allow，fullstack-dev 应用补丁并推送 `32830df`。
- 未线上观察项：AC-002 连续推送取消旧 run、AC-003「只改非忽略类 *.md（如 deploy 文档）→ admin-e2e skipped」场景（本地 19 用例已覆盖）；`changes` job 每次 run 约 +1 计费分钟（公开仓库免费，可接受）。
- 观察：仓库存在自动 `Dependabot Updates` workflow run（有 failure），不属本次范围。

## 收尾记录（验收通过后填写）

- 验收结论：通过（用户 / 2026-12-31 / 对话确认，原话「FEAT-007 验收通过」）；阶段 4 = approved。
- 交付摘要：FEAT-007 CR-001 方案 B 落地——`.github/workflows/ci.yml` 增加 `concurrency: ci-${{ github.ref }}` + `cancel-in-progress: true`、push `paths-ignore` 9 个文档/流程/进度路径、新增零依赖 `changes` job（`git diff` 判定，fail-safe 保守跑 E2E）并门控 `admin-e2e`（`needs` + `if`）；`.github/workflows/progress.yml` 移除每日 `schedule`，保留 push（paths 限定）+ `workflow_dispatch`；`progress/README.md` 同步。提交：`48a7a38`、`32830df`、`6113c51`、`f20ce8d`（及报告/重试记录提交）。`verify` 与 `admin-e2e` 步骤、`deploy.yml`、业务代码、测试未改；`check.mjs` 19/19、detect 19/19、`pnpm typecheck` 通过；纯 docs/进度提交无 CI run 已线上实证。
- 遗留事项 / 后续建议：未线上直接观察 AC-002「连续 push 取消旧 run」与 AC-003「纯非忽略 `*.md` → admin-e2e skipped」（本地 19 用例覆盖，后续真实任务顺手复核）；`changes` job 每次 run 约 +1 计费分钟（公开仓库免费）；`Dependabot Updates` 自动 workflow 存在 failure run，非本次范围，可按需另开 `/bug`；仓库已 public，Actions 分钟免费，付费计划非必需。

## 事件日志

- 2026-12-31：用户开通 VISA 线上卡准备解决 Actions 额度问题，并选择按流程先做一次 CI 用量优化。lead 核实 `.github/workflows/ci.yml`（无 paths-ignore、无 concurrency、verify + admin-e2e 两 job）、`progress.yml`（每日定时）、`deploy.yml`（已有 paths-ignore）与 FEAT-006 交付记录（每任务多次 push、CI 计费/额度失败），创建 FEAT-007 轻量工作区与 `07-changes/CR-001.md`（根因、方案 A/B/C、AC-001～AC-005、T-001）。状态：修复方案确认 = awaiting_user，以输入框卡片等待用户确认。
- 2026-12-31：用户输入框卡片确认：Q-001 方案 B、Q-002 progress.yml 改为仅 push + 手动（移除每日定时）、Q-003 认可 AC-001～AC-005 与范围、Q-004 不需要原型。CR 与 STATUS 记录「修复方案确认 = approved」（确认人：用户 / 2026-12-31 / 输入框卡片确认）；阶段 1 原型 = waived、阶段 2 方案 = waived（轻量修复）。建议 `/build FEAT-007 T-001`。
- 2026-12-31：用户将仓库改为 public（lead 已核实 Public 标记与 Actions run #131/#132 恢复运行），并回复「做这个」执行 FEAT-007。lead 校验修复方案 = approved，派发 fullstack-dev（加载 tdd-implementation）实施 T-001（`ci.yml` concurrency + push paths-ignore + `admin-e2e` 路径条件；`progress.yml` 移除每日定时，保留 push + 手动），T-001 = doing。
- 2026-12-31：fullstack-dev 返回 T-001 部分完成：`ci.yml` 已改并推送（`48a7a38`、`348fb0f`、`b1304aa`），lead 已核对 `.github/workflows/ci.yml` 内容与 `05-delivery/T-001-report.md`（校验证据、报告补丁、CI 记录齐全）。AC-001 线上实证（纯 docs 提交未产生 run）、AC-002/AC-003 配置级+本地 19 用例通过、AC-005 满足；**AC-004 阻塞**：`.github/workflows/progress.yml` 的 edit 被 fullstack-dev 权限规则拒绝（只 allow 了 ci.yml），未绕过。待用户放行权限后重派应用补丁（或用户手工应用 §5.2），并同步更新 `progress/README.md:52`（lead 收尾时改）。
- 2026-12-31：用户回复「基于build更改，不要用lead角色」；fullstack-dev 重试仍被权限拒绝（报告记录 `15bb085`/`e6abca1`）。用户授权后 lead 在 `.opencode/agents/fullstack-dev.md` permissions 中加入 `.github/workflows/progress.yml` edit allow；重派 fullstack-dev 成功应用 `progress.yml` 补丁（移除 schedule、更新注释，其余不变）并推送 `32830df`（ci）、`6113c51`（报告完成）；`check.mjs` 19/19 passed、`gh workflow view "Progress Dashboard"` 远端已无 schedule；`32830df` 无 CI run（命中 paths-ignore）。lead 已更新 `progress/README.md`（移除每日 09:00 定时说明）并交 fullstack-dev 提交。T-001 = done；阶段 3 完成，待用户 `/accept FEAT-007`。
- 2026-12-31：用户执行 `/accept FEAT-007`；lead 起草 `06-acceptance/uat-checklist.md`（UAT-001～UAT-005 对应 AC-001～AC-005，实际结果/结论留空）与 `signoff.md`（未预填通过）；阶段 4 = awaiting_user，等待用户执行验收并回复通过/不通过。
- 2026-12-31：用户回复「FEAT-007 验收通过」；阶段 4 用户验收 = approved（确认人：用户 / 2026-12-31 / 对话确认）；`signoff.md` 按用户指示代录通过并注明；写入收尾记录；`progress/progress-data.json` 更新 M1-03 证据/备注并运行 `pnpm progress:generate` / `progress:check`；收尾文档提交由 fullstack-dev 完成。工作项关闭。
