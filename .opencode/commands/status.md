---
description: 只读汇总功能进度：当前阶段、确认状态、任务、CI 与建议下一步
agent: lead
---

汇总交付状态（只读，不修改任何文件，不启动子代理）：$ARGUMENTS

1. 加载技能 `delivery-workflow`。
2. 列出 `docs/features/` 下所有 `FEAT-*` 功能目录（跳过 `README.md`、`.gitkeep` 等非功能项）。若 `$ARGUMENTS` 提供了 `FEAT-ID`，只处理该功能；功能目录不存在时直接说明不存在并列出已有功能，不要创建文件。
3. 对指定功能：读取 `STATUS.md`；用 `glob` 检查 `00-intake/`（`intake-sheet.md`、`intake-sheet.json`、`answers.json`）、`02-prototype/`、`prototypes/<FEAT-ID>/index.html`、`03-design/`（`plan.md`、`details.md`）、`05-delivery/*-report.md`、`06-acceptance/`、`07-changes/CR-xxx.md` 的实际存在情况；读取 `05-delivery/*-report.md` 的提交/CI 结论与 `06-acceptance/` 的签收情况，与 `STATUS.md` 交叉核对，指出不一致（例如 STATUS 标为已推送但报告缺失 CI 状态，或门禁 approved 但必需产物缺失）。可用只读 git 命令补充当前分支与最近提交。
4. 按技能 `delivery-workflow` 的 `/status` 模板输出：当前阶段与建议命令、各确认状态（需求确认、原型确认、方案确认、用户验收）、任务完成/提交/CI 情况、待确认阻塞问题（来自分析单/CR/风险中未决项）、阻塞与风险、下一步。
5. 未提供 `FEAT-ID` 时，对每个功能输出一行：`FEAT-xxx | 类型/档位 | 当前阶段 | 确认摘要 | 下一步命令`，并说明可执行 `/status <FEAT-ID>` 查看详情。对旧流程功能（如 FEAT-001，STATUS 中不含新阶段）按原文如实展示，不强行换算。
6. 只读：不编辑 `STATUS.md` 或任何文件，不启动子代理，不执行修复或推进命令。
