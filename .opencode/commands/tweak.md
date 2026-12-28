---
description: 轻量变更通道（L0/L1）：判定档位、记录 CR 与轻量 AC/任务卡，用户确认后豁免 G1–G4
agent: delivery-lead
---

处理轻量变更请求：$ARGUMENTS

1. 解析 `FEAT-ID` 与变更描述。缺少 FEAT-ID、描述不足以理解诉求，或参数看起来不是变更请求时，用 `question` 向用户确认，不要编造。
2. 加载技能 `delivery-workflow`，读取 `docs/features/<FEAT-ID>/`：
   - 已存在：读 `STATUS.md`、`00-brief.md`、`01-requirements/acceptance-criteria.md`（如有）、`04-plan/tasks.md`（如有）、`07-changes/` 已有 CR 与 `05-delivery/` 文件清单。若该功能正有阶段 1–4 处于 `awaiting_user` 或 `changes_requested`，提示用户先完成或拒绝该门禁，不要混用两种流程。
   - 不存在：说明将按轻量通道新建该功能工作区（`00-brief.md`、`STATUS.md`、`07-changes/CR-001.md`）。
3. 按 `AGENTS.md` §2 规则 6 判定档位（L0 / L1 / L2），判定依据必须可核查：是否新增/修改 API 契约、数据模型、路由或页面、交互行为、权限/配置/构建 CI，影响的应用数与预估任务数。
   - 判为 L2：不得用 `/tweak` 强行降档；向用户列出越界点，建议走完整流程 `/feature` → `/req` → `/proto` → `/design` → `/plan`，然后停下。用户明确要求仍按轻量通道处理时，只在 CR 与 `STATUS.md` 记录「用户豁免档位判定（日期、原因）」后再继续。
   - 用户指定的档位高于判定结果时按用户档位；低于判定结果时按上一条处理。
4. 写轻量变更记录（只写 `docs/features/**`）：
   - 在 `docs/features/<FEAT-ID>/07-changes/CR-xxx.md`（下一个三位序号；新功能为 `CR-001.md`）写入：CR 编号、日期、提出人（用户）、档位、用户原始请求（尽量保留原话）、范围与「不在本期」、**轻量 AC**（编号接续功能已有 `AC-xxx` 最大号 +1，新功能从 `AC-001` 起）、**任务卡**（编号接续已有 `T-xxx` 最大号 +1；L0 仅 1 个，L1 为 1–3 个；每张含标题、范围、覆盖 AC、DoD、验证方式：复用现有自动化回归 / 最小新增测试 / 用户目检步骤）、阶段 1–4 豁免说明（「轻量通道 L0/L1，待用户确认」）。
   - 新功能：按 `references/status-template.md` 的轻量模板创建 `00-brief.md`（用户原话、目标范围、不在本期）与 `STATUS.md`（档位 L0/L1 待确认、轻量确认行 `awaiting_user`、阶段 1–4 备注待确认豁免、任务表写入任务卡行、事件日志）。
   - 已有功能：不修改已批准的历史阶段行；在 `STATUS.md` 任务表追加本次任务卡行（状态 `todo`，备注 `CR-xxx（L0/L1）`），事件日志追加记录。
   - 用 `read` 校验 CR 文件与 `STATUS.md` 已写入且非空。
5. 向用户出示「轻量确认清单」并**停下等待用户明确确认**（如「档位与 AC 确认」「可以开始」），不要启动 implementer：
   - 功能 ID、CR 路径、判定档位与依据（或用户豁免记录）；
   - 轻量 AC 列表；任务卡列表（ID、标题、验证方式）；
   - 豁免说明：新功能阶段 1–4 将记为 `waived`（原因：轻量通道 L0/L1，用户确认）；
   - 不可跳过的底线：独立 verifier 验证、push 需批准 + CI、最终用户签收（L0 目检确认即可，`/accept` 可选；L1 走 `/accept` 精简版）。
6. 用户确认后更新 `STATUS.md`：
   - 轻量确认行（新功能同时含阶段 0）= `approved`，填日期与「用户」；档位行 = `approved`；新功能阶段 1–4 = `waived`，备注「轻量通道 <档位>（CR-xxx），用户确认豁免 G1–G4：<日期>」；
   - 当前阶段改为「5 开发与测试（轻量通道）」，当前建议命令 `/build <FEAT-ID> <T-xxx>`，追加事件日志。
   向用户简报并提示下一步命令；不要自动启动 implementer。
7. 用户要求调整档位/AC/任务卡时，更新 CR 文件与 `STATUS.md` 备注，回到第 5 步重新确认。
