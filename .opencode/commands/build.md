---
description: 阶段 5 实现单个任务（implementer，TDD）并产出实现报告
agent: delivery-lead
---

为实现计划中的任务执行编码：$ARGUMENTS

1. 解析 `FEAT-ID` 与可选 `T-xxx`。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件（满足其一）：① 阶段 4「实现计划（G4）」为 `approved`（或用户在本条消息中明确确认 G4，则先按用户原话更新记录），且 `04-plan/tasks.md` 存在；② 轻量通道：档位为 `L0`/`L1` 且已由用户确认（档位行为 `approved`，新功能阶段 1–4 已记 `waived`），目标任务卡在 `07-changes/CR-xxx.md` 中。不满足则停下说明缺什么、应先执行 `/plan`、确认 G4 或先 `/tweak`。
3. 确定目标任务（任务定义来源：完整流程为 `04-plan/tasks.md`，轻量通道为 `07-changes/CR-xxx.md` 中的任务卡）：
   - 指定 `T-xxx`：在对应任务来源文件中确认任务存在，并检查其依赖任务是否已完成（对应 QA 为 PASS/PASS_WITH_NOTES 或已交付）。依赖未完成或任务不存在时停下说明；若任务已是「已验证/已交付」状态，用 `question` 确认用户是要返工/修复哪个问题后再继续。
   - 未指定：读取 `STATUS.md` 任务表与对应任务来源文件，选择依赖已完成、状态为 `todo` 的第一个任务；同时存在多个可做任务且顺序不明确（或没有可做任务）时，用 `question` 请用户指定，不要猜测。
4. 加载技能 `delivery-workflow`，用 `subagent` 启动 `implementer`。提示必须自包含：功能 ID、任务 ID 与标题、档位（`L0`/`L1` 或完整流程）、必读文件（完整流程：`AGENTS.md`、`04-plan/tasks.md` 中该任务、`04-plan/risks.md`、`01-requirements/acceptance-criteria.md` 中覆盖的 AC、`03-design/` 相关文档、`02-prototype/` 与原型中相关视图、`STATUS.md`、已有实现报告（若为修复/返工）；轻量通道：`AGENTS.md`、`00-brief.md`、`STATUS.md`、`07-changes/CR-xxx.md` 中该任务卡与轻量 AC/验证方式），要求加载技能 `tdd-implementation`，产出为任务范围内的代码/测试改动与 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-impl.md`，约束（不改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、需求/设计/计划文档；不 commit/push/切分支；不向用户提问；遵循 TDD，真实记录命令与结果；轻量通道发现超出档位标准时必须停下并在报告与汇报中标注「档位越界」），以及汇报格式。若本次是修复已有 FAIL，把 QA 报告的阻塞问题一并写入提示。
5. 子代理返回后校验：
   - `05-delivery/<T-xxx>-impl.md` 存在且非空，含变更摘要、测试命令与结果、偏差说明；
   - 用只读 git 命令（`git status --short --branch`、`git diff --stat`）查看实际改动范围，确认没有越界修改受保护文件（发现 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc` 或上游需求/设计/计划被改动时如实标出）；
   - 若实现报告显示阻塞、测试失败或未完成，按实际情况记录，不要把任务标为已完成。
6. 更新 `STATUS.md`：`docs/features/<FEAT-ID>/05-delivery/<T-xxx>-impl.md` 写入任务表「实现报告」列，状态改为「待验证」（若报告被阻塞则写「阻塞：<原因>」；若报告标注「档位越界」则写「需修复（档位越界）」，向用户说明越界内容与升级建议并停下），追加事件日志，当前建议命令 `/verify <FEAT-ID> <T-xxx>`。同步更新 `04-plan/tasks.md` 对应任务状态为 `in_progress` 或 `todo`（不标 `done`，最终状态由验证/交付决定）；轻量通道改为更新 `07-changes/CR-xxx.md` 中的任务卡状态（不标 `done`）。
7. 按「汇报模板」向用户简短汇报：任务与状态、修改/新增文件、测试与验证摘要、偏差或风险、下一步 `/verify <FEAT-ID> <T-xxx>`。到此停下，不要自动启动 `verifier`。
