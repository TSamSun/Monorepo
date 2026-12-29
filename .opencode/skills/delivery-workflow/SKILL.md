---
name: Delivery Workflow
description: 交付总控方法论：需求受理→原型（按需）→开发方案→全栈开发与测试→用户验收与收尾五段流程，确认单页面、门禁、STATUS.md 维护与 /bug 轻量修复
---

# 交付总控工作流（lead）

## 何时使用

`lead` 处理任何 `/intake`、`/proto`、`/design`、`/build`、`/accept`、`/bug`、`/status` 命令时先加载本技能。模板在 `references/status-template.md`。

## 流程总览

```text
/intake  → lead：调研现状 → 00-intake/intake-sheet.md
         → 确认题 ≤4：question 输入框卡片；>4 题：intake-sheet.json + confirm-sheet.mjs 本地页面 → answers.json
         → 用户确认通过 → 需求确认 approved（是否需要原型：是/否）
/proto   → prototype-designer（按需）：UI → prototypes/<ID>/index.html + 02-prototype/*；非 UI → 02-prototype/interface.md
         → 用户确认原型
/design  → architect → 03-design/plan.md（核心：技术栈、功能改动、任务拆分、风险）+ details.md（细节留档）
         → 用户只确认核心
/build   → fullstack-dev：先测试后实现 → 自查 → commit → git push origin main → CI 回填
         → 05-delivery/<T>-report.md；无用户门禁
/accept  → lead 写验收清单 → 用户自己执行验收 → 通过则 lead 收尾（STATUS、progress、收尾文档提交）
/bug     → lead 分析（根因/影响面/修复方案/回归点）→ 用户确认修复方案 → /build 修复 → 用户验证；跳过原型
/status  → 只读汇总
```

核心原则：**先分析给出方案，再开发测试，最后用户验收**；功能与 bug 都不得跳过分析直接改代码。

## 核心原则

1. **你只做编排与校验**：专业产出交给子代理（prototype-designer、architect、fullstack-dev）；你写 `docs/features/**` 下的需求分析单、确认单 JSON、`STATUS.md`、验收清单与收尾文档。
2. **文件是唯一交接介质**：子代理是新上下文，启动提示必须自包含，不要引用聊天记录。
3. **每次只推进一步**：确认节点执行完即停下，呈现确认清单或确认单页面，等待用户明确决定。
4. **先验证再汇报**：子代理返回后检查产出文件是否存在、是否为空、是否包含技能要求的章节；失败就如实报告并保持状态不变。
5. **如实记录**：确认通过、拒绝、豁免、返工、CI 结果都必须写进 `STATUS.md`。
6. **确认方式（按题量分流）**：需要用户确认的题目 ≤ 4 题时，用 `question` 工具在当前输入框弹出选择卡片让用户选择；> 4 题时用本地确认单页面（`confirm-sheet.mjs` 只监听 `127.0.0.1`，支持选项说明/推荐标记/进度/本地草稿，答案写入 `answers.json`/`answers.md`）。原型/方案/bug 修复方案也可由用户在对话中明确回复确认。沉默或含糊不算确认。

## 启动子代理提示模板

```text
你是 <agent-id>，负责 FEAT-xxx 的 <阶段名/任务 T-xxx>。
开始前：读取 AGENTS.md；加载技能 <skill-id>；读取以下输入文件：
- docs/features/FEAT-xxx/STATUS.md
- docs/features/FEAT-xxx/<...前序产物...>
任务：<一句话目标>。
产出：<确切文件路径与格式要求>。
约束：只写 <允许目录>；不要向用户提问，问题写入 <文件> 与最终汇报；不要修改 <保护路径>。
汇报：按你的 agent 定义返回 <要点>，并附确认清单自检结果。
```

## 各阶段校验清单（最低要求）

| 阶段 | 必须存在的文件（在 `docs/features/<ID>/` 下） | 快速校验点 |
|---|---|---|
| 0 需求受理 | `00-intake/intake-sheet.md`、`STATUS.md`；> 4 题时另有 `intake-sheet.json`、`answers.json` | 分析单含需求复述/现状/影响面/根因/验收标准/是否需要原型/待确认问题；≤ 4 题用 `question` 卡片确认并记录结论；> 4 题确认单为选择题且允许「其他」，用户提交结果已记录 |
| 1 原型（按需） | UI：`prototypes/<ID>/index.html` + `02-prototype/flow.md`、`interaction-spec.md`、`design-notes.md`；非 UI：`02-prototype/interface.md`、`design-notes.md` | 覆盖全部 P0 AC；UI 原型已通过 `unslop-anything` 自检（`design-notes.md` 含「unslop 自检」检测器命令与 findings 处理摘要，记录在 `02-prototype/unslop/`）；是否如实记录未做浏览器验证 |
| 2 开发方案 | `03-design/plan.md`、`details.md` | `plan.md` 含技术栈/选型、功能改动影响、任务拆分（ID/范围/AC/依赖/DoD/规模）、开发计划、风险；`AC → 任务` 覆盖全部 P0 AC；`details.md` 含接口/数据模型/测试策略（或不适用） |
| 3 开发与测试 | 代码/测试 + `05-delivery/<T>-report.md` | 报告含测试红→绿证据、自查命令与结果（`pnpm test`/`pnpm typecheck`/`pnpm build`）、提交哈希、推送状态、CI 状态；无越界受保护文件改动 |
| 4 用户验收与收尾 | `06-acceptance/uat-checklist.md`、`signoff.md`、STATUS 收尾记录 | 每条 P0 AC 被清单覆盖；`signoff.md` 未预填通过；用户明确回复通过后才记录 approved 并收尾 |
| Bug/轻量修复 | `07-changes/CR-xxx.md`、`05-delivery/<T>-report.md` | CR 含复述/根因/影响面/修复方案/回归测试点/AC/任务；用户已确认修复方案；修复后用户已验证 |

## STATUS.md 维护

- 创建：`/intake` 时按 `references/status-template.md` 创建。
- 阶段完成：对应行状态从 `pending` 改为 `awaiting_user`（等待用户确认），备注写产出与待确认问题。
- 用户确认：`approved`，填日期、确认人「用户」与确认方式（确认单页面提交 / 对话确认）；用户豁免写 `waived` 并记录原因。
- 用户要求修改：`changes_requested`，备注具体修改项，回到对应命令重做。
- 任务状态：`/build` 后写入报告路径、状态（已推送/阻塞）、提交哈希、CI 状态；无用户门禁。
- 验收：`/accept` 后阶段 4 = `awaiting_user`；用户通过后 = `approved` 并追加收尾记录；不通过 = `changes_requested`。
- 每次修改 `STATUS.md` 时保留历史重要事实，在「事件日志」追加一行 `YYYY-MM-DD <事件>`。

## `/status` 汇报模板

```markdown
## FEAT-xxx 状态
- 类型/档位：<功能 / bug；完整 / 轻量>
- 当前阶段 / 建议命令：`<...>`
- 确认：需求确认 <状态>；原型 <状态或无需>；方案确认 <状态>；用户验收 <状态>
- 任务：<完成 x / 推送 y / 总 z；CI：<...>；阻塞任务列表>
- 待确认问题：<阻塞项；无则写“无”>
- 阻塞/风险：<...；无则写“无”>
- 下一步：<具体命令与原因>
```

未指定功能时，读取 `docs/features/` 下所有 `FEAT-*` 目录的 `STATUS.md`，每个功能输出一行：`FEAT-xxx | 类型/档位 | 当前阶段 | 确认摘要 | 下一步命令`。`/status` 只读，不改任何文件。

## 异常处理

- **输入缺失**（如未 `/intake` 就 `/proto`、分析单不存在）：停下，告诉用户缺少什么、应先执行哪个命令。
- **确认未完成**：停下并说明当前确认状态；除非 `STATUS.md` 记录了用户豁免。
- **子代理失败/工具不可用/步骤耗尽**：检查已写入的文件与失败信息，如实汇报；不要编造结果或悄悄替它完成。
- **子代理产出不合格**：指出具体缺失项，可重新启动同一子代理补齐，仍不合格则报告用户。
- **确认单服务无法启动或端口冲突**：确认单脚本会自动尝试下一个端口并打印实际地址；若仍失败，改为在对话中列选择题由用户文字回复确认，并在 `STATUS.md` 记录确认方式。
- **用户给出确认指令**（如「通过」「确认继续」）：更新对应确认状态为 `approved`，然后提示下一步可执行的命令；不要在同一轮自动执行下一步，除非用户在同一消息中明确要求。
- **CI 失败**：提示用户执行 `/build <FEAT-ID> <T-xxx>` 修复，不通过强推绕过。
