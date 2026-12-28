---
description: 阶段 3 技术方案设计（architect）→ 门禁 G3
agent: delivery-lead
---

为功能执行阶段 3「技术方案设计」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件：阶段 2「原型（G2）」为 `approved`（或用户在本条消息中明确确认 G2，则先按用户原话更新记录），且 `02-prototype/` 文档与 `prototypes/<FEAT-ID>/index.html` 存在。不满足则停下说明缺什么。若阶段 3 为 `changes_requested`，告诉子代理返工项。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `architect`。提示必须自包含：功能 ID、阶段 3、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、`01-requirements/` 全部、`02-prototype/` 全部与 `prototypes/<FEAT-ID>/index.html`），要求加载技能 `tech-design`，产出 `docs/features/<FEAT-ID>/03-design/` 下 `architecture.md`、`api-contract.md`、`data-model.md`、`test-strategy.md`、`adr/ADR-xxx-*.md`（按需 `open-issues.md`），约束（只写 `03-design/`；不改需求、原型、代码、配置、`STATUS.md`；不直接向用户提问），以及汇报格式与 G3 自检。提醒：本仓库若尚无技术栈，须给出明确选型建议、替代方案与 ADR，并把需用户确认的决策列入 G3；涉及库/框架易变事实须用 Context7 或官方文档核实并给出来源与访问日期。
4. 子代理返回后校验：四个必需 md 存在且非空；存在 `adr/` 且至少有一个 ADR（或文档明确说明无独立决策）；检查 `architecture.md` 与 `test-strategy.md` 是否含 P0 AC 的对照/覆盖；检查 `open-issues.md` 是否有阻塞项。不合格时如实报告并按需重新启动子代理补齐。
5. 校验通过后更新 `STATUS.md`：阶段 3 状态改为 `awaiting_user`，当前阶段改为「3 技术方案：待用户确认 G3」，建议命令 `/plan <FEAT-ID>`，追加事件日志；不要写 `approved`。
6. 按「汇报模板」向用户简报：产出文件、推荐方案摘要与关键 ADR、技术栈/依赖选型与需用户决策点、AC 覆盖、风险/假设/待确认问题、G3 清单。若存在阻塞性 `open-issues.md`，明确标出并说明它们必须在 G3 决定。到此停下等待用户确认 G3。
