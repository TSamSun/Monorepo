# STATUS.md 模板（FEAT-xxx）

```markdown
# FEAT-xxx 状态

- 功能标题：<标题>
- 创建日期：YYYY-MM-DD
- 当前阶段：0 立项（brief 待确认）
- 当前建议命令：`/req FEAT-xxx`

## 门禁与阶段

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 0 立项 | `/feature` | delivery-lead | awaiting_user |  | `00-brief.md` | 等待用户确认 brief |
| 1 需求（G1） | `/req` | analyst | pending |  | `01-requirements/` |  |
| 2 原型（G2） | `/proto` | prototype-designer | pending |  | `02-prototype/`、`prototypes/FEAT-xxx/` |  |
| 3 技术方案（G3） | `/design` | architect | pending |  | `03-design/` |  |
| 4 实现计划（G4） | `/plan` | planner | pending |  | `04-plan/` |  |
| 5 交付（G5） | `/ship` | release-engineer | pending |  | `05-delivery/`、main 提交、CI | 推送需用户批准；单人模式直接 main，无 PR；用户确认交付 |
| 6 用户验收（G6） | `/accept` | uat-coordinator | pending |  | `06-acceptance/` | 签收只能由用户完成 |

状态取值：`pending`（未开始）、`awaiting_user`（待用户确认）、`approved`（用户确认通过）、`changes_requested`（需返工）、`waived`（用户明确豁免，需备注原因）。

## 任务

| 任务 | 状态 | 实现报告 | QA 结论 | 提交 / 推送 | CI | 备注 |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

（`/plan` 完成后，把 `04-plan/tasks.md` 中的任务同步到此处；每行的实际状态以本表为准。）

## 待确认问题（阻塞）

- Q-xxx：<问题>（见 `01-requirements/open-questions.md`）

## 当前风险 / 阻塞

- 无

## 事件日志

- YYYY-MM-DD：创建功能工作区与 00-brief.md。
```

## 状态更新速查

| 时机 | 更新 |
|---|---|
| `/feature` 完成 | 阶段 0 = `awaiting_user` |
| 用户确认 brief | 阶段 0 = `approved`，填日期/确认人 |
| `/req` `/proto` `/design` `/plan` 完成 | 对应阶段 = `awaiting_user` |
| 用户回复门禁通过 | 对应阶段 = `approved`，填日期/确认人 |
| 用户要求修改或拒绝 | 对应阶段 = `changes_requested`，备注修改项 |
| 用户明确豁免 | 对应阶段 = `waived`，备注原因 |
| `/build` 完成 | 任务行：状态 = 待验证，填实现报告 |
| `/verify` 完成 | 任务行：填 QA 结论；PASS/PASS_WITH_NOTES → 状态 = 已验证可交付；FAIL → 状态 = 需修复 |
| `/ship` 完成 | 任务行：填提交哈希/推送状态/CI，状态 = 已推送待确认交付；阶段 5 / G5 = `awaiting_user` |
| 用户确认交付（`main` 已推送且 CI 通过） | 该任务行：状态 = 已交付；全部任务已交付后 G5 = `approved` |
| 用户告知验收通过/不通过 | G6 = `approved` / `changes_requested`；记录用户原话要点 |
| `/change` 完成 | 受影响阶段改为 `changes_requested`，记录 CR 文件 |

---

# 00-brief.md 模板

```markdown
# FEAT-xxx <功能标题>

- 创建日期：YYYY-MM-DD
- 来源：用户原始请求

## 原始请求（尽量保留用户原话）

<用户描述>

## 背景与已知上下文

- <仓库现状、相关文档/代码链接；没有就写“暂无”>

## 目标与约束

- 目标：<用户明确说出的目标>
- 约束：<用户明确说出的限制，如时间、技术栈、合规、平台>

## 明确不在本期

- <用户明确排除的内容；没有就写“未提及”>

## 待确认问题

- Q-xxx：<brief 阶段发现的问题>

## 对 G1 之前的说明

本文件只记录已知事实，不代替 `01-requirements/`；需求调研由 `/req` 启动 analyst 完成。
```
