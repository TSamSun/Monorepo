---
description: 阶段 2 开发方案（architect）：技术栈、模块改动影响、任务拆分与计划、风险；用户只确认核心
agent: lead
---

为功能执行阶段 2「开发方案设计」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件：阶段 0「需求确认」为 `approved`，且阶段 1「原型」为 `approved` 或 `waived`（无需原型）。不满足则停下说明缺什么。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `architect`。提示必须自包含：功能 ID、阶段 2、必读文件（`AGENTS.md`、`00-intake/intake-sheet.md`、`00-intake/answers.json`、`STATUS.md`、`02-prototype/` 全部与 `prototypes/<FEAT-ID>/index.html`（如有）），要求加载技能 `tech-design`，产出 `docs/features/<FEAT-ID>/03-design/plan.md`（核心：方案概述、技术栈/选型、功能改动点与模块影响、任务拆分 `T-xxx` 与开发计划、`AC → 任务` 矩阵、主要风险）与 `details.md`（接口契约、数据模型、测试策略、关键实现细节与 ADR，留档不要求用户确认），约束（只写 `03-design/`；不改分析单、原型、代码、配置、`STATUS.md`；不直接向用户提问），以及汇报格式与确认清单自检。提醒：涉及库/框架易变事实须用 Context7 或官方文档核实并给出来源与访问日期。
4. 子代理返回后校验：`plan.md` 与 `details.md` 存在且非空；`plan.md` 含技术栈/选型、功能改动影响、任务拆分（每个任务有 ID、范围、覆盖 AC、依赖、测试/DoD）与风险，`AC → 任务` 矩阵覆盖全部 P0 AC；`details.md` 含接口/数据模型/测试策略或注明不适用。不合格时如实报告并重新启动子代理补齐。
5. 校验通过后更新 `STATUS.md`：阶段 2 状态 = `awaiting_user`，同步任务表（来自 `plan.md` 的任务，状态 `todo`），当前阶段「2 开发方案：待用户确认」，建议命令 `/build <FEAT-ID> <T-xxx>`，追加事件日志；不要写 `approved`。
6. 按「汇报模板」向用户简报，**只展示需要用户确认的核心内容**：技术栈/选型、功能改动点与模块影响、任务拆分与开发计划、主要风险；说明接口契约/数据模型等细节已在 `details.md` 留档、不需要逐项确认。核心确认通常不超过 4 题，用 `question` 工具在输入框弹出选择卡片（如「确认方案 / 需调整 / 其他」＋必要说明）；超过 4 题时生成确认单 JSON 用本地页面确认，也可由用户对话明确回复。到此停下等待用户确认。用户确认后记录阶段 2 = `approved`（日期、确认人、确认方式；若有豁免/调整按原话记录），提示 `/build <FEAT-ID> T-001`。
