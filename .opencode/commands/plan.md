---
description: 阶段 4 功能实现计划（planner）→ 门禁 G4
agent: delivery-lead
---

为功能执行阶段 4「功能实现计划」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件：阶段 3「技术方案（G3）」为 `approved`（或用户在本条消息中明确确认 G3，则先按用户原话更新记录），且 `03-design/` 四个必需文档存在。不满足则停下说明缺什么。若阶段 4 为 `changes_requested`，告诉子代理返工项。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `planner`。提示必须自包含：功能 ID、阶段 4、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、`01-requirements/` 的 `acceptance-criteria.md` 与 `user-stories.md`、`02-prototype/`、`03-design/` 全部含 ADR 与 `open-issues.md`），要求加载技能 `implementation-plan`，产出 `docs/features/<FEAT-ID>/04-plan/` 下 `tasks.md` 与 `risks.md`（按 `references/tasks-template.md`，每个任务含 ID、优先级/规模、状态 `todo`、覆盖 AC、依赖、范围、测试要求、DoD、风险；附 `AC → 任务` 矩阵），约束（只写 `04-plan/`；不改上游文档、代码、配置、`STATUS.md`；不直接向用户提问），以及汇报格式与 G4 自检。
4. 子代理返回后校验：`tasks.md`、`risks.md` 存在且非空；抽查每个任务有 ID、覆盖 AC、依赖、测试与 DoD；核对 `AC → 任务` 矩阵是否覆盖全部 P0 AC；检查有无循环依赖或未拆分的 L 任务；检查 G4 是否有阻塞性待确认项。不合格时如实报告并按需重新启动子代理补齐。
5. 校验通过后更新 `STATUS.md`：
   - 阶段 4 状态改为 `awaiting_user`，当前阶段改为「4 实现计划：待用户确认 G4」，建议命令 `/build <FEAT-ID> T-001`，追加事件日志；不要写 `approved`。
   - 把 `04-plan/tasks.md` 中的任务同步到 `STATUS.md` 的「任务」表（列为：任务、状态、实现报告、QA 结论、提交 / 推送、CI、备注；任务状态初始 `todo`），确保两处编号一致。
6. 按「汇报模板」向用户简报：产出文件、任务总览与建议顺序、AC 覆盖、阻塞项/关键风险/待确认问题、G4 清单。到此停下等待用户确认 G4，不要启动 `implementer`。
