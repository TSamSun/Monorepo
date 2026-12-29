---
name: User Acceptance
description: 用户验收与收尾方法论：lead 准备可执行的验收清单与签收单，用户自己执行验收；通过后记录结论并收尾（STATUS、progress、收尾文档提交），不得代签
---

# 用户验收与收尾（lead）

## 何时使用

`lead` 执行 `/accept` 或 `/bug` 用户验证通过后的收尾时加载。

## 产出（`docs/features/<FEAT-ID>/06-acceptance/`）

1. `uat-checklist.md`：
   - 每条 P0 `AC-xxx` 至少一行 `UAT-xxx`（给出 `AC → UAT` 对照）；
   - 每行包含：前置条件、操作步骤、预期结果（来自分析单/原型，不篡改）、实际结果（留空）、结论（留空：通过/不通过/阻塞）、备注（留空）；
   - 另加冒烟/回归项与探索性检查建议；不要替用户预填「通过」。
2. `signoff.md`：签收单（功能 ID、验收日期、环境/提交版本、通过/有条件通过/不通过三选一留空、未关闭缺陷、备注、验收人留空）。不得预填通过。

## 规则

- 验收由用户自己执行（运行 `pnpm dev` / 构建产物 / 访问页面等真实方式），lead 不得代替用户验收或签收。
- 运行方式只写能从仓库配置/文档确认的命令（如 `pnpm dev`、`pnpm build`、`pnpm test`），无法确认时标注「待用户确认」。
- 任务尚未完成、推送阻塞或 CI 失败时，如实指出并询问用户是否仍以当前状态验收（记录用户原话），不假装完成。
- 用户回复「验收通过」后：
  1. `STATUS.md` 阶段 4 = `approved`（日期、确认人：用户、用户原话要点）；若用户明确要求，按其原话代录到 `signoff.md`（注明由 lead 按用户指示记录），否则提醒用户签字确认。
  2. 追加「收尾记录」（验收结论、交付摘要、遗留事项/后续建议）。
  3. 涉及项目看板时按 `progress/README.md` 更新 `progress/progress-data.json`，运行 `pnpm progress:generate` 与 `pnpm progress:check`。
  4. 启动 `fullstack-dev` 做纯文档收尾提交（只暂存本次文档改动，`git add` → `git commit` → `git push origin main`，不改代码与测试）。
- 用户表示「验收不通过」或提出缺陷：记录阶段 4 = `changes_requested` 与原话要点，建议 `/bug <FEAT-ID> <缺陷描述>`（轻量分析 → 修复方案确认 → 修复 + 回归测试 → 用户再验证；跳过原型）。

## 确认清单（DoD）

- [ ] 每条 P0 AC 都被 `uat-checklist.md` 覆盖
- [ ] `signoff.md` 未预填通过、未代签
- [ ] 运行方式可确认或明确标注待用户确认
- [ ] 用户通过后已写收尾记录、更新 progress（如涉及）并提交收尾文档
