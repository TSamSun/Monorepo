---
description: 只读汇总功能进度：当前阶段、门禁、任务、阻塞与建议下一步
agent: delivery-lead
---

汇总交付状态（只读，不修改任何文件，不启动子代理）：$ARGUMENTS

1. 加载技能 `delivery-workflow`。
2. 列出 `docs/features/` 下所有 `FEAT-*` 功能目录（跳过 `README.md`、`.gitkeep` 等非功能项）。若 `$ARGUMENTS` 提供了 `FEAT-ID`，只处理该功能；功能目录不存在时直接说明不存在并列出已有功能，不要创建文件。
3. 对指定功能：读取 `STATUS.md`；用 `glob` 检查 `00-brief.md`、`01-requirements/`、`02-prototype/`、`03-design/`、`04-plan/`、`05-delivery/`、`06-acceptance/`、`07-changes/` 以及 `prototypes/<FEAT-ID>/index.html` 的实际存在情况；读取 `04-plan/tasks.md`、`05-delivery/*-qa.md`、`05-delivery/*-delivery.md` 的关键结论，与 `STATUS.md` 交叉核对，指出不一致（例如 STATUS 标为已验证但 QA 报告缺失结论行，或 G 门禁为 approved 但必需产物缺失）。可用只读 git 命令补充当前分支与最近提交。
4. 按技能 `delivery-workflow` 的 `/status` 模板输出：当前阶段与建议命令、各门禁状态（brief、G1–G6）、任务完成/验证/交付情况、待确认阻塞问题（来自 `open-questions.md` / `open-issues.md` / `risks.md` 中未决项）、阻塞与风险、下一步。
5. 未提供 `FEAT-ID` 时，对每个功能输出一行：`FEAT-xxx | 当前阶段 | 门禁摘要（如 brief✓ G1✓ G2 待确认 G3–G6 未开始）| 下一步命令`，并说明可执行 `/status <FEAT-ID>` 查看详情。
6. 只读：不编辑 `STATUS.md` 或任何文件，不启动子代理，不执行修复或推进命令。
