# FEAT-007 用户验收清单（UAT）：CI 用量优化

- 功能 ID：FEAT-007（`/bug` 轻量修复，来源 `07-changes/CR-001.md`，方案 B）
- 交付版本：`main` 最新（关键提交 `48a7a38` ci.yml、`32830df` progress.yml、`6113c51` 报告、`f20ce8d` progress/README.md）
- 验收人：用户（由你本人执行并填写「实际结果 / 结论」；lead 不代填）
- 环境：GitHub 网页 `https://github.com/TSamSun/Monorepo`（仓库已 public）+ 本地仓库 `D:\Monorepo`

## AC → UAT 对照

| UAT | 覆盖 AC | 检查内容 | 前置条件 | 操作步骤 | 预期结果 | 实际结果 | 结论 | 备注 |
|---|---|---|---|---|---|---|---|---|
| UAT-001 | AC-001 | 纯文档提交不触发 CI；代码路径仍触发 | 能访问 GitHub Actions 页面 | 1) 打开 `https://github.com/TSamSun/Monorepo/actions`，查看提交 `348fb0f`、`15bb085`、`e6abca1`、`f20ce8d`（仅 `docs/**` 或 `progress/**`）：列表中应没有它们的 CI / Build & Deploy run；2) 本地打开 `.github/workflows/ci.yml`，确认 `on.push.paths-ignore` 含 `docs/**`、`prototypes/**`、`.opencode/**`、`progress/**`、`PROGRESS.md`、`README.md`、`AGENTS.md`、`opencode.jsonc`、`.github/workflows/progress.yml`；3) 对照 `48a7a38`/`457cd76`（改 ci.yml / deploy 文档）有 CI run | 纯文档/进度提交无 run；改代码/配置/`.env.example` 的提交仍触发 CI |  | 通过 / 不通过 / 阻塞 |  |
| UAT-002 | AC-002 | 同一分支连续推送取消旧 run | 能查看 Actions 页面 | 1) 本地查看 `.github/workflows/ci.yml` 顶层：`concurrency.group: ci-${{ github.ref }}`、`cancel-in-progress: true`；2) （可选，需真实连续两次代码推送）在 Actions 页面观察同一分支旧 run 显示 cancelled | 配置符合预期；如观察到连续推送，旧 run 被取消 |  | 通过 / 不通过 / 阻塞 | 线上取消未直接观察，属于可选复核项 |
| UAT-003 | AC-003 | `admin-e2e` 仅在代码相关路径变化时运行，纯文档时跳过且 workflow 成功 | 能查看 Actions 页面 / workflow 文件 | 1) 本地查看 `.github/workflows/ci.yml`：存在 `changes` job（`Detect changed paths`）与 `admin-e2e` 的 `needs: changes` + `if: needs.changes.outputs.run_e2e == 'true'`；`verify` 步骤未改；2) 查看 `48a7a38` 的 CI run（`52939323751`）：`Detect changed paths` success、`Admin E2E` 被排队/运行（run_e2e=true）；3) （可选）如有仅改非忽略类文档（如 `deploy/**` 下 `.md`）的推送，查看该 run 中 `Admin E2E` 为 skipped 且 workflow 成功 | 配置与 run 行为符合预期；纯文档时 admin-e2e 跳过、workflow 仍成功 |  | 通过 / 不通过 / 阻塞 | 纯文档跳过场景由本地 19 用例覆盖，线上可选复核 |
| UAT-004 | AC-004 | `progress.yml` 移除每日定时，保留 push + 手动触发 | 本地仓库 | 1) 打开 `.github/workflows/progress.yml`：`on` 仅含 `workflow_dispatch` 与 `push`（`branches: [main]` + 4 个 paths），无 `schedule`/`cron`；`permissions`/`concurrency`/`refresh` 步骤（生成、`[skip ci]` 机器人提交、Summary）未变；2) 在 Actions 页面点 `Progress Dashboard` → `Run workflow`（手动触发一次），观察运行成功（或确认它可被手动触发）；3) 查看 `https://github.com/TSamSun/Monorepo/blob/main/progress/README.md` 自动同步机制小节不再写「每天 09:00 定时」 | 无 schedule；手动/ push 触发可用；README 已同步 |  | 通过 / 不通过 / 阻塞 |  |
| UAT-005 | AC-005 | 不改业务代码与测试；workflow 可识别；报告齐全 | 本地仓库 | 1) 本地执行 `git show --stat 48a7a38`、`git show --stat 32830df`：仅改动 `.github/workflows/ci.yml` / `.github/workflows/progress.yml`；2) 打开 `docs/features/FEAT-007/05-delivery/T-001-report.md` 确认含改动、校验（check.mjs 19/19、detect 19/19、`pnpm typecheck`）、提交哈希、CI 状态；3) （可选）在 Actions 页面确认 CI 与 Progress Dashboard 两个 workflow 均正常显示 | 改动范围仅两个 workflow 文件；报告证据齐全 |  | 通过 / 不通过 / 阻塞 |  |

## 冒烟 / 回归项

- **冒烟-1**：下一次真实的代码 push（`apps/**`、`tests/**`、`package.json` 等）在 Actions 页面应运行 `Detect changed paths` + `Typecheck & Build` + `Admin E2E`；`typecheck`/`build` 结果不因本次改动而变化。
- **冒烟-2**：下一次真实修改 `progress/progress-data.json` 并 push 时，`Progress Dashboard` 自动运行并刷新看板（https://monorepo-progress.vercel.app/ 可访问）；无人为修改时不应再有每日 09:00 的空跑 run。
- **冒烟-3**：`Build & Deploy` 在纯文档提交上不触发（`paths-ignore` 既有行为未被破坏）。
- **探索性检查建议**：在 Actions 页面筛选近期 run，确认不再出现「纯 docs 提交也跑全量 CI」的重复消耗；`Dependabot Updates` 自动 workflow 的失败（非本次范围）可另开 `/bug` 处理。

## 验收结论（由用户填写）

- 总体结论（通过 / 有条件通过 / 不通过）：通过（用户对话确认「FEAT-007 验收通过」，lead 按用户指示代录）
- 未关闭问题：无
- 验收日期：2026-12-31
- 验收人：用户
