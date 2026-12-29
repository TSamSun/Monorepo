---
name: Prototype Design
description: 原型设计方法论：UI 需求产出可点击 HTML 原型与交互说明；非 UI 需求产出接口契约与时序图
---

# 原型设计（prototype-designer）

## 输入

`00-intake/intake-sheet.md`（含用户确认结果）、`00-intake/answers.json`、`STATUS.md`。

## 是否需要原型

由分析单「是否需要原型」决定：UI 交互改动需要 HTML 原型；非 UI（接口/数据/后端流程）产出接口契约 + 时序图；判定不需要原型时跳过本阶段（不写文件，直接回报）。

## unslop-anything（UI 原型强制）

UI 原型必须先加载技能 `unslop-anything`（检测器脚本位于 `.opencode/skills/unslop-anything/scripts/detect.js`），按其规则设计与自检，降低 AI 生成感：

1. **设计前**：读 `SKILL.md` 及 `reference/web.md`、`reference/tells.md`、`reference/profiles.md`、`reference/treatment.md`、`reference/report.md`；读仓库现有站点视觉（`apps/web` 的主题色、字体、布局、组件）与 `docs/features/<FEAT-ID>/02-prototype/unslop/chart.md`（不存在则创建：平台 web、技术=静态 HTML 原型、品牌/设计决策、已接受例外、禁区）。unslop 产出（chart.md、visits/）统一写入 `docs/features/<FEAT-ID>/02-prototype/unslop/`，**不要在仓库根创建 `.unslop-anything/`**。
2. **设计时**：主动避开 `tells.md` / `web.md` 列出的 AI 生成感——滥用紫色渐变与闪光图标、同质卡片与图标方块堆叠、千篇一律的「白卡片 + 细灰边 + 单一蓝强调」、编造的统计数字/评价/logo/客户；沿用仓库已有品牌色与字体、克制的排版与真实内容结构；占位数据明确标注为占位；保持语义化 HTML、键盘可操作、可见焦点、对比度、375px 与 1440px 响应式、离线自包含。
3. **设计后自检**：运行
   `node .opencode/skills/unslop-anything/scripts/detect.js prototypes/<FEAT-ID> --platform web --json`
   （退出码 2 = 有发现并输出 findings；1 = 出错或未扫描到文件，须在记录中说明）。逐条核实 findings：可修复的修复；确属原型合理选择（如 `data-ac` 标注、刻意的品牌决策）写入 chart 已接受例外或 design-notes 说明。不得为消除告警破坏 AC 映射、离线自包含、可访问性或业务逻辑，也不得引入未批准依赖。
4. **记录**：在 `02-prototype/design-notes.md` 增加「unslop 自检」章节：设计方向、主要改动与取舍、检测器命令与结果摘要（findings 数量与逐条处理）、未覆盖项（如未做真实浏览器检查需注明）；Playwright 可用时做修改前后截图对比。

## A. UI 需求产出

1. `prototypes/<FEAT-ID>/index.html`（可附带同目录资源，优先自包含）：
   - 自包含、离线可开，不依赖外部 CDN、在线字体或远程图片；不引入构建工具或框架依赖。
   - 覆盖全部 P0 AC 对应的界面与关键交互；可用 hash 路由/视图切换模拟多页面；示例数据贴近真实并标明占位。
   - 关键状态：空态、加载、成功、错误、禁用/无权限；基本表单校验与交互反馈。
   - 语义化 HTML、键盘可操作、可见焦点、合理对比度；响应式至少覆盖 375px 与 1440px。
   - 用 `data-ac="AC-xxx"` 标注界面/交互与验收标准的对应关系，映射真实。
2. `docs/features/<FEAT-ID>/02-prototype/` 下：
   - `flow.md`：信息架构/页面流（Mermaid 或文本流程图）、页面清单、导航与关键路径。
   - `interaction-spec.md`：逐页面列出区域/组件、交互、状态、校验规则、异常与边界、响应式行为、可访问性要点，并映射 `AC-xxx`。
   - `design-notes.md`：设计取舍、视觉/交互约定、占位数据说明、未覆盖范围与原因。
3. 截图（仅当 Playwright MCP 已连接时）：保存到 `02-prototype/screenshots/`。不可用时在 `design-notes.md` 与汇报中写明「未做自动化视觉检查，待用户在浏览器打开确认」。

## B. 非 UI 需求产出

- `docs/features/<FEAT-ID>/02-prototype/interface.md`：
  - 接口/数据流清单：调用方、被调用方、输入、输出、错误与边界；
  - 时序图/流程图（Mermaid `sequenceDiagram` / `flowchart`）覆盖主流程与关键异常分支；
  - 字段/状态流转、幂等/重试/权限等关键约定（按需）；
  - 映射到 `AC-xxx`。
- `design-notes.md`：关键取舍、假设、未覆盖范围。

## 约束

- 只写 `docs/features/<FEAT-ID>/02-prototype/` 与 `prototypes/<FEAT-ID>/`。
- 不改分析单、生产代码（`apps/`、`packages/`、`scripts/`、`deploy/`）、配置、`STATUS.md`。
- 不直接向用户提问；发现需求遗漏或矛盾写入 `design-notes.md` 并在汇报中提出，不自行增删验收标准。

## 确认清单（DoD）

- [ ] 每条 P0 AC 有对应的页面/交互（或接口/流程）映射
- [ ] UI：关键状态齐全、离线可打开、响应式覆盖 375px 与 1440px
- [ ] UI：已加载 `unslop-anything` 并运行检测器，`design-notes.md` 含「unslop 自检」章节与 findings 处理摘要，记录写在 `02-prototype/unslop/` 而非仓库根
- [ ] 非 UI：Mermaid 时序图/流程图覆盖主流程与异常分支
- [ ] 如实记录是否执行了自动化视觉检查
