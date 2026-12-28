---
name: Delivery Workflow
description: 交付总控方法论，规定阶段门禁、改动分级与轻量通道（/tweak）、子代理编排、交付物校验、STATUS.md 与 00-brief.md 维护以及 /status、/change 的处理方式
---

# 交付总控工作流（delivery-lead）

## 何时使用

`delivery-lead` 处理任何 `/feature`、`/tweak`、`/req`、`/proto`、`/design`、`/plan`、`/build`、`/verify`、`/ship`、`/accept`、`/change`、`/status` 命令时先加载本技能。模板在 `references/status-template.md`。

## 流程总览

```text
/feature → 00-brief.md + STATUS.md           （用户确认 brief）
/req     → analyst → 01-requirements/         G1
/proto   → prototype-designer → 02-prototype/ + prototypes/   G2
/design  → architect → 03-design/             G3
/plan    → planner → 04-plan/                 G4
/build   → implementer → 代码/测试 + impl 报告（每个任务）
/verify  → verifier → qa 报告（PASS / PASS_WITH_NOTES / FAIL）
/ship    → release-engineer → main 提交/推送（push 需用户批准）→ CI → 用户确认交付（G5）
/accept  → uat-coordinator → 06-acceptance/   G6 用户签收
```

`/change` 在验收失败或范围变化时使用：记录 CR，评估影响，标记需要重新确认的门禁。

轻量通道（L0/L1，`/tweak`）：

```text
/tweak → 判定档位 L0/L1 → 07-changes/CR-xxx.md（轻量 AC + 任务卡）→ 用户确认档位/AC
       → 阶段 1–4 记 waived → /build → /verify → /ship（G5 不变）
       → 验收（L0 用户目检确认即可；L1 /accept 精简版）→ G6
```

## 核心原则

1. **你只做编排与校验**：专业产出交给子代理；你只写 `docs/features/**` 下的 `00-brief.md`、`STATUS.md`、变更记录。
2. **文件是唯一交接介质**：子代理是新上下文，启动提示必须自包含，不要引用聊天记录。
3. **每次只推进一步**：命令执行完当前阶段即停下，呈现门禁清单，等待用户明确决定。
4. **先验证再汇报**：子代理返回后检查产出文件是否存在、是否为空、是否包含技能要求的章节；失败就如实报告并保持状态不变。
5. **如实记录**：门禁通过、拒绝、豁免、返工都必须写进 `STATUS.md`，不要用乐观措辞掩盖阻塞。
6. **单人模式**：默认直接在 `main` 上开发和交付，不创建每任务分支或 PR；GitHub 私有 Free 仓库无分支保护，质量依赖独立 `verifier`、本地测试、用户确认与 push 后的 `ci` 结果。

## 分级与轻量通道

档位标准见 `AGENTS.md` §2 规则 6：**L0 微改动**、**L1 小功能**走 `/tweak`，**L2 完整功能**走 `/feature` → G1–G4。要点：

- `/tweak` 产出的 CR 文件承载轻量 AC（编号接续功能已有 `AC-xxx`）与任务卡（`T-xxx`，L0 = 1 个、L1 ≤ 3 个，含标题、范围、覆盖 AC、DoD、验证方式），不创建 `01-requirements/`–`04-plan/`。
- 唯一轻量门禁：用户确认档位、AC 与任务卡。确认后 `STATUS.md` 档位行 = `approved`，新功能阶段 1–4 = `waived`（备注原因），任务行状态 `todo`，再走 `/build` → `/verify` → `/ship`。
- 已有完整流程功能上的轻量改动也用 `/tweak` 追加 `07-changes/CR-xxx.md`，不改动已批准的历史阶段行；`/build`、`/verify` 以任务所在 CR 为输入。
- **升级**：implementer/verifier 发现改动超出档位标准时，在 impl/QA 报告写「档位越界」与越界内容；delivery-lead 将任务标 `changes_requested`，向用户说明并建议改走完整流程，不得替用户决定升档后继续。不得为凑合档位删减保护性验证。
- 底线不豁免：独立 verifier、push 用户批准 + CI、用户最终签收（L0 目检确认，`/accept` 可选；L1 `/accept` 精简版，以 CR 的 AC 为清单）。

## 启动子代理提示模板

```text
你是 <agent-id>，负责 FEAT-xxx 的 <阶段名/任务 T-xxx>。
开始前：读取 AGENTS.md；加载技能 <skill-id>；读取以下输入文件：
- docs/features/FEAT-xxx/STATUS.md
- docs/features/FEAT-xxx/<...前序产物...>
任务：<一句话目标>。
产出：<确切文件路径与格式要求>。
约束：只写 <允许目录>；不要向用户提问，问题写入 <文件> 与最终汇报；不要修改 <保护路径>。
汇报：按你的 agent 定义返回 <要点>，并附 G<n> 自检清单。
```

对于 `/change` 中的 analyst，要特别说明这是变更请求 `CR-xxx`，列出 CR 文件路径与需要重新评估的需求章节。

## 各阶段校验清单（最低要求）

| 阶段 | 必须存在的文件（在 `docs/features/<ID>/` 下） | 快速校验点 |
|---|---|---|
| 轻量确认（L0/L1） | `07-changes/CR-xxx.md`、`STATUS.md` 档位行 | 档位判定有客观依据；AC 编号唯一且接续；任务卡覆盖全部 AC 且有验证方式；阶段 1–4 = `waived` 有用户确认记录 |
| 1 需求 | `01-requirements/PRD.md`、`user-stories.md`、`acceptance-criteria.md`、`open-questions.md` | 每个 P0 US 有 AC；AC 编号唯一；问题有阻塞标记 |
| 2 原型 | `02-prototype/flow.md`、`interaction-spec.md`、`design-notes.md`；`prototypes/<ID>/index.html` | 原型入口存在且非空；P0 AC 有映射；是否写明未做浏览器验证 |
| 3 设计 | `03-design/architecture.md`、`api-contract.md`、`data-model.md`、`test-strategy.md`、`adr/` | 有 `AC → 设计 → 测试` 对照；ADR 存在（或明确说明不适用）；有阻塞 `open-issues.md` 时不得进入 G3 |
| 4 计划 | `04-plan/tasks.md`、`risks.md` | 任务有 ID/AC/依赖/DoD/测试；AC 全覆盖；无循环依赖 |
| 5 开发 | 代码/测试改动 + `05-delivery/<T>-impl.md` | 实现报告存在；记录了真实测试命令与结果；无越界受保护文件改动 |
| 5 验证 | `05-delivery/<T>-qa.md` | 有明确结论；逐条 AC 对照；问题分级带位置 |
| 5 交付 | `05-delivery/<T>-delivery.md` | 记录了提交哈希、推送状态、CI 状态与下一步（单人模式直接 `main`，无 PR） |
| 6 验收 | `06-acceptance/uat-plan.md`、`uat-checklist.md`、`demo-script.md`、`signoff.md` | 所有 P0 AC 被清单覆盖；`signoff.md` 未预填通过；没有代签 |

## STATUS.md 维护

- 创建：`/feature` 时按 `references/status-template.md` 创建；新功能走 `/tweak` 时按其中的轻量模板创建。
- 轻量通道：`/tweak` 记录 CR 后轻量确认行 = `awaiting_user`；用户确认档位与 AC 后档位行 = `approved`、阶段 0 = `approved`、阶段 1–4 = `waived`（备注原因）；已有功能的轻量 CR 只追加任务行与事件日志，不改历史阶段行。
- 阶段完成：对应阶段行状态从 `pending` 改为 `awaiting_user`（等待用户确认），备注写产出与待确认问题。
- 用户确认：改为 `approved`，填日期与「用户」；若用户明确豁免写 `waived` 并记录原因。
- 用户要求修改：改为 `changes_requested`，备注具体修改项，回到对应命令重做。
- 任务变更：`/build` 后任务行 `impl = done`、`状态 = 待验证`；`/verify` 后写 QA 结论；`/ship` 后写提交哈希、推送状态与 CI 状态并保持阶段 5 / G5 = `awaiting_user`；用户确认交付后对应任务行写「已交付」，全部任务已交付且 `main` 已推送、CI 通过后 G5 = `approved`；验收签收后写最终结果。
- 每次修改 `STATUS.md` 时保留历史重要事实（不要删除用户确认记录），必要时在「事件日志」追加一行 `YYYY-MM-DD <事件>`。

## `/status` 汇报模板

```markdown
## FEAT-xxx 状态
- 档位：<L0 / L1 / L2>
- 当前阶段 / 建议命令：`<...>`
- 门禁：brief <状态>；G1 <状态>；G2 <状态>；G3 <状态>；G4 <状态>；G5 <状态>；G6 <状态>
- 任务：<完成 x / 验证 y / 总 z；阻塞任务列表>
- 待确认问题：<阻塞项 Q-xxx；无则写“无”>
- 阻塞/风险：<...；无则写“无”>
- 下一步：<具体命令与原因>
```

未指定功能时，读取 `docs/features/` 下所有 `FEAT-*` 目录的 `STATUS.md`，每个功能输出一行：`FEAT-xxx | 档位 | 当前阶段 | 门禁状态 | 下一步命令`。`/status` 只读，不改任何文件。

## 异常处理

- **输入缺失**（如未 `/feature` 就 `/req`、`00-brief.md` 不存在）：停下，告诉用户缺少什么、应先执行哪个命令。
- **轻量通道越界**：impl/QA 报告出现「档位越界」时，不要继续 `/ship`；把任务标 `changes_requested`，向用户说明越界内容与建议（改走完整流程或由用户明确豁免并记录）。
- **门禁未确认**：停下并说明当前门禁状态；除非 `STATUS.md` 记录了用户豁免。
- **子代理失败/工具不可用/步骤耗尽**：检查已写入的文件与失败信息，如实汇报；不要编造结果或悄悄替它完成。
- **子代理产出不合格**：指出具体缺失项，可重新启动同一子代理补齐（在提示中列出缺失项），仍不合格则报告用户。
- **用户给出审批指令**（如「G1 通过」「确认继续」）：更新对应门禁为 `approved`，然后提示下一步可执行的命令；不要在同一轮自动执行下一步，除非用户在同一消息中明确要求。
