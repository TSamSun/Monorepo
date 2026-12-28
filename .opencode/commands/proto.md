---
description: 阶段 2 产品原型设计（prototype-designer，HTML 原型）→ 门禁 G2
agent: delivery-lead
---

为功能执行阶段 2「产品原型设计」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md`。进入条件：阶段 1「需求（G1）」为 `approved`（或用户在本条消息中明确确认 G1，则先按用户原话更新记录），且 `01-requirements/` 的四个必需文件存在。不满足则停下说明缺什么。若阶段 2 为 `changes_requested`，告诉子代理这是返工并说明修改项。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `prototype-designer`。提示必须自包含：功能 ID、阶段 2、必读文件（`AGENTS.md`、`00-brief.md`、`STATUS.md`、`01-requirements/` 全部文件），要求加载技能 `prototype-design`，产出 `prototypes/<FEAT-ID>/index.html`（可点击、自包含、离线可开）与 `docs/features/<FEAT-ID>/02-prototype/` 下 `flow.md`、`interaction-spec.md`、`design-notes.md`（Playwright 可用时另存截图到 `screenshots/`），约束（只写 `docs/features/<FEAT-ID>/02-prototype/` 与 `prototypes/<FEAT-ID>/`；不改需求、生产代码（`apps/`、`packages/`、`scripts/`、`deploy/`）、配置、`STATUS.md`；不直接向用户提问），以及汇报格式与 G2 自检。说明当前 Playwright MCP 若未启用，须如实记录「未做自动化视觉检查」。
4. 子代理返回后校验：`prototypes/<FEAT-ID>/index.html` 存在且非空；`02-prototype/` 三个 md 存在且非空；检查 P0 AC 映射情况与是否如实记录自动化验证状态（可读 HTML 检查 `data-ac` 是否出现）。不合格时如实报告并视需要重新启动子代理补齐。
5. 校验通过后更新 `STATUS.md`：阶段 2 状态改为 `awaiting_user`，当前阶段改为「2 原型：待用户确认 G2」，建议命令 `/design <FEAT-ID>`，追加事件日志；不要写 `approved`。
6. 按「汇报模板」向用户简报，并明确告知原型打开方式（双击 `prototypes/<FEAT-ID>/index.html` 在浏览器查看）。到此停下等待用户确认 G2，不要启动下一阶段。
