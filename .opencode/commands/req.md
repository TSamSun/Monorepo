---
description: 阶段 1 需求调研分析（analyst）→ 门禁 G1
agent: delivery-lead
---

为功能执行阶段 1「需求调研分析」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，将其视为本轮用户输入）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md` 与 `00-brief.md`。进入条件：`00-brief.md` 存在，且阶段 0「立项 brief」为 `approved`（若用户在本条消息中明确确认 brief，可先按用户原话更新阶段 0 为 `approved` 并记录日期与确认人）。不满足则停下说明缺什么、应先做什么。若已有 `01-requirements/` 且阶段 1 为 `changes_requested`，告诉 analyst 这是返工并在已有编号上增改。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `analyst`。提示必须自包含：功能 ID、阶段 1、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、用户补充说明），要求加载技能 `requirements-analysis`，产出目录 `docs/features/<FEAT-ID>/01-requirements/`（`PRD.md`、`user-stories.md`、`acceptance-criteria.md`、`open-questions.md`，按需 `research-notes.md`），约束（只写该目录；不改 `00-brief.md`、`STATUS.md` 或其他阶段；不直接向用户提问，问题写入 `open-questions.md`），以及要求的汇报格式与 G1 自检。
4. `analyst` 返回后用 `glob`/`read` 检查四个必需文件存在且非空，抽查：每个 P0 US 有对应 AC、AC 编号唯一、阻塞问题已标出、G1 清单是否如实填写。产出缺失或不合格时如实向用户报告缺口，可重新启动 `analyst` 补齐；不得伪称完成。
5. 校验通过后更新 `STATUS.md`：阶段 1 状态改为 `awaiting_user`（备注产出与阻塞问题），当前阶段改为「1 需求：待用户确认 G1」，设置当前建议命令为 `/proto <FEAT-ID>`，追加事件日志。不要写 `approved`。
6. 按代理定义的「汇报模板」向用户简报：产出文件、关键决策/假设、待确认问题（标阻塞与否）、风险、G1 清单。到此停下等待用户确认 G1，不要启动下一阶段。
