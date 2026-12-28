# STATUS.md 模板（FEAT-xxx）

```markdown
# FEAT-xxx 状态

- 功能标题：<标题>
- 档位：<L0 / L1 / L2（完整流程）>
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

档位说明：`L2` 走完整流程；`L0`/`L1` 走轻量通道 `/tweak`（标准见 `AGENTS.md` §2 规则 6），新功能按下方「轻量通道 STATUS 模板」创建。已有完整流程功能追加轻量 CR 时，顶部档位保持 `L2`，在 CR 与任务行备注中标注本次轻量档位。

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
| `/tweak` 完成 | 写入 `07-changes/CR-xxx.md` 与任务卡行；新功能轻量确认行 = `awaiting_user`，档位记「待确认」 |
| 用户确认档位与 AC | 档位行 = `approved`；新功能阶段 0 = `approved`、阶段 1–4 = `waived`（备注原因）；当前建议命令 `/build <FEAT-ID> <T-xxx>` |
| 轻量任务越界 | 任务行 = `changes_requested`，备注越界内容并建议改走完整流程 |
| 轻量通道创建时 | 新功能档位记「待确认」，阶段 1–4 保持 `pending` 并备注「轻量通道，用户确认后置 `waived`」 |

---

# 轻量通道（L0/L1）STATUS 模板

新功能走 `/tweak` 时使用；已有完整流程功能追加轻量 CR 时不新建本模板，只追加任务行与事件日志。

```markdown
# FEAT-xxx 状态

- 功能标题：<标题>
- 档位：<L0|L1>（待确认 / approved）
- 创建日期：YYYY-MM-DD
- 当前阶段：轻量确认（档位与 AC 待用户确认）
- 当前建议命令：确认后 `/build FEAT-xxx T-001`

## 门禁与阶段

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 轻量确认 | `/tweak` | delivery-lead | awaiting_user |  | `07-changes/CR-xxx.md`、`00-brief.md` | 档位 L0/L1 + 轻量 AC + 任务卡 |
| 1 需求（G1） | `/req` | analyst | pending |  | — | 轻量通道，用户确认后置 `waived` |
| 2 原型（G2） | `/proto` | prototype-designer | pending |  | — | 轻量通道，用户确认后置 `waived` |
| 3 技术方案（G3） | `/design` | architect | pending |  | — | 轻量通道，用户确认后置 `waived` |
| 4 实现计划（G4） | `/plan` | planner | pending |  | — | 轻量通道，用户确认后置 `waived` |
| 5 交付（G5） | `/ship` | release-engineer | pending |  | `05-delivery/`、main 提交、CI | 推送需用户批准；同完整流程 |
| 6 用户验收（G6） | `/accept` | uat-coordinator | pending |  | `06-acceptance/`（L0 可选） | 签收只能由用户完成 |

## 任务

| 任务 | 状态 | 实现报告 | QA 结论 | 提交 / 推送 | CI | 备注 |
|---|---|---|---|---|---|---|
| T-001 <标题> | todo |  |  |  |  | 覆盖 AC-001；CR-xxx |

## 待确认问题（阻塞）

- 无

## 当前风险 / 阻塞

- 无

## 事件日志

- YYYY-MM-DD：按轻量通道创建 `07-changes/CR-xxx.md` 与任务卡，等待用户确认档位与 AC。
```

轻量通道的 `00-brief.md` 用下方 `00-brief.md` 模板的「原始请求 / 背景与已知上下文 / 目标与约束 / 明确不在本期」四节即可，「对 G1 之前的说明」一节改为注明「轻量通道 L0/L1，详见 `07-changes/CR-xxx.md`」。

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
