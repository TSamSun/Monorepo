---
description: 阶段 5 独立验证单个任务（verifier）并产出 QA 报告与 PASS/FAIL 结论
agent: delivery-lead
---

独立验证已实现的任务：$ARGUMENTS

1. 解析 `FEAT-ID` 与可选 `T-xxx`。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md` 与任务表：
   - 指定 `T-xxx`：确认该任务存在且有对应实现报告 `05-delivery/<T-xxx>-impl.md`。
   - 未指定：从 `STATUS.md` 任务表中找状态为「待验证」的任务；若恰好一个则选它，多个或没有则用 `question` 请用户指定。
   - 缺少实现报告时停下说明，应先执行 `/build <FEAT-ID> <T-xxx>`。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `verifier`。提示必须自包含：功能 ID、任务 ID 与标题、覆盖的 AC 列表、档位（`L0`/`L1` 或完整流程）、必读文件（完整流程：`AGENTS.md`、`00-brief.md`、`01-requirements/acceptance-criteria.md`、`03-design/*`、`02-prototype/*`、`04-plan/tasks.md` 中该任务、`05-delivery/<T-xxx>-impl.md`、`STATUS.md`；轻量通道：`AGENTS.md`、`00-brief.md`、`STATUS.md`、`07-changes/CR-xxx.md` 中该任务卡与轻量 AC、`05-delivery/<T-xxx>-impl.md`），要求加载技能 `verification-and-review`，产出 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-qa.md`（含结论、验证环境/分支、AC 对照表、按严重级别的问题、实际命令与结果、测试质量评估、残余风险），约束（只读生产代码；如需补测仅可改 `tests/**` 并在报告中说明；不改实现、需求、设计、配置；不 commit/push/切分支；不向用户提问），以及汇报格式。提醒它独立运行测试，不要只信实现报告；轻量通道还应要求核对是否越出档位标准（越界时在 QA 报告标注「档位越界」并给 `FAIL`）。
4. 子代理返回后读取 `05-delivery/<T-xxx>-qa.md`，核对结论为 `PASS` / `PASS_WITH_NOTES` / `FAIL`（或 `NOT_VERIFIED`），抽查 AC 对照表与发现是否有具体位置和证据；报告缺失或结论不明确时，按 `FAIL`/未完成处理并如实报告。
5. 更新 `STATUS.md` 任务表：写入 QA 结论；`PASS` 或 `PASS_WITH_NOTES` → 状态「已验证，可 `/ship`」，建议命令 `/ship <FEAT-ID> <T-xxx>`；`FAIL` → 状态「需修复」，列出阻塞缺陷编号，建议命令 `/build <FEAT-ID> <T-xxx>`（修复后重新验证）。同步更新 `04-plan/tasks.md` 中该任务状态（PASS 时 `done`，FAIL 时保留 `in_progress` 并注明）；轻量通道改为更新 `07-changes/CR-xxx.md` 中的任务卡状态，若 QA 报告标注「档位越界」则状态写「需修复（档位越界）」、向用户说明越界内容与升级建议（改走完整流程或由用户明确豁免并记录），不要建议 `/ship`。追加事件日志。不要写 G5 或后续门禁。
6. 按「汇报模板」向用户简报：结论、逐条 AC 结果（通过/未通过/未验证）、阻塞与主要缺陷、测试命令摘要、QA 报告路径与残余风险。到此停下：不要自动启动 `implementer` 或 `release-engineer`。
