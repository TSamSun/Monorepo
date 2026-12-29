---
description: Bug / 轻量修复（lead 分析 + fullstack-dev 修复）：先分析给出修复方案，用户确认后修复 + 回归测试，最后用户验证；跳过原型
agent: lead
---

处理 bug 或轻量修复请求：$ARGUMENTS

1. 解析 `FEAT-ID` 与问题描述。缺少 ID、问题描述不足或参数不像 bug/修复请求时，用 `question` 向用户确认，不要编造。检查 `docs/features/<FEAT-ID>/` 是否存在：
   - 存在：读取 `STATUS.md`、`00-intake/intake-sheet.md`、`03-design/plan.md`、`07-changes/` 已有 CR 与 `05-delivery/` 清单。
   - 不存在：按轻量工作区创建 `STATUS.md` 与 `07-changes/CR-001.md`（档位/类型：bug）。
2. 加载技能 `delivery-workflow`。**先分析，不改代码**（读相关代码/文档/日志，必要时启动 `explore` 子代理），在 `docs/features/<FEAT-ID>/07-changes/CR-xxx.md`（下一个三位序号）写入：
   - CR 编号、日期、提出人（用户）、类型（bug / 轻量修复）、用户原始请求（尽量保留原话）；
   - 问题复述、现状、根因分析、影响面（模块/页面/接口/数据）；
   - 修复方案（改哪些文件/模块、关键改动点、明确不做的事）；
   - 回归测试点（要新增/修改哪些测试、需跑哪些命令）；
   - 验收标准（`AC-xxx`，接续功能已有编号；新工作区从 AC-001 起）；
   - 修复任务（`T-xxx`，接续编号；每张含标题、范围、覆盖 AC、依赖、DoD、验证方式）；阶段豁免说明（跳过原型；需求分析如已有本地 CR 则不需要单独原型确认）。
3. 更新 `STATUS.md`：任务表追加修复任务行（状态 `todo`，备注 `CR-xxx`），追加事件日志（若为新建工作区则按 status-template 创建并写明阶段 0/确认项）。向用户展示分析结论与修复方案，**停下等待用户确认修复方案**：需要确认的题目 ≤ 4 题时直接用 `question` 工具在输入框弹出选择卡片（如「同意该修复方案 / 需调整 / 其他」）；> 4 题时生成确认单 JSON 并用 `node .opencode/tools/confirm-sheet.mjs` 让用户在页面确认；也可由用户在对话中明确回复。
4. 用户确认后：在 CR 与 `STATUS.md` 记录「修复方案确认 = `approved`」（日期、确认人、确认方式；用户补充意见写入 CR），当前阶段「3 开发与测试（bug 修复）」，建议命令 `/build <FEAT-ID> <T-xxx>`；追加事件日志。到此停下，不要自动启动 `fullstack-dev`（除非用户在同一消息中明确要求继续）。
5. 修复由 `fullstack-dev` 通过 `/build` 完成（先写/补回归测试再修复、自查 `pnpm test` / `pnpm typecheck` / `pnpm build`、commit、`git push origin main`、回填 CI 状态）。之后引导用户验证：
   - 用户回复「验证通过」：在 `STATUS.md` 记录用户验证 = `approved`（日期、原话要点）并收尾（同 `/accept` 第 5 步：收尾记录、progress 看板、收尾文档提交）；
   - 用户表示未修复或仍异常：记录 `changes_requested` 与原话要点，回到第 2 步在 CR 中补充分析并重新给出修复方案。
6. 核心原则：任何 bug 都必须先有分析与修复方案并经用户确认，再修改代码；不得跳过分析直接改代码，也不得用原型阶段拉长 bug 修复流程。
