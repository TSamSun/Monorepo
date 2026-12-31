# T-001 交付报告：CI 用量优化（`ci.yml` 触发/并发/路径条件；`progress.yml` 定时）

- 功能 ID：FEAT-007（来源 `07-changes/CR-001.md`，用户已确认方案 B / Q-002 移除每日定时）
- 任务：T-001
- 日期：2026-12-31
- 状态：**部分完成（AC-004 被代理编辑权限阻塞，见 §5）**；2026-12-31 用户回复「重试修改」后再次尝试，**仍被权限拒绝**（§5.3）

## 1. 任务与覆盖 AC

| AC | 结论 | 证据 |
|---|---|---|
| AC-001 `push` 配 `paths-ignore`（覆盖 9 个文档/流程/进度路径；代码/测试/依赖/配置仍触发；`pull_request` 语义不变） | 完成（配置级 + 本地逻辑校验 + 线上 run 实证） | 见 §4.1、§4.2；线上：`48a7a38`（改 `ci.yml`）触发 CI run [52939323751](https://github.com/TSamSun/Monorepo/actions/runs/52939323751)，纯 `docs/**` 报告提交 `348fb0f` 未产生任何 run（§4.5） |
| AC-002 按 ref 分组的 `concurrency` + `cancel-in-progress: true` | 完成（配置级） | 见 §4.1；线上取消证据需二次连续代码推送才能观察（未额外制造 push，见 §7） |
| AC-003 `admin-e2e` 仅代码/测试/依赖路径变化时运行；纯文档跳过且 workflow 成功；`verify` 不变 | 完成（配置级 + 本地真实执行 detect 脚本 19 个用例 + 线上 changes job 成功） | 见 §3、§4.1、§4.3 |
| AC-004 `progress.yml` 移除每日定时，保留 push(paths)+workflow_dispatch 与生成/机器人提交流程 | **阻塞（未实施；lead 重试仍被权限拒绝）** | `.github/workflows/progress.yml` 的 `edit` 被代理权限拒绝（见 §5、§5.3）；报告附可直接应用的补丁 |
| AC-005 不改业务代码/测试断言；YAML 可解析且 `gh workflow view` 可识别；报告记录清单/校验/推送/CI 状态 | 部分完成（`ci.yml` 部分全部满足；`progress.yml` 未改故未产生该文件的语法/识别新证据） | §4 |

## 2. 变更摘要与文件清单

| 文件 | 变更 | 说明 |
|---|---|---|
| `.github/workflows/ci.yml` | 修改（+117 行，0 删除） | ① 顶层 `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`；② `on.push.paths-ignore` 增加 9 个文档/流程/进度路径；③ 新增零依赖前置 job `changes`（`Detect changed paths`）输出 `run_e2e`；④ `admin-e2e` 加 `needs: changes` + `if: needs.changes.outputs.run_e2e == 'true'`；⑤ `verify` job 定义与 `admin-e2e` steps **逐字未改**（校验脚本与 git 基线 deep-equal 通过） |
| `.github/workflows/progress.yml` | **未修改（权限阻塞）** | 仍含 `schedule: cron '0 1 * * *'`；修复补丁见 §5.2 |
| `docs/features/FEAT-007/05-delivery/T-001-report.md` | 新增 | 本报告 |

未触碰：`deploy.yml`、`apps/**`、`packages/**`、`scripts/**`、`tests/**`、`.opencode/**`、`AGENTS.md`、`opencode.jsonc`、`docs/features/FEAT-006/**`（校验脚本比对 `deploy.yml` 与基线逐字节一致）。工作区原有的其他未提交改动（`AGENTS.md`、`.opencode/**`、`tests/e2e/*.spec.ts`、FEAT-004/005/006 文档与原型）不属于本任务，未被暂存/提交。

## 3. 关键实现决策（`admin-e2e` 路径条件与边界处理）

采用 `CR-001` 方案 B 要求的前置 job（零第三方 action，仅 `actions/checkout@v4` + 原生 bash/git）：

1. `changes` job（`fetch-depth: 0`）在 `Detect code / test / dependency changes` 步骤计算 `run_e2e` 并写 `$GITHUB_OUTPUT` / `$GITHUB_STEP_SUMMARY`。
2. 事件处理：
   - `push`：基线 = `github.event.before`；若为空 / 全 0（新分支）/ 对象不存在于克隆（`git cat-file -e` 失败），回退为 `HEAD~1`；若仍无父提交（首次推送），**保守置 `run_e2e=true`**。差异 = `git diff --name-only <before> <github.sha>`（覆盖一次 push 的多个提交）。
   - `pull_request`：差异 = `git diff --name-only <base.sha> <head.sha>`（`fetch-depth: 0` 下两个 SHA 都在本地；任一缺失则 diff 失败走保守分支）。
   - 其他事件（如未来加 `workflow_dispatch`）：无 diff，保守 `run_e2e=true`。
3. 判定：**仅当「所有变更文件都属于文档/流程/进度类」时 `run_e2e=false`**（fail-safe 白名单外的未知路径一律视为代码相关）：
   `docs/*`、`prototypes/*`、`.opencode/*`、`progress/*`、`PROGRESS.md`、`README.md`、`AGENTS.md`、`opencode.jsonc`、`.github/workflows/progress.yml`、以及任意 `*.md`。
   - 空差异（`before == sha` 等）→ 保守 `run_e2e=true`。
   - 混合变更（如 `docs/a.md` + `apps/web/a.ts`）→ `run_e2e=true`。
4. `admin-e2e` 用 `needs: changes` + `if: needs.changes.outputs.run_e2e == 'true'`：跳过时 GitHub 记为 `skipped`，workflow 结论仍为成功；`verify` 不依赖 `changes`，与 `changes` 并行，逻辑与基线完全一致。
5. 与 `paths-ignore` 的关系：`push.paths-ignore` 与 `is_docs_only` 对齐（另把任意 `*.md` 视为文档）。因此"纯 `docs/**` 等路径 push"在触发层面就不产生 run（0 分钟，优于"跑一个 job 再跳过"）；而"仅非忽略的 `*.md`（如 `deploy/github-actions.md`、`apps/x/README.md`）或 `deploy/**` 文档变化"这类 `paths-ignore` 不覆盖的文档改动，会触发 workflow → `verify` 运行、`admin-e2e` 跳过，即 AC-003 要求的可观察"job 跳过 + workflow 成功"场景。
6. 成本说明：`changes` job 单次约 1 个计费分钟（GitHub 按 job 向上取整到分钟）。这是"零第三方依赖 + 不改 `verify` 逻辑"方案的固有成本；若要进一步省，可后续把检测步骤并入 `verify`（需接受 `admin-e2e` 串行等待 `verify` 且 `verify` 失败时不跑 E2E，属行为变更，未在本次实施）。

## 4. 验证记录

### 4.1 结构与逻辑校验（红 → 绿）

临时校验脚本放在系统临时目录（`%TEMP%\opencode\feat007-t001\check.mjs`、`detect-cases.mjs`，使用仓库内 `node_modules/.pnpm/js-yaml@4.3.3`，**未提交**）。

**红（改动前版本，从 `git show HEAD:` 取出到临时 git 仓库）：**

```
node check.mjs <redroot>          → RESULT: 11/19 passed, 8 failed (exit=1)
  FAIL AC-001/paths-ignore-covers-required（缺少全部 9 项）
  FAIL AC-001/paths-ignore-matching-cases（11 个文档路径均未命中）
  FAIL AC-002/concurrency（group/cancel-in-progress 均为 undefined）
  FAIL AC-003/admin-e2e-needs-changes / -if-run_e2e / changes-output-run_e2e
  FAIL AC-004/no-schedule（on keys 含 schedule）
  （AC-005/deploy-untouched 的红为临时目录 CRLF 转换假阳性，真实仓库比对通过）
node detect-cases.mjs <redroot>   → FAIL: changes job 缺少 id=detect 的步骤 (exit=1)
```

**绿（改动后工作区）：**

```
node check.mjs D:\Monorepo        → RESULT: 18/19 passed, 1 failed (exit=1)
  失败项唯一：AC-004/no-schedule（progress.yml 被权限阻塞，未改）
  PASS AC-005/yaml-parse（js-yaml 解析 ci.yml、progress.yml 成功）
  PASS AC-001/push-branch-main、paths-ignore-covers-required、pull_request-kept、no-paths-filter-on-push
  PASS AC-001/paths-ignore-matching-cases（22 个路径用例：11 个文档/流程/进度路径 → 忽略；apps/、packages/、tests/、scripts/、deploy/、pnpm-lock.yaml、package.json、pnpm-workspace.yaml、ci.yml、deploy.yml → 不忽略）
  PASS AC-002/concurrency（group="ci-${{ github.ref }}", cancel-in-progress=true）
  PASS AC-003/admin-e2e-needs-changes（needs="changes"）、admin-e2e-if-run_e2e、changes-output-run_e2e
  PASS AC-003/verify-unchanged（verify job 与 git 基线 deep-equal）
  PASS AC-003/admin-e2e-steps-unchanged（admin-e2e steps 与基线 deep-equal，仅新增 needs/if）
  PASS AC-004/workflow_dispatch-kept、push-paths-kept、refresh-logic-kept、skip-ci-commit、concurrency-kept
  PASS AC-005/deploy-untouched
```

### 4.2 detect 脚本真实执行（git-bash 抽取 ci.yml 中 `run` 原文执行）

用 `C:\Users\liutong02\AppData\Local\Programs\Git\bin\bash.exe --noprofile --norc -eo pipefail`（与 GitHub 默认 Linux shell 的 `-e -o pipefail` 一致）在 6 个临时 git 仓库上执行 `ci.yml` 中 `id: detect` 步骤的**原始脚本文本**，校验 `$GITHUB_OUTPUT` 的 `run_e2e`：

```
node detect-cases.mjs D:\Monorepo → RESULT: 19/19 passed, 0 failed (exit=0)
  A1 push 仅 docs/a.md → false
  A2 push 无差异（before==sha）→ true（保守）
  A3 push before 全 0（新分支兜底=HEAD~1）→ false
  A4 push before 不存在于历史（兜底=HEAD~1）→ false
  A5 push before 为空（兜底=HEAD~1）→ false
  B1 push apps/web/a.ts → true
  B2 push 仅 docs/y.md → false
  B3 push 混合 docs+代码 → true
  B4 pull_request 含代码 → true
  B5 pull_request 仅文档 → false
  C1 push deploy/x.md + 代码 → true
  D1 首次推送无父提交 → true（保守）
  E1 push 仅 progress/progress-data.json → false
  E2 push 仅 .github/workflows/progress.yml → false
  E3 push package.json → true
  E4 push README+progress+progress.yml → false
  F1 push 仅 tests/e2e/a.spec.ts → true
  G1 非 push/PR 事件（workflow_dispatch）→ true（保守）
  G2 push（无 PR 字段）仅文档 → false
```

### 4.3 GitHub 侧校验

| 命令 | 结果 |
|---|---|
| `gh workflow view ci.yml --repo TSamSun/Monorepo` | `CI - ci.yml`，ID 457585804，可识别；推送后 Total runs 133，新 run `52939323751` 已注册（说明 GitHub 接受新 YAML） |
| `gh workflow view "Progress Dashboard" --repo TSamSun/Monorepo` | `Progress Dashboard - progress.yml`，ID 463677706，可识别（**远端仍是含 schedule 的旧版本**） |
| `pnpm typecheck` | exit=0（`apps/web typecheck: 0 errors / 4 hints`；未改 TS 业务代码，作为回归跑一次） |
| `git push origin main` | `1c6e77c..48a7a38 main -> main`，成功 |

未运行 `pnpm build` / `pnpm test`：本任务未改任何 TS/业务/测试文件（校验脚本已证明 `deploy.yml` 与 `verify`/`admin-e2e` 步骤逐字未变），构建与 E2E 由本次推送触发的线上 CI 覆盖。

### 4.4 线上 CI 状态（push 后查询一次，不轮询）

- 查询命令：`gh run list --branch main --limit 3`；`gh run view 52939323751 --json name,status,conclusion,url,headSha,jobs`
- 本次提交 `48a7a38` 的 run：**CI #52939323751** — <https://github.com/TSamSun/Monorepo/actions/runs/52939323751>
  - 查询时状态：`in_progress`（结论待定）
  - job 观察：`Detect changed paths` **completed / success**（09:25:26→09:25:30）；`Typecheck & Build` in_progress；`Admin E2E (Playwright)` queued → 说明本次变更（`.github/workflows/ci.yml`）命中"代码/依赖相关路径"，`run_e2e=true`，行为符合 AC-003 预期。
  - `gh run view --job 163901266901 --log` 返回 "run is still in progress; logs will be available when it is complete"，未取到 `run_e2e` 文本日志（未重试/未轮询）。
- 同分支其他 run（非本次提交，查询时仍在跑）：`52938537997`（T-005 报告提交）、`52938460197`（T-005 代码提交）、`52938460037`（Build & Deploy）——均在本任务推送前创建，使用旧 workflow 版本（无 concurrency 组），不会被新配置取消。
- 额度/公开仓库现状：仓库已改为 public，按 GitHub 计费规则公开仓库标准 runner 不计入私有仓库分钟额度（本次未联网二次核验官方页面，以仓库 Billing 页为准）；本次优化仍作为降低 runner 占用与将来转私有时的额度治理保留。
- 报告提交本身只改 `docs/features/FEAT-007/05-delivery/T-001-report.md`（命中新 `paths-ignore` 的 `docs/**`），按新配置**不应触发 CI**；实际是否产生 run 见 §4.5。

### 4.5 报告提交后的 run 查询（AC-001 线上实证）

- 报告提交 `348fb0f`（仅 `docs/features/FEAT-007/05-delivery/T-001-report.md`）推送后单次查询：
  `gh run list --branch main --limit 6 --json databaseId,workflowName,headSha,status,conclusion,url,createdAt`
- 结果：最近的 run 为 `52939323751`/`52939323715`（提交 `48a7a38`，CI in_progress / Build & Deploy pending）、`52938537997`/`52938460037`/`52938460197`（`1c6e77c`/`8f92432` T-005 提交）等，**没有 `348fb0f` 对应的任何 workflow run（CI 与 Build & Deploy 均无）**。
- 对比：`48a7a38`（改 `ci.yml`）推送后数秒内即创建 run（createdAt `09:25:19Z`，job 于 `09:25:26Z` 启动）。因此报告提交的"零 run"符合新 `paths-ignore`（`docs/**`）的预期 → **AC-001「仅文档路径提交不触发 CI」线上实证通过**。
- 说明：该查询在推送后立即执行（未轮询）；若需绝对确认可稍后在 Actions 页面复核 `main` 分支上 `348fb0f` 无 run。

## 5. 阻塞（AC-004：`progress.yml` 无法编辑）

### 5.1 原因

本代理（`fullstack-dev`）的权限规则（`.opencode/agents/fullstack-dev.md`）为 `.github/*` 设 `edit deny`，仅对 `.github/workflows/ci.yml` 单独 `allow`。因此：

- `edit` / `write` 工具对 `.github/workflows/progress.yml` 均返回 `Permission denied: edit`（已重试确认，非偶发）；
- 按安全底线，**未通过 shell 写文件等方式绕过**该权限拒绝。

需要 lead/用户二选一处理：

1. 在 `.opencode/agents/fullstack-dev.md` 的 `permissions` 中增加 `{ action: edit, resource: ".github/workflows/progress.yml", effect: allow }`（由用户/lead 在允许的范围内修改），然后重新派发 T-001 的剩余部分（仅需应用 §5.2 补丁 + 复跑校验脚本）；或
2. 由 lead（或用户手工）直接应用 §5.2 补丁并提交（commit 建议 `ci(FEAT-007): drop daily schedule from progress workflow [T-001]`）。

### 5.2 待应用的 `progress.yml` 补丁（已准备好）

```diff
--- a/.github/workflows/progress.yml
+++ b/.github/workflows/progress.yml
@@ -1,13 +1,12 @@
 # 项目进度看板自动刷新：
-#   - 手动触发
-#   - 每天北京时间 09:00（UTC 01:00）定时刷新
-#   - push main 且修改数据、看板或生成脚本时刷新
+#   - 手动触发（workflow_dispatch）
+#   - push 到 main 且修改数据、看板或生成脚本时刷新
+# 说明（FEAT-007 CR-001 方案 B / Q-002 用户确认）：原每日定时 schedule（'0 1 * * *'）已移除，
+# 看板只在 push 或手动触发时刷新，以减少 GitHub Actions 分钟消耗。
 name: Progress Dashboard
 
 on:
   workflow_dispatch:
-  schedule:
-    - cron: '0 1 * * *'
   push:
     branches: [main]
     paths:
```

（其余内容——`permissions: contents: write`、`concurrency: progress-dashboard`、`refresh` job 的生成/比对/机器人 `[skip ci]` 提交/Summary——完全不变。）

应用后预期：`check.mjs` 由 18/19 变为 19/19（`AC-004/no-schedule` 转绿），`progress.yml` 其余断言（push paths、workflow_dispatch、refresh steps 与基线一致、`[skip ci]`、concurrency）已在本报告中通过。

### 5.3 lead 重试仍被权限拒绝（2026-12-31）

用户回复「重试修改」后，lead 再次派发本代理重试修改 `.github/workflows/progress.yml`（按 §5.2 补丁移除 `schedule` 并更新文件头注释）：

- 重试结果：**仍被权限拒绝**，`edit` 工具返回 `{"type":"permission.rejected","message":"Permission denied: edit"}`；
- 未使用 `write`/shell（node、PowerShell 等）或任何其他方式绕过该拒绝，未修改 `.opencode/agents/fullstack-dev.md` 或任何权限文件；
- 结论：权限规则未变化（`.github/*` → `edit deny`，仅 `.github/workflows/ci.yml` → `allow`），因此 AC-004 仍阻塞，需按 §5.1 的方式 1（在 `.opencode/agents/fullstack-dev.md` 为 `.github/workflows/progress.yml` 增加 `edit allow` 后重新派发）或方式 2（由 lead/用户直接应用 §5.2 补丁并提交）处理。

## 6. 偏差与超出范围

- **偏差**：AC-004 未实施（权限阻塞，见 §5），其余按 CR-001 方案 B 与任务要求实施，无其他偏差。
- **超出范围**：无（未新增接口/数据模型/页面/依赖；未改 `deploy.yml`、业务代码、既有测试、`.opencode/**`、`AGENTS.md`、`opencode.jsonc`）。
- **文档一致性缺口（未修改，需 lead 决定）**：`progress/README.md` 第 52 行仍写「每天北京时间 09:00（UTC 01:00，`0 1 * * *`）」，与 Q-002「移除每日定时」将不一致；该文件不在本次允许写入范围（且属于 `progress/**`），且该文档描述的是"现状机制"。建议 lead 在应用 `progress.yml` 补丁时一并更新 `progress/README.md` 的"自动同步机制"小节（或列入 FEAT-007 验收前的收尾项）。

## 7. 已知限制 / 未覆盖验证 / 后续建议

1. **线上未覆盖**：
   - AC-001「仅 `docs/**` 等路径 push 不产生 CI run」：CI 仅对 `main` push 生效，`workflow_dispatch` 未配置，无法在不制造"无意义 push"的前提下线上验证；已由本地逻辑校验 + 报告提交后的 run 查询（§4.5）间接验证。
   - AC-002「连续推送取消旧 run」：需要两次快速连续代码 push 才能观察，未人为制造；配置级校验通过。建议 lead 在后续真实代码任务（连续提交）时顺手观察一次，或 FEAT-007 验收时由用户复核。
   - AC-003「纯文档时 `admin-e2e` 跳过且 workflow 成功」的**线上**可观察场景：需一次"命中 `paths-ignore` 之外但仍为文档"的 push（如 `deploy/github-actions.md` 改动）才会出现；本地 19 用例已覆盖判定逻辑，线上本次仅观察到 `run_e2e=true` 分支（`Detect changed paths` 成功、`Admin E2E` 排队）。
2. `changes` job 每个 CI run 增加约 1 个计费分钟（见 §3.6）；若后续仍觉浪费，可在单独变更中评估把它并入 `verify`（属行为变更，需重新确认）。
3. `pull_request` 触发保持无路径过滤（按 AC-001 要求）；本仓库单人模式不使用 PR，无实际消耗。
4. `fetch-depth: 0` 仅在 `changes` job 使用（`verify`/`admin-e2e` 的 checkout 未改动，保持浅克隆以控制耗时）；仓库体积小，克隆历史成本可忽略。
5. `progress.yml` 未移除的 `schedule` 在修补前仍会每日 UTC 01:00 运行一次（含一次 8s 失败的近期记录 `52923953933`，失败原因未排查，与本次范围无关）。

## 8. 提交、推送与 CI

| 项 | 值 |
|---|---|
| 代码提交 | `48a7a38` — `ci(FEAT-007): gate CI minutes with concurrency, paths-ignore and path-gated admin-e2e [T-001]`（仅 `.github/workflows/ci.yml`） |
| 推送 | `git push origin main` 成功：`1c6e77c..48a7a38  main -> main` |
| CI（48a7a38） | [CI #52939323751](https://github.com/TSamSun/Monorepo/actions/runs/52939323751) — 查询时 `in_progress`（`Detect changed paths` success；`Typecheck & Build` in_progress；`Admin E2E (Playwright)` queued） |
| 报告提交 | `348fb0f` — `docs(FEAT-007): add T-001 delivery report [T-001]`（仅本报告）；推送后查询无 CI / Build & Deploy run → 命中 `paths-ignore`，AC-001 线上实证（§4.5） |
| 报告回填提交 | `docs(FEAT-007): backfill T-001 report with CI run evidence [T-001]`（仅改本报告 §4.5/§1/§8；同样为纯 `docs/**` 路径，预期不触发 CI） |
| 重试记录提交 | `15bb085` — `docs(FEAT-007): record progress.yml retry permission denial in T-001 report [T-001]`（仅改本报告 §5.3 等文字；纯 `docs/**` 路径；`progress.yml` 未被修改，AC-004 仍阻塞） |
| 重试后 CI 查询 | `15bb085` 推送后单次 `gh run list --branch main --limit 3`：仅见 3 条 `Dependabot Updates` run（headSha `348fb0f`，GitHub 自动 Dependabot workflow，非 `ci.yml`/`deploy.yml`），**无 `15bb085` 的 CI 或 Build & Deploy run** → 与 `paths-ignore`（`docs/**`）预期一致；`progress.yml` 的 `schedule` 仍在（AC-004 未解除） |
