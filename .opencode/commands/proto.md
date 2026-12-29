---
description: 阶段 1 原型设计（prototype-designer）：UI 需求出 HTML 交互原型，非 UI 需求出接口契约与时序图
agent: lead
---

为功能执行阶段 1「原型设计」：$ARGUMENTS

1. 解析 `FEAT-ID`（若附带补充说明，一并传给子代理）。缺少 FEAT-ID 时用 `question` 询问。
2. 读取 `docs/features/<FEAT-ID>/STATUS.md` 与 `00-intake/intake-sheet.md`（含用户确认结果）。进入条件：阶段 0「需求确认」为 `approved`；且分析单判定「需要原型」（若判定无需原型，提示已跳过本阶段、建议直接 `/design <FEAT-ID>`，不要启动子代理）。不满足则停下说明缺什么。
3. 加载技能 `delivery-workflow`，用 `subagent` 启动 `prototype-designer`。提示必须自包含：功能 ID、阶段 1、需求类型（UI 或非 UI）、必读文件（`AGENTS.md`、`00-intake/intake-sheet.md`、`00-intake/answers.json`、`STATUS.md`），要求加载技能 `prototype-design`（UI 需求还必须加载 `unslop-anything` 技能，按其规则设计并运行检测器自检；unslop 记录写 `02-prototype/unslop/`，不得写仓库根 `.unslop-anything/`），产出：
   - UI 需求：`prototypes/<FEAT-ID>/index.html`（可点击、自包含、离线可开）与 `docs/features/<FEAT-ID>/02-prototype/` 下 `flow.md`、`interaction-spec.md`、`design-notes.md`（Playwright 可用时另存截图到 `screenshots/`）；
   - 非 UI 需求：`docs/features/<FEAT-ID>/02-prototype/` 下 `interface.md`（接口契约 + Mermaid 时序/流程图 + AC 映射）与 `design-notes.md`。
   约束（只写 `docs/features/<FEAT-ID>/02-prototype/` 与 `prototypes/<FEAT-ID>/`；不改分析单、生产代码（`apps/`、`packages/`、`scripts/`、`deploy/`）、配置、`STATUS.md`；不直接向用户提问），以及汇报格式与确认清单自检。说明 Playwright MCP 若不可用，须如实记录「未做自动化视觉检查」。
4. 子代理返回后校验：对应产出文件存在且非空；P0 AC 映射真实；自动化验证状态如实记录；UI 需求检查 `design-notes.md` 含「unslop 自检」章节（检测器命令、findings 数量与逐条处理摘要），可用允许的只读检测器命令 `node .opencode/skills/unslop-anything/scripts/detect.js prototypes/<FEAT-ID> --platform web --json` 抽查结果，并确认仓库根未生成 `.unslop-anything/`。不合格时如实报告并按需重新启动子代理补齐。
5. 校验通过后更新 `STATUS.md`：阶段 1 状态 = `awaiting_user`，当前阶段「1 原型：待用户确认」，建议命令 `/design <FEAT-ID>`，追加事件日志；不要写 `approved`。
6. 按「汇报模板」向用户简报，并给出查看方式（UI：双击 `prototypes/<FEAT-ID>/index.html`；非 UI：阅读 `02-prototype/interface.md`）。到此停下等待用户确认，不要启动下一阶段。用户确认后记录阶段 1 = `approved`（日期、确认人、确认方式）。
