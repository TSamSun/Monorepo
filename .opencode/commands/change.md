---
description: 变更请求：记录 CR、评估对需求/验收标准的影响并标记需重新确认的门禁
agent: delivery-lead
---

处理功能变更请求：$ARGUMENTS

1. 从参数解析 `FEAT-ID` 与变更描述。缺少 FEAT-ID 或变更描述不足以理解诉求时，用 `question` 向用户确认，不要编造。若参数看起来不像变更请求（例如只是状态询问），按用户真实意图处理并说明；无法判断时先问。
2. 加载技能 `delivery-workflow`，读取 `STATUS.md`、`00-brief.md`、`01-requirements/*` 与已有 `07-changes/` 目录。检查功能目录存在；不存在的 FEAT-ID 提示应先 `/feature`。
3. 确定下一个 CR 编号（`07-changes/` 下现有 `CR-xxx.md` 最大编号 + 1，三位数字），创建 `docs/features/<FEAT-ID>/07-changes/CR-xxx.md`，记录：CR 编号、日期、提出人（用户）、状态 `open`、用户原始请求（尽量保留原话）、背景与已知事实、待评估影响占位章节。不要预填「已批准」或「已实现」。
4. 用 `subagent` 启动 `analyst` 做影响分析（不直接改代码或设计）。提示必须自包含：功能 ID、这是变更请求 `CR-xxx`（不是首次需求开发）、CR 文件路径、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、`01-requirements/*`、CR 文件，以及涉及影响判断时的 `03-design/architecture.md`、`04-plan/tasks.md`、`02-prototype/*`、`05-delivery/*`）、要求加载技能 `requirements-analysis`、任务（评估变更对目标/范围/用户故事/AC/待确认问题的影响；更新 `01-requirements/` 中受影响内容且保持已有编号连续、不重排未受影响的 AC；把「受影响 US/AC、对设计/原型/任务/测试/交付/UAT 的潜在影响、建议重走的阶段与命令、建议的门禁重新确认清单、新增待确认问题」写入 CR 文件的「影响分析」章节并更新状态为 `analyzed`（或 `blocked` 如有阻塞问题））、约束（只写 `docs/features/<FEAT-ID>/01-requirements/` 与 `07-changes/CR-xxx.md`；不改 `STATUS.md`、设计、代码；不直接向用户提问），以及汇报格式。
5. 子代理返回后校验 CR 文件与受影响的 `01-requirements/` 文件已更新且包含影响分析；缺失则如实报告并按需重新启动补齐。
6. 更新 `STATUS.md`：把受影响的门禁/阶段（依据 CR 影响分析与本次变更实际波及范围；例如需求变更至少使 G1 及之后未完成或已依赖该需求的阶段变为 `changes_requested`）状态改为 `changes_requested`，备注指向 `CR-xxx`；已批准且未被撤销的记录不要删除（在备注说明需重新确认），追加事件日志与当前建议命令。
7. 按「汇报模板」向用户简报：CR 文件路径、变更摘要、受影响的 US/AC 与阶段、需要重新确认的门禁、新增待确认问题、建议下一步命令（如 `/req <FEAT-ID>`、`/design`、`/plan`、`/build`、`/accept`）。到此停下，等待用户决定；不要自动推进任何阶段。
