# STATUS.md 模板（FEAT-xxx）

```markdown
# FEAT-xxx 状态

- 功能标题：<标题>
- 类型：功能 / bug 修复
- 创建日期：YYYY-MM-DD
- 当前阶段：0 需求受理（进行中）
- 当前建议命令：`/intake FEAT-xxx <描述>`

## 阶段与确认

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 / 方式 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 0 需求受理 | `/intake` | lead | awaiting_user |  | `00-intake/intake-sheet.md`（>4 题另有 `intake-sheet.json`、`answers.json`） | ≤4 题：输入框卡片确认；>4 题：确认单页面做题提交 |
| 1 原型（按需） | `/proto` | prototype-designer | pending |  | `02-prototype/`、`prototypes/<ID>/` | 分析单判定无需原型时记 `waived` 并写原因 |
| 2 开发方案 | `/design` | architect | pending |  | `03-design/plan.md`、`details.md` | 用户只确认核心：技术栈、功能改动、任务计划、风险 |
| 3 开发与测试 | `/build` | fullstack-dev | pending | — | 代码/测试、`05-delivery/<T>-report.md`、main 提交与 CI | 无用户门禁；自查 + CI |
| 4 用户验收与收尾 | `/accept` | lead + 用户 | pending |  | `06-acceptance/`、收尾记录 | 用户自己执行验收，不得代签 |

状态取值：`pending`（未开始）、`awaiting_user`（待用户确认）、`approved`（用户确认通过）、`changes_requested`（需返工）、`waived`（用户明确豁免或按需跳过，需备注原因）。

## 任务

| 任务 | 状态 | 报告 | 覆盖 AC | 提交 | 推送 | CI | 备注 |
|---|---|---|---|---|---|---|---|
| T-001 <标题> | todo |  | AC-001 |  |  |  | 来源：`03-design/plan.md` 或 `07-changes/CR-xxx.md` |

## 待确认问题（阻塞）

- Q-xxx：<问题>（见 `00-intake/intake-sheet.md`）

## 当前风险 / 阻塞

- 无

## 收尾记录（验收通过后填写）

- 结论 / 交付摘要 / 遗留事项 / 用户原话要点

## 事件日志

- YYYY-MM-DD：创建功能工作区，开始需求受理。
```

## 状态更新速查

| 时机 | 更新 |
|---|---|
| `/intake` 生成分析单与确认题目 | 阶段 0 = `awaiting_user`；≤4 题用 `question` 输入框卡片，>4 题写 `intake-sheet.json` 并在事件日志记录确认单地址 |
| 用户确认通过（卡片选择 / 页面提交 / 对话确认） | 阶段 0 = `approved`（确认人：用户、日期、方式：输入框卡片确认 / 确认单页面提交 / 对话确认）；按需设置阶段 1 = `pending` 或 `waived` |
| 用户选择「需修正」/补充意见 | 阶段 0 保持 `awaiting_user`，更新分析单与确认题目后重新确认 |
| `/proto` 完成 | 阶段 1 = `awaiting_user` |
| 用户确认原型 | 阶段 1 = `approved`（日期、确认人、方式）；无需原型时直接记 `waived` 并写原因 |
| `/design` 完成 | 阶段 2 = `awaiting_user`，任务表同步 `plan.md` 任务（状态 `todo`） |
| 用户确认方案核心 | 阶段 2 = `approved`（日期、确认人、方式）；用户豁免/调整项按原话记录 |
| `/build` 完成 | 任务行：填报告路径、状态（已推送 / 阻塞）、提交哈希、推送状态、CI 状态；无用户门禁 |
| CI 失败 | 任务行备注失败检查与链接，建议 `/build` 修复 |
| `/accept` 完成 | 阶段 4 = `awaiting_user`；写入 `06-acceptance/` 文件 |
| 用户回复验收通过 | 阶段 4 = `approved`（日期、确认人、用户原话要点）；追加收尾记录；按需更新 `progress/`；收尾文档提交 |
| 用户回复验收不通过 | 阶段 4 = `changes_requested`，记录原话要点，建议 `/bug <FEAT-ID> <缺陷描述>` |
| `/bug` 完成分析 | 写入 `07-changes/CR-xxx.md` 与任务行；等待用户确认修复方案 |
| 用户确认修复方案 | CR 与 `STATUS.md` 记录「修复方案确认 = `approved`」（日期、方式）；建议 `/build` |
| 用户验证 bug 修复通过 | 记录用户验证 = `approved` 并收尾（同验收通过） |

---

# 需求分析单模板（`00-intake/intake-sheet.md`）

```markdown
# FEAT-xxx 需求分析单

- 日期：YYYY-MM-DD
- 提出人：用户
- 类型：功能 / bug 修复

## 需求复述

<用一句话或几条准确复述用户诉求，不添加未提及的内容>

## 现状

<相关页面/接口/模块/数据的现状，附文件路径>

## 影响面

- 前端：<涉及的页面/组件/样式/脚本，写「无」也可以>
- 后端/接口/数据：<涉及的接口/数据模型/服务，写「无」也可以>
- 其他：<配置/部署/测试/文档>

## 根因（bug/问题类必需）

<根因分析；功能类写「不适用」>

## 验收标准（草稿）

- AC-001：<可独立验证的条件，可测、无「友好」「稳定」等不可测量表述>
- AC-002：...

## 是否需要原型

- 结论：是 / 否
- 理由：<UI 交互改动通常需要；纯接口/逻辑类可只做接口时序图或跳过>

## 待确认问题（已作为选择题写入 intake-sheet.json）

- Q-001：<问题、为何重要、是否阻塞>

## 用户确认结果（用户确认后由 lead 填写）

- 确认方式：输入框卡片确认 / 确认单页面提交 / 对话确认
- 提交时间：<answers.json 的 submittedAt 或对话/卡片确认时间>
- Q-001：<用户选择 / 其他输入>
- 补充说明：<用户 extra 内容>
- 结论：通过 / 需修正（及修正内容）
```

## 确认单 JSON（`00-intake/intake-sheet.json`）与本地服务（仅当确认题 > 4 题时使用；≤ 4 题直接用 `question` 输入框卡片）

- 服务脚本：`.opencode/tools/confirm-sheet.mjs`（零依赖、仅监听 `127.0.0.1`；页面含选项说明/推荐标记/进度条/本地草稿/清空草稿/Ctrl+Enter 提交）。
- 启动：`node .opencode/tools/confirm-sheet.mjs docs/features/<FEAT-ID>/00-intake/intake-sheet.json --port 4322`（后台运行；端口占用会自动尝试下一个并打印实际地址；用户提交后自动退出）。
- 答案输出：同目录 `answers.json`（结构化）与 `answers.md`（可读摘要）。
- 详细 schema 与出题规则见技能 `intake-analysis`。
