---
description: 阶段 3 全栈开发与测试（fullstack-dev）：先测试后实现、自查、自动 commit + push、回填 CI；无用户门禁
agent: lead
---

启动全栈开发子代理实现任务：$ARGUMENTS

1. 解析 `FEAT-ID` 与可选 `T-xxx`。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件：阶段 2「开发方案」为 `approved`（或 `/bug` 的修复方案已确认、任务在 `07-changes/CR-xxx.md` 中）。不满足则停下说明缺什么、应先执行 `/design` 或 `/bug`。
3. 确定目标任务（任务定义来源：功能任务在 `03-design/plan.md` 的任务拆分；bug 修复任务在 `07-changes/CR-xxx.md`）：
   - 指定 `T-xxx`：确认任务存在并检查依赖任务是否已完成（`STATUS.md` 任务表为已完成/已推送）。依赖未完成或任务不存在时停下说明；若任务已是已完成状态，用 `question` 确认用户是要返工/修复哪个问题后再继续。
   - 未指定：读取 `STATUS.md` 任务表与任务定义，选择依赖已完成、状态为 `todo` 的第一个任务；多个可做任务且顺序不明确（或没有可做任务）时，用 `question` 请用户指定，不要猜测。
4. 加载技能 `delivery-workflow`，用 `subagent` 启动 `fullstack-dev`。提示必须自包含：功能 ID、任务 ID 与标题、任务来源（功能任务或 bug 修复）、必读文件（`AGENTS.md`、`STATUS.md`；功能任务加 `03-design/plan.md` 中该任务、`03-design/details.md`、`00-intake/intake-sheet.md` 中覆盖的 AC、`02-prototype/`（如有）；bug 任务加 `07-changes/CR-xxx.md` 中的修复方案、AC 与任务）、要求加载技能 `tdd-implementation`，产出为任务范围内的代码/测试改动与 `docs/features/<FEAT-ID>/05-delivery/<T-xxx>-report.md`，约束（不改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型文档；遵循 TDD 并真实记录命令与结果；在 `main` 上 commit 并 `git push origin main`；不建分支/PR、不 force push；发现超出方案范围时停下并在报告与汇报中标注），以及汇报格式。若本次是修复已有失败/缺陷，把失败信息或缺陷描述一并写入提示。
5. 子代理返回后校验：
   - `05-delivery/<T-xxx>-report.md` 存在且非空，含变更摘要、测试命令与结果、自查证据、提交哈希、推送状态、CI 状态；
   - 用只读 git 命令（`git status --short --branch`、`git log --oneline -3`）核对提交并确认没有越界修改受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc` 或上游分析/方案文档被改动时如实标出）；
   - 若报告显示阻塞、测试失败、推送失败、CI 失败或超出方案范围，按实际情况记录，不要把任务标为已完成。
6. 更新 `STATUS.md`：任务表写入报告路径、状态（已推送/CI 状态；阻塞写「阻塞：<原因>」；超出范围写「需确认：超出方案范围」）、提交哈希与 CI 状态；追加事件日志；当前阶段「3 开发与测试」；若全部任务已推送且 CI 通过，建议命令 `/accept <FEAT-ID>`，否则建议下一个 `/build <FEAT-ID> <T-xxx>`（CI 失败时提示 `/build` 修复）。
7. 按「汇报模板」向用户简短汇报：任务与状态、修改/新增文件、测试与自查摘要、提交哈希/推送/CI 状态、偏差或风险、下一步。**本阶段无用户确认门禁**，不要要求用户逐任务确认。
