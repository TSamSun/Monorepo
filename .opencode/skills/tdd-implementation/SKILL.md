---
name: TDD Implementation
description: 全栈开发与测试方法论：先写失败测试再实现、自查、报告证据、在 main 提交并自动推送、回填 CI 状态
---

# 全栈开发与测试（fullstack-dev）

## 输入

- 功能任务：`03-design/plan.md` 中 `T-xxx`、`03-design/details.md`、`00-intake/intake-sheet.md`（覆盖的 `AC-xxx`）、`02-prototype/*`（如有）、`STATUS.md`。
- Bug 修复任务：`07-changes/CR-xxx.md`（修复方案、`AC-xxx`、任务）、`STATUS.md`。
- 仓库现有代码与测试。

## 步骤（TDD + 自查 + 提交推送）

1. **红**：为任务覆盖的每条 AC 写失败测试（放仓库根 `tests/`），运行确认按预期失败并记录原因。确实无法自动化（纯文档/脚手架）时说明原因并给出人工验证步骤。
2. **绿**：最小实现前后端改动，只改任务需要的文件；不顺手重构无关代码，不引入方案未批准的新依赖/服务，不修改分析单/方案/原型。
3. **自查**：目标测试 + 相关回归测试 + 仓库真实命令（`pnpm test`、`pnpm typecheck`、`pnpm build` 或任务指定命令），全部真实运行并记录结果；不伪造、不删除/跳过/弱化测试。
4. **范围守卫**：不改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型文档；只能额外写 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-report.md`。需要超出方案（新接口/数据模型/页面/权限等）时停下，在报告与汇报中标注「超出方案范围」。
5. **提交**：只暂存本任务相关文件；提交信息 `<type>(<FEAT-ID>): <summary> [<T-xxx>]`（`feat`/`fix`/`test`/`docs` 等）；不提交 `.env`、密钥、私钥或无关文件；记录提交短哈希。
6. **推送**：`git push origin main`（用户已授权自动推送）。失败（网络/无 remote/无权限）如实记录，不 force push、不改用绕过方式。
7. **CI 回填**：推送成功后执行一次 `gh run list --branch main --limit 3`（或 `gh run view <run-id> --json name,status,conclusion,url`），记录状态与链接；`gh` 不可用写「待查看」并给出 Actions 链接。CI 失败记录失败检查名与链接，提示 lead 回到 `/build` 修复。
8. **报告**：`docs/features/<FEAT-ID>/05-delivery/<T-xxx>-report.md`，包含：任务与覆盖 AC；变更摘要与文件清单；新增/修改的测试与红→绿证据；实际命令与结果摘要；偏差与超范围说明；提交哈希、推送状态；CI 状态与链接；已知限制与后续建议。

## 测试执行与等待纪律（避免拖慢低配本机）

本机为 2 vCPU / 12GB 环境，Playwright 单次可耗时数分钟，必须控制范围与等待：

- **E2E 只跑受影响的 spec 与项目**：如 `playwright test <spec> --project <name> --reporter=line`；只有任务或验收明确要求时才跑全量回归，且一次即可；不重复跑全量 `test:admin` / 双视口全矩阵；workers 保持 ≤2（2 核建议 1–2）；优先复用已有 dev server（`reuseExistingServer`），不要每次重启。
- **禁止长时间空等**：不得使用 `Wait-Process -Timeout 570`、`while (Get-Date) -lt deadline` 等干等 5–10 分钟；shell 命令前台运行并设合理超时（单条测试/构建命令一般 ≤3 分钟；超时说明范围过大，应拆 spec 或缩小范围后重跑）。
- **CI 不本地轮询**：`git push origin main` 后只执行一次 `gh run list --branch main --limit 3` 或 `gh run view <id> --json name,status,conclusion,url`；若仍是 `queued`/`in_progress`，记录 run 链接与状态即可结束，由 lead 或用户在后续需要时查询；不 `--watch`、不循环等待。
- **失败重跑先看日志**：先读失败输出定位原因再重跑，避免盲目重试长测试。
- 依赖源已由项目 `.npmrc` 指向 npmmirror 镜像，无需额外切换源。

## 提交与分支约定（单人模式）

- 只在 `main` 上 commit 与 push；不创建分支/PR、不切分支（`git switch/checkout` 禁止）、不 force push、不 `git tag`、不 `gh pr`/`gh release`、不 `git reset --hard`/`git clean`/`git rebase`。

## 确认清单（DoD）

- [ ] 每条覆盖 AC 有测试（红→绿）或明确的人工验证步骤
- [ ] `pnpm test`（相关/全量）、`pnpm typecheck`、`pnpm build` 真实运行并记录结果
- [ ] 报告含提交哈希、推送状态、CI 状态与链接
- [ ] E2E 仅运行受影响的 spec/项目（需要全量时只跑一次），未出现长时空等或 CI 循环轮询
- [ ] 无越界受保护文件改动；无密钥提交
