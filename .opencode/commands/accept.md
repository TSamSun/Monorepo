---
description: 阶段 6 用户验收准备（uat-coordinator）并等待用户执行与签收（G6）
agent: delivery-lead
---

为功能准备用户验收（UAT）：$ARGUMENTS

1. 解析 `FEAT-ID`（若用户随命令说明了验收范围或特殊要求，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md` 与 `04-plan/tasks.md`（轻量通道为 `07-changes/CR-xxx.md` 的任务卡与轻量 AC）、`05-delivery/`：确认 G4 已通过（轻量通道为档位已确认）、各任务 QA 结论、main 推送与 CI 状态。轻量通道 L0 可省 `/accept`（push 后由用户按 CR 的 AC 目检并回复确认，在 `STATUS.md` 记录阶段 6 = `approved`）；L1 走精简版 UAT，以轻量 AC 为覆盖清单。如果仍有任务未验证、QA 为 FAIL、交付被阻塞、G5 未确认或 CI 未通过，不要假装完成：用 `question` 列出实际缺口，询问用户是以当前状态先准备验收（并说明这些缺口会进入验收前置条件/已知问题），还是先回去修复/确认交付。用户决定后把原话摘要写入 `STATUS.md` 事件日志。若用户在本条消息中已明确说明可继续，按其指示执行。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `uat-coordinator`。提示必须自包含：功能 ID、阶段 6、档位、必读文件（完整流程：`AGENTS.md`、`00-brief.md`、`STATUS.md`、`01-requirements/` 全部、`02-prototype/` 全部与原型 HTML、`03-design/architecture.md`、`04-plan/tasks.md`、`05-delivery/*-qa.md` 与 `*-delivery.md`、`README.md`、项目配置；轻量通道：`AGENTS.md`、`00-brief.md`、`STATUS.md`、`07-changes/CR-xxx.md`（轻量 AC 与任务卡）、`05-delivery/*-qa.md` 与 `*-delivery.md`、`README.md`、项目配置，缺失的 `01-requirements/`–`04-plan/` 不要求），要求加载技能 `user-acceptance`，产出 `docs/features/<FEAT-ID>/06-acceptance/` 下 `uat-plan.md`、`uat-checklist.md`、`demo-script.md`、`signoff.md`，约束（只写 `06-acceptance/`；不改代码、配置、需求/设计/计划、`STATUS.md`；不预填通过、不代替用户签收；不直接向用户提问；运行方式只写可确认的命令，否则标「待用户确认」），以及汇报格式。
4. 子代理返回后校验四个文件存在且非空，抽查：P0 AC 是否全部有 `UAT-xxx` 对应、清单的「实际结果/结论」与 `signoff.md` 结论是否留空、是否列出已知缺陷与阻塞项、运行方式是否注明前置条件。不合格时如实报告并按需重新启动子代理补齐。
5. 更新 `STATUS.md`：阶段 6 状态改为 `awaiting_user`，当前阶段改为「6 用户验收：待用户执行并签收 G6」，备注 UAT 入口文件与已知阻塞/缺陷，追加事件日志。若用户在本次消息中已明确给出验收结论（如「验收通过」），按第 6 步记录。
6. 按「汇报模板」向用户简报：产出文件与验收入口（先读 `uat-plan.md`，按 `demo-script.md` 与 `uat-checklist.md` 执行，最后填 `signoff.md`）、P0 AC 覆盖与缺口、前置条件与已知风险、G6 准备自检。**不得替用户签收**：到此停下，等待用户执行并给出结论。
   - 用户明确表示「验收通过」后：在 `STATUS.md` 阶段 6 写 `approved`、日期、确认人（用户），记录用户原话要点，追加事件日志；如用户明确要求，按其原话代录到 `signoff.md`（注明由 delivery-lead 按用户指示记录），否则提醒用户在 `signoff.md` 签字确认。
   - 用户表示「验收不通过」或提出缺陷：在 `STATUS.md` 记录 `changes_requested` 与用户原话要点，建议执行 `/change <FEAT-ID> <变更或缺陷描述>`。
