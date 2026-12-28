---
description: 阶段 5 单人 GitHub 交付（release-engineer）：main 提交、推送（需批准）并记录 CI
agent: delivery-lead
---

为已验证的任务执行单人 GitHub 交付：$ARGUMENTS

1. 解析 `FEAT-ID` 与可选 `T-xxx`。缺少 FEAT-ID 时用 `question` 询问。未指定 `T-xxx` 时，从 `STATUS.md` 任务表找状态为「已验证，可 `/ship`」的任务；唯一则选它，否则用 `question` 请用户指定。
2. 前置检查：读取 `STATUS.md` 与 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-qa.md`，确认 QA 结论为 `PASS` 或 `PASS_WITH_NOTES`（且未标注「档位越界」）、阶段 4 已批准（轻量通道为档位已确认且任务属于已确认的轻量 CR）、实现报告存在；不满足则停下说明原因（例如需先 `/verify`、先修复缺陷或先决定档位升级）。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `release-engineer`。提示必须自包含：功能 ID、任务 ID 与标题、覆盖 AC、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、`04-plan/tasks.md` 中该任务（轻量通道为 `07-changes/CR-xxx.md` 中该任务卡与轻量 AC）、`05-delivery/<T-xxx>-impl.md`、`05-delivery/<T-xxx>-qa.md`），要求加载技能 `github-delivery`，产出 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-delivery.md`、在 `main` 上创建 Conventional Commit 提交并推送 `origin main`，约束（保持当前分支 `main`，不切换/不建分支、不创建 PR；不改生产代码与测试；不合并 PR、不 force push；发现 `.env` 或密钥必须停止；`git push origin main` 会触发用户批准，被拒绝则停下记录；不直接向用户提问），以及汇报格式。
4. 子代理返回后校验：`05-delivery/<T-xxx>-delivery.md` 存在且包含提交哈希、推送状态、CI 状态与下一步；用只读 git 命令（`git status --short --branch`、`git log --oneline -3`）核对当前分支为 `main` 与提交；若交付被阻塞（QA 不通过、用户拒绝推送、无 remote 等），如实记录阻塞点与已完成步骤。
5. 更新 `STATUS.md` 任务表：写入提交哈希、推送状态、CI 状态；推送成功则任务状态改为「已推送，待确认交付」（若推送被阻塞写「交付阻塞：<原因>」）。阶段 5 / G5 行设为 `awaiting_user`，备注「请检查 `main` 的提交与 `ci` 结果并确认交付；单人模式无 PR」，追加事件日志。
   - 用户确认交付后（`main` 已推送且 CI 通过）：把该任务状态改为「已交付」；若全部任务均已交付，将阶段 5 / G5 标为 `approved`（记录日期与确认人），并建议 `/accept <FEAT-ID>`；仍有任务未交付时保持 `awaiting_user`，提示继续剩余任务的 `/build` → `/verify` → `/ship`。
6. 按「汇报模板」向用户简报：提交哈希、推送状态、CI 状态与链接、下一步（确认交付，或 CI 失败时回到 `/build`）。到此停下，不要自动开始 `/accept`，不要代替用户确认 G5。
