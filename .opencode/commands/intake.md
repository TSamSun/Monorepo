---
description: 阶段 0 需求受理（lead）：调研现状、产出需求分析单，按题量选择输入框卡片（≤4 题）或本地确认单页面（>4 题）收集用户确认
agent: lead
---

受理需求并产出需求分析单与用户确认：$ARGUMENTS

1. 解析 `FEAT-ID`（`FEAT-` + 三位数字，如 `FEAT-002`）与需求描述。缺 ID 或描述不足时用 `question` 询问，不要编造。检查 `docs/features/<FEAT-ID>/` 是否存在：
   - 已有 `00-intake/` 或 `STATUS.md`：读取后向用户说明现状（新需求还是对已有分析的补充），不要静默覆盖已确认内容。
   - 不存在：创建目录，按技能 `delivery-workflow` 的 `references/status-template.md` 创建 `STATUS.md`（阶段 0 = `awaiting_user`，其余阶段 `pending`）。
2. 加载技能 `delivery-workflow` 与 `intake-analysis`。调研现状（只读仓库代码/文档，必要时启动 `explore` 子代理），产出 `docs/features/<FEAT-ID>/00-intake/intake-sheet.md`，必须包含：需求复述、现状、影响面（模块/页面/接口/数据）、根因（bug/问题类必需）、验收标准草稿（`AC-xxx`，新功能从 AC-001 起、接续已有编号）、是否需要原型（是/否 + 理由）、待确认问题（`Q-xxx`）。
3. 把待确认问题设计成用户确认题目（至少覆盖：需求复述是否准确、本期范围、是否需要原型、验收标准是否认可；每题 2–4 个清晰选项并允许「其他」自填；必要时加补充题）。按题量分流：
   - **≤ 4 题**：不写确认单 JSON、不启动本地服务，直接用 `question` 工具在当前输入框弹出选择卡片让用户选择确认（每个选项写清含义，可带说明）。**停下等待用户作答**，不要继续启动原型或方案。
   - **> 4 题**：编写确认单 JSON `docs/features/<FEAT-ID>/00-intake/intake-sheet.json`（`id`、`title`、`summary`、`questions`；选项可为 `{label, description, recommended}` 对象，schema 见技能 `intake-analysis`），后台运行 `node .opencode/tools/confirm-sheet.mjs docs/features/<FEAT-ID>/00-intake/intake-sheet.json --port 4322`（仅监听 `127.0.0.1`；端口占用时自动尝试下一个并打印实际地址）。把页面地址、作答说明与分析单路径发给用户，**停下等待用户在页面提交**；不要启动原型或方案。
4. 用户作答后（卡片选择 / 页面提交 / 直接回复确认或修改意见）：把用户选择与补充写入 `intake-sheet.md` 的「用户确认结果」章节（页面提交时读取 `answers.json` / `answers.md`）。
   - 用户选择「需修正」或有范围变更：更新分析单与题目（>4 题时同步更新 JSON 并重新启动确认单页面），重新等待确认。
   - 用户确认通过：更新 `STATUS.md` 阶段 0「需求确认」= `approved`（确认人：用户、日期、确认方式：输入框卡片确认 / 确认单页面提交 / 对话确认）；按「是否需要原型」把阶段 1 设为待办（建议命令 `/proto <FEAT-ID>`）或 `waived`（无需原型，备注原因，建议命令 `/design <FEAT-ID>`）；同步当前阶段与事件日志。
5. 按「汇报模板」简报：分析单与答案文件路径（如有）、用户确认结论、是否需要原型、下一步命令。到此停下。
