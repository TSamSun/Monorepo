# T-009 交付报告 · 分期路线图落档

- 任务：T-009「分期路线图落档」（规模 S，依赖 T-008，已完成）
- 功能：FEAT-003
- 覆盖 AC：**AC-009**（产出分期开发路线图，列出后续每期功能范围、优先级与依赖，供逐一立项开发）
- 日期：2026-12-30

## 1. 实现摘要

- 新建 `docs/features/FEAT-003/05-delivery/roadmap.md`（109 行），作为 AC-009 的交付物：
  - 文档信息：标题、日期（2026-12-30）、依据（`plan.md`、`details.md` §8/§10、`intake-sheet.md` 口径、`design-notes.md` §4、T-001～T-008 报告）；
  - §1 三期总览表（期 / 范围 / 优先级 / 依赖 / AC 覆盖）：第一期 P0（本期已开发交付，AC-001～AC-010，AC-006/007 为一期口径）、第二期 P1（素材与配置深化）、第三期 P2（效率与扩展）；
  - §2 第一期已交付事实（T-001～T-008 成果、覆盖 AC、关键提交短哈希）与 §2.1 第一期 AC 覆盖表（AC-001～AC-010，明确 AC-006/AC-007 一期口径 ≠ 完整目标）；
  - §3 第二期工作项 P2-1～P2-5：媒体库工作台化（缩略图网格主视图/来源筛选/缺 alt 治理/批量上传删除/删除引用检查 Q-f → AC-006 完整目标）、供应商配置总览（启用/默认/能力/密钥状态/连接测试/统一保存反馈 → AC-007 完整目标）、列表保存视图与批量增强（含批量发布确认 Q-g）、编辑页版本历史 UI 与未保存离开拦截（Q-d）、Dashboard 增强（内容日历 / 短 TTL 缓存视性能）；每项给出优先级、依赖、AC 覆盖、验收目标；
  - §4 第三期工作项 P3-1～P3-5：全集合批量操作、快捷键体系、后台完整中文化（若 D-4 改口径）、M3 多语言字段切换 UI、M4 会员体系再议角色权限；
  - §5 分期边界与约束：仅第一期纳入本期开发；第二/三期逐项另行立项（`/intake → /design → /build`），不得在本期静默扩范围；边界以 `details.md` §8 为准，变更须重新确认；Q-005 不改权限、暗色不在范围；
  - §6 一期已知限制与后续优化建议（来自 T-001～T-008 报告，明确**不属于本期范围**）：暗色不验收、链接焦点环样式优化、登录 Hero 保留度（D-2）、视觉基线首版原型、状态 tab 计数刷新、文章沉浸写作/错误清除时延、密码阈值演示值（Q-e）、供应商表单 UI 负例可补强、Dashboard 计数性能（R-4）、后台 E2E 运行特性与未覆盖验证（`regression-immersive-save.mjs`、人工视觉抽查）；并记录 T-004 建议项已由 T-008 补齐（缺 alt 深链筛选行复核、Markdown 导入弹窗与媒体选择器弹层冒烟、对比度缺陷修复）；
  - §7 一致性核对与变更记录。
- 未修改任何代码、测试、配置、分析/方案/原型文档（`details.md` / `plan.md` / `STATUS.md` 等均未改动）；未新增依赖。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `docs/features/FEAT-003/05-delivery/roadmap.md` | **新增**（109 行；AC-009 交付物） |
| `docs/features/FEAT-003/05-delivery/T-009-report.md` | **新增**（本报告） |

只暂存上述两个文件；工作区其余未追踪的 FEAT-003 文档与 `prototypes/` 未加入暂存区、未提交（它们不属本任务）。

## 3. 与 `03-design/details.md` §8 一致性核对结论

核对方式：逐行对照 `details.md` §8 的三期表行与约束行，并做关键词可追溯性检查（见 §4 命令）。结论：**一致，未改分期边界**。

| details.md §8 基线要点 | roadmap.md 落点 | 核对结论 |
|---|---|---|
| 第一期（本期开发）P0：统一 token、5 分组导航、Dashboard 真实数据、列表筛选/徽标/文案、编辑页分区/操作区/校验、用户页视觉（不改权限）、媒体/供应商一期口径、双视口/对比度/键盘、回归+工程门槛、路线图；依赖本方案 T-001～T-009；AC-001～010（006/007 一期口径） | §1 总览第一行、§2、§2.1 | 一致（范围要点逐项覆盖；补充 T-001～T-008 已交付事实） |
| 第二期（素材与配置深化）P1：媒体库工作台化（缩略图网格主视图、来源筛选、缺 alt 治理、批量上传/删除、删除引用检查 Q-f）→ AC-006 完整目标；供应商配置总览（启用/默认/能力/密钥状态、连接测试、统一保存反馈）→ AC-007 完整目标；列表保存视图与批量增强（含批量发布确认 Q-g）；编辑页版本历史 UI、未保存离开拦截（Q-d）；Dashboard 增强（内容日历/短 TTL 缓存视性能）；依赖第一期 token/导航/E2E 基建；AC-006、AC-007 完整目标 | §1 总览第二行、§3 P2-1～P2-5 | 一致（为便于立项拆为 P2-1～P2-5 并补验收目标列，范围要点全部保留、无新增/删减边界） |
| 第三期（效率与扩展）P2：全集合批量操作、快捷键体系、后台完整中文化（若 D-4 改口径）、M3 多语言字段切换 UI、M4 会员体系再议角色权限；依赖第二期与 M3/M4 立项；新增 AC 届时另立 | §1 总览第三行、§4 P3-1～P3-5 | 一致 |
| 约束：仅第一期纳入本期开发；第二/三期逐项另行立项（/intake → /design → /build），不得在本期静默扩范围 | §5 第 1～4 条 | 一致（原文语义完整保留，并补充 `/design`、`/build` 与验收门禁说明） |

与 `02-prototype/design-notes.md` §4 边界表亦核对一致（媒体库/供应商一期仅视觉、二期深化；用户管理仅视觉、M4 再议角色；Dashboard 增强与保存视图/批量增强在第二期；全集合批量在第三期）。

落档新增但未改边界的内容：P2-x / P3-x 项编号、各项「验收目标」列（标注「立项后细化」）、第一期已交付事实与提交哈希、各任务报告遗留建议与优化建议。符合 T-009「落档时可按实现期事实微调措辞，不得改分期边界」。

## 4. 执行过的验证（TDD 例外说明）

TDD 例外：本任务为纯文档落档，**无可测代码**、不涉及测试/代码/配置改动，无自动化测试可先红后绿；按任务与 `details.md` §6（AC-009 层级=人工审阅）采用「文档存在性 + 关键词/边界一致性核对 + 人工审阅」作为验证方式。红→绿证据为文档检查：落档前 `Test-Path roadmap.md` = **False**（红），落档后为 **True** 且关键词/边界可追溯检查全部通过（绿）。

| # | 命令 / 检查 | 结果 |
|---|---|---|
| 1 | `git status --short; git branch --show-current; git log --oneline -3`（开始前） | 分支 `main`；HEAD `0b2e9a3`（T-008 报告回填）；工作区仅未追踪 FEAT-003 文档与 `prototypes/`（不属本任务，未暂存），无本任务相关未提交改动 |
| 2 | `Test-Path docs/features/FEAT-003/05-delivery/roadmap.md; Test-Path .../T-009-report.md`（落档前） | `False` / `False`（红：AC-009 交付物缺失） |
| 3 | 人工读取 `details.md` §8 基线并对照刚落档的 roadmap 逐项核对（见 §3 表） | 三期范围、优先级、依赖、AC 覆盖、约束均一致 |
| 4 | Node（UTF-8 读取）关键词检查（37 个关键词：三期标题、AC-001～AC-010、各期范围要点、`仅第一期纳入本期开发`、`/intake`、`/design`、`/build`、`P0`/`P1`/`P2`） | `exists=true lines=109 chars=8750 bytes=16728`；`keyword check: PASS (37/37)`（绿）。注：Windows PowerShell 5.1 `Get-Content` 默认按 ANSI 解码 UTF-8 曾显示 `lines: 73`，为终端编码显示误差；Node/git（`--numstat` 109 行）复核一致 |
| 5 | Node（UTF-8 读取）边界可追溯性检查（对照 `details.md` §8 第 255–263 行，提取 36 个范围/约束/优先级标记，逐一确认 roadmap 中存在） | `details8 d8 lines=9 traceability: PASS (36/36)`（绿） |
| 6 | `git add docs/features/FEAT-003/05-delivery/roadmap.md; git diff --cached --name-only; git commit ...` | 仅暂存 1 个文件；提交 `ae88363`（`docs(FEAT-003): add phased roadmap document [T-009]`，1 file changed, 109 insertions(+)） |
| 7 | `git push origin main` | 成功：`0b2e9a3..ae88363  main -> main`（未 force push、未绕行） |
| 8 | `gh run list --branch main --limit 5 --json name,status,conclusion,headSha,displayTitle,url,createdAt` | 最新 run `52565656327`（`CI`，head `ae88363`）状态 `in_progress`；此前 `52562900612`（`0b2e9a3`）success |
| 9 | `git log --oneline -3` / `git status --short`（roadmap 与报告提交后核实） | 提交 `ae88363`、`9cc365e`；`git status --short` 仅剩不属本任务的未追踪 FEAT-003 文档与 `prototypes/`，无本任务遗留文件（回填提交后复核见 §6） |

未运行 `pnpm test` / `pnpm test:admin` / `pnpm typecheck` / `pnpm build`：本任务无代码/测试/依赖改动（暂存 diff 仅 `roadmap.md`，后续仅追加本报告），这些命令的结果与 T-008 交付时一致（见 `T-008-report.md`：`pnpm test:admin` 79 passed、`pnpm test` 前台 82 passed、`pnpm typecheck`/`pnpm build` 通过），不做重复运行与结果虚报；本次 docs-only 推送仍触发完整 CI（`verify` + `admin-e2e`），其结果见 §6。

## 5. AC-009 覆盖说明

- AC-009 要求「产出分期开发路线图，列出后续每期功能范围、优先级与依赖，供逐一立项开发」→ `roadmap.md` §1 总览表与 §3/§4 明细表逐期给出：**范围**（工作项与范围要点）、**优先级**（P0/P1/P2 及期内相对优先级）、**依赖**（前置期/任务/立项前提）、**AC 覆盖**（AC-006/AC-007 完整目标、其余增强项与新增 AC 说明）、**验收目标**（立项后细化为可验证 AC/用例）；§5 给出边界与立项约束（仅第一期纳入本期开发、逐项 `/intake → /design → /build`、不得静默扩范围）。
- 分期边界完全继承 `details.md` §8，未增删改 AC，未把第二/三期内容纳入本期。
- 验证层级按 `details.md` §6：AC-009 = 人工审阅（lead/用户审阅 `roadmap.md` 与 §8 一致性）。

## 6. 提交、推送与 CI

- 提交（`main` 分支，仅暂存本任务文件）：
  - `ae88363` `docs(FEAT-003): add phased roadmap document [T-009]`（`docs/features/FEAT-003/05-delivery/roadmap.md`，1 file changed, 109 insertions(+)）
  - `9cc365e` `docs(FEAT-003): add T-009 delivery report [T-009]`（`docs/features/FEAT-003/05-delivery/T-009-report.md`，1 file changed, 93 insertions(+)）
  - 本报告回填提交：`docs(FEAT-003): update T-009 report with CI results [T-009]`（docs-only，随后推送）
- 推送：`git push origin main` 两次均成功：`0b2e9a3..ae88363  main -> main`、`ae88363..9cc365e  main -> main`（未 force push、未绕行；PowerShell 因 stderr 输出显示为 RemoteException，但推送结果行确认成功）。
- CI（`gh run list --branch main --limit 4` 于 2026-12-30 查询）：
  - 最新 run **`52565864262`**（`CI`，head `9cc365e`，标题 `docs(FEAT-003): add T-009 delivery report [T-009]`）：查询时 `queued`，链接 https://github.com/TSamSun/Monorepo/actions/runs/52565864262
  - run **`52565656327`**（`CI`，head `ae88363`，标题 `docs(FEAT-003): add phased roadmap document [T-009]`）：查询时 `in_progress`，链接 https://github.com/TSamSun/Monorepo/actions/runs/52565656327
  - 上一 run `52562900612`（`0b2e9a3`，T-008 报告回填）：`success`
  - 两次 T-009 docs-only 提交仍触发完整 CI 工作流（`verify` + `admin-e2e`）；按流程不长时间阻塞等待，最终结论以 GitHub Actions 页面最新 run 为准（本报告回填提交为 docs-only，亦会另起 run）。
- 核实：`git log --oneline -3` = `9cc365e`（报告）、`ae88363`（roadmap）、`0b2e9a3`（T-008 回填）；`git status --short` 仅剩不属本任务的未追踪 FEAT-003 文档与 `prototypes/`，无本任务遗留文件。

## 7. 偏差与超范围

- 偏差：无（按 `plan.md` T-009 与 `details.md` §8 落档）。
- 是否超出方案范围：**无**（仅新增 `roadmap.md` 与本报告；未改代码/测试/配置/分析/方案/原型/STATUS；未新增依赖）。
- 未修改 `STATUS.md`（由 lead 维护）；`roadmap.md` 已按 `plan.md` T-009 范围落在 `05-delivery/`。

## 8. 已知限制与后续建议

- `roadmap.md` 为规划性文档：第二/三期的工作项编号（P2-x / P3-x）与「验收目标」为本落档补充，具体可验证 AC 与用例须在逐项 `/intake` 细化；未发明新 AC。
- 第二期 P2-5（Dashboard 短 TTL 缓存）是否实施取决于生产数据量性能实测（R-4）；P3-3（后台完整中文化）以 D-4 改口径为前提；P3-4/P3-5 以 M3/M4 立项为前提（已在表中标注条件）。
- 「一期已知限制与后续优化建议」仅为登记，不构成本期待办；是否纳入第二期由 lead/用户立项决定（不改变 `details.md` §8 边界）。
- AC-009 的最终确认属用户验收审阅（`/accept`），本报告不对用户验收结论做前置判断。
- docs-only 提交触发的 CI run 结论需以 GitHub Actions 页面为准（查询时为 `in_progress`）。
