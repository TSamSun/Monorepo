---
description: 阶段 4 用户验收与收尾：lead 准备验收清单与运行方式，用户自己执行验收；通过后 lead 收尾
agent: lead
---

准备并记录用户验收与收尾：$ARGUMENTS

1. 解析 `FEAT-ID`。缺少时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`、`00-intake/intake-sheet.md`（验收标准 `AC-xxx`）、`03-design/plan.md`、`05-delivery/*-report.md`、`07-changes/CR-xxx.md`（如有）：确认任务均已提交/推送、CI 状态已记录。若仍有任务未完成、失败或推送阻塞，如实指出并用 `question` 询问用户是否仍以当前状态验收（记录用户原话），不要假装完成。
3. 加载技能 `delivery-workflow` 与 `user-acceptance`，直接撰写 `docs/features/<FEAT-ID>/06-acceptance/`：
   - `uat-checklist.md`：逐条 `AC-xxx` 对应的验收项（`UAT-xxx`），含前置条件、操作步骤、预期结果（来自分析单/原型，不篡改）、实际结果（留空）、结论（留空：通过/不通过/阻塞）、备注（留空）；另加回归/探索性检查建议；
   - `signoff.md`：签收单（功能 ID、验收日期、环境/提交版本、通过/有条件通过/不通过三选一留空、未关闭缺陷、备注、验收人留空）。不得预填通过。
4. 更新 `STATUS.md`：阶段 4 = `awaiting_user`，当前阶段「4 用户验收：待用户执行」，备注验收入口与已知问题，追加事件日志。按「汇报模板」向用户简报：验收清单入口、运行方式（只写能从仓库确认的命令，如 `pnpm dev`/`pnpm build`，否则标「待用户确认」）、已知风险/缺陷。**到此停下等待用户自己执行验收并回复通过/不通过**，不得替用户签收。
5. 用户回复「验收通过」后：
   - 在 `STATUS.md` 记录阶段 4 = `approved`（日期、确认人：用户、用户原话要点）；若用户明确要求，按其原话代录到 `signoff.md`（注明由 lead 按用户指示记录），否则提醒用户在 `signoff.md` 签字确认。
   - 收尾：在 `STATUS.md` 追加「收尾记录」（验收结论、交付摘要、遗留事项/后续建议）；按 `progress/README.md` 更新 `progress/progress-data.json` 并运行 `pnpm progress:generate` 与 `pnpm progress:check`（涉及项目看板时）；随后启动 `fullstack-dev` 做纯文档收尾提交（仅暂存本次文档改动，`git add` → `git commit` → `git push origin main`，不改代码与测试）。
6. 用户表示「验收不通过」或提出缺陷：在 `STATUS.md` 记录阶段 4 = `changes_requested` 与用户原话要点，建议执行 `/bug <FEAT-ID> <缺陷描述>`（轻量分析 → 修复方案确认 → 修复与回归 → 用户再验证）。
