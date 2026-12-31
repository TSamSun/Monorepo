# T-004 交付报告 · 供应商配置总览 + 连接测试 + SSRF 加固

- 功能：FEAT-005（FEAT-003 第二期后台增强 P2-1～P2-5）· 任务：**T-004**（规模 L，覆盖 AC-002；依赖无，顺序在 T-003 后）
- 覆盖 AC：**AC-002（供应商配置总览）**——AI/图库供应商列表页统一配置总览摘要条（已启用/已停用计数、默认项、未配 Key 计数）、单条连接测试与「测试全部已启用连接」（复用现有端点、逐个串行、失败脱敏、密钥不回显）、连接测试外呼前 SSRF/私网防护与本地 Ollama 白名单；既有密钥加密/掩码/留空保持/默认唯一/保存与校验反馈不回归。
- 日期：2026-12-31 · 执行：fullstack-dev
- 设计依据：`03-design/plan.md` §2/§3.1/§3.2/§4 T-004/§5 R-4、`03-design/details.md` §1.5（连接测试沿用现有端点 + 安全加固）、§2（现有端点改动说明）、§4 AC-002 测试策略、§5.3（ADR-003/Q-003 SSRF 与白名单）、§7 Q-003、§8 A-004、已确认原型 `02-prototype/interaction-spec.md` §6 与 `prototypes/FEAT-005/views.js` `viewProviders()`/`aiTest()`/`testAllConnections()`/`stockTest()`。

## 1. 实现摘要

### 1.1 SSRF / 私网防护（lib 层，外呼前；端点契约不变）
- `apps/cms/src/lib/ai-providers.ts` 新增并导出：
  - `checkOutboundTarget(rawUrl)`：`new URL` 解析失败 → `invalid`；非 `http:`/`https:` → `protocol`；URL 含用户名/密码 → `credentials`；主机名取 IP 字面量直接判断；**精确放行本地 Ollama**（`127.0.0.1` / `localhost` 且端口恰为 `11434`，http/https）；`localhost` / `*.localhost` 其余端口直接拒绝；其余域名用 `node:dns/promises.lookup({ all: true, verbatim: true })` 解析全部地址并逐一检查，解析失败/超时（3s 收敛）/空结果 → `dns` / `dns-timeout`。
  - 拒绝地址（`node:net.BlockList`）：IPv4 `0.0.0.0/8`、`10/8`、`100.64/10`、`127/8`、`169.254/16`（含 `169.254.169.254` 元数据）、`172.16/12`、`192.0.0/24`、`192.0.2/24`、`192.88.99/24`、`192.168/16`、`198.18/15`、`198.51.100/24`、`203.0.113/24`、`224/4`、`240/4`；IPv6 `::`、`::1`、`fc00::/7`、`fe80::/10`、`ff00::/8`、`2001:db8::/32`、`64:ff9b::/96`；并识别 `::ffff:` IPv4 映射地址（点分/十六进制形式）按 IPv4 规则判定；非标准 IP 文本保守拒绝。
  - `outboundTargetRejectionMessage(reason)`：中文可读脱敏文案（如「出于安全考虑，连接测试不允许访问内网或本地地址（仅放行本地 Ollama 127.0.0.1/localhost 的 11434 端口）」「Base URL 仅支持 http/https 协议…」「无法解析 Base URL 的主机名…」），不含密钥/内部栈/上游响应体。
  - `testProviderConnection` 在每次外呼前（Napkin status URL、openai-images `/models`、openai-compatible `/models` 与回退 `/chat/completions`）调用 `guardOutboundTarget`，被拒时返回 `{ ok:false, message }`（端点仍 200，输出结构不变）；`mock` 与 `anthropic` 分支保持原样；既有 20s `fetchWithTimeout` 超时、零成本 GET `/models`/Napkin status/最小 chat 回退与脱敏文案均未改动；Napkin 无 Key 检查仍在守卫之前（不触发 DNS）。
- `apps/cms/src/lib/stock-providers.ts`：`testStockProviderConnection` 在构造固定官方目标 URL（Pexels/Unsplash/Pixabay）后、`fetch` 前复用 `checkOutboundTarget`；失败返回脱敏文案（DNS 失败「无法解析 X 服务地址，无法连接 X 服务，请检查服务器网络」，其他「连接测试目标地址无效或不安全，已中止请求」）；15s `AbortSignal.timeout`、最小搜索请求与既有 401/403/429 脱敏文案保持不变；无 Key 提前返回分支不变。
- 端点 `apps/cms/src/endpoints/ai-providers.ts` / `stock-providers.ts` **未修改**：保持现有 `POST /api/ai-provider/test`、`POST /api/stock-provider/test` 输入（`id`/可选覆盖字段）、输出（`{ ok, message, status?, models?, provider }` 或 401/400/500）、鉴权与 `Cache-Control: no-store`。

### 1.2 供应商配置总览与连接测试（前端）
- 新增 `apps/cms/src/components/ProviderTestButton.tsx`（由 `ProviderListView` 直接 import，**无需改 importMap**）：
  - `ProviderOverviewBar`：摘要条容器 `.provider-list__summary.provider-summary`（`aria-label="供应商配置总览"`、`data-ac="AC-002"`）、徽标 `.provider-summary__badge`（`data-summary` + `is-on/is-off/is-default/is-error`，沿用 FEAT token：success/brand/neutral/danger）、汇总文本 `[data-test-summary]`（`role="status"`）、「测试全部已启用连接」按钮 `.provider-summary__test-all[data-test-all]`（测试中禁用并显示 `测试中…（done/total）`）。
  - `ProviderTestButton`：行内「测试」按钮 `.provider-list__test`（`aria-label="测试连接 <名称>"`，测试中「测试中…」并禁用，阻止冒泡避免触发行跳转）。
  - `ProviderTestResult`：行内结果 `.provider-list__test-result`（`data-test-status="testing|ok|error"`、`is-testing/is-ok/is-error`、`role="status"`、`title` 全文），展示服务端脱敏 `message`；`sanitizeProviderTestMessage` 去换行/折叠空白并截断 ≤160 字符。
- `apps/cms/src/components/ProviderListView.tsx`（增量增强，保留既有表格/搜索/分页/新建/编辑/删除/空态结构与全部 `.provider-list-*` 类名）：
  - 摘要条数据全部从当前列表真实 `docs` 派生：AI 页 `已启用 N` / `已停用 N` / `默认文本：<名称>`（存在时）/ `默认配图：…` / `默认生图：…` / `N 个未配置 Key` 或 `密钥齐备`；图库页 `已启用 N` / `已停用 N` / `默认图库：<名称>`（存在时）/ 未配 Key 徽标。随保存/刷新/筛选数据更新，不写死。
  - 单条测试：`POST /api/ai-provider/test` 或 `/api/stock-provider/test`，请求体**仅 `{ id }`**（密钥与配置由服务端按已保存记录读取/解密，前端不下发密钥/覆盖字段）；已停用记录（`enabled === false`）**不发起请求**并直接提示「供应商已停用，未发起请求」；HTTP 非 2xx 展示 `error` 或「测试请求失败（HTTP N）」，网络异常展示「测试连接失败，请稍后重试」；不展示任何密钥/响应原文。
  - 「测试全部已启用连接」：仅对当前列表 `enabled !== false` 的记录**逐个串行**调用同一单条端点（不新增批量端点），单条失败不阻塞其余项；无已启用记录时汇总「没有已启用的供应商可测试」；完成后汇总「连接测试完成：N 个已启用供应商中 X 个成功、Y 个失败（详见行内原因，均已脱敏）」，并更新每行结果；测试期间全部行测试按钮禁用。
- `apps/cms/src/components/ProviderSaveButton.tsx`、`AiProviderKeyField.tsx`、`StockProviderKeyField.tsx`、集合 `AiProviders.ts`/`StockProviders.ts`、`payload.config.ts`、`importMap.js` **均未改动**：密钥 AES-256-GCM 加密/仅回显后 4 位掩码/留空保持、默认项同能力唯一（自动取消其他默认）、图库默认需先有 Key、校验错误文案与保存成功后跳回列表等既有行为原样保留（由既有 `visual-pages.spec.ts` + 本任务 API 用例回归）。

### 1.3 样式（`apps/cms/src/app/(payload)/custom.scss` 末尾 T-004 组件级段）
- 新增 `.provider-list__summary` / `.provider-summary__items` / `.provider-summary__badge(.is-on/.is-off/.is-default/.is-error)` / `.provider-summary__actions` / `.provider-summary__result` / `.provider-summary__test-all` / `.provider-list__test-result(.is-ok/.is-error/.is-testing)` / `.provider-list__test`；`.provider-list__actions` 追加 `flex-wrap: nowrap`；≤720px 摘要条纵排；`prefers-reduced-motion` 无过渡。
- 全部沿用既有 FEAT token（`--success*`/`--danger*`/`--brand-*`/`--gray-*`/`--neutral*`/`--surface`/`--r-*`/`--sp-*`/`--fs-*`），未新增冲突 token、未改动既有规则与 token 定义；对比度经 `a11y-viewport.spec.ts` 双视口实测通过。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/lib/ai-providers.ts` | 修改：新增 `checkOutboundTarget`（BlockList 私网/元数据/环回/保留地址 + IPv6/IPv4 映射 + DNS 解析 3s 超时 + 本地 Ollama 11434 精确白名单）、`outboundTargetRejectionMessage`、`guardOutboundTarget`；`testProviderConnection` 在 Napkin/openai-images/openai-compatible（models+chat 回退）外呼前加守卫；不改超时/零成本/脱敏文案 |
| `apps/cms/src/lib/stock-providers.ts` | 修改：`testStockProviderConnection` 外呼前复用 `checkOutboundTarget`（固定官方域名同样校验）并返回图库场景脱敏文案；其余逻辑不变 |
| `apps/cms/src/components/ProviderTestButton.tsx` | 新增：`ProviderOverviewBar`（摘要条/汇总/测试全部按钮）、`ProviderTestButton`（行内测试按钮）、`ProviderTestResult`（行内脱敏结果）、`sanitizeProviderTestMessage` |
| `apps/cms/src/components/ProviderListView.tsx` | 修改：摘要条（真实数据派生）、单条测试/已停用跳过、测试全部逐个串行与汇总进度；保留既有列、表单、保存/校验/默认唯一/密钥掩码/分页/删除 DOM |
| `apps/cms/src/app/(payload)/custom.scss` | 修改：末尾追加 T-004 组件级样式（摘要条徽标、测试结果/按钮、响应式） |
| `tests/e2e-admin/provider-overview.spec.ts` | 新增：4 用例（API 级鉴权/SSRF/Ollama 白名单/无 Key/Key 留空保持/默认唯一；AI 页摘要+单条分支；AI 页测试全部串行/跳过停用/失败不阻塞/汇总；图库页摘要+单条/全部 mock）双视口 |
| `tests/e2e-admin/README.md` | 修改：新增 `provider-overview.spec.ts` 说明行 + T-004 供应商总览/连接测试 DOM 与 SSRF 约定 |
| `docs/features/FEAT-005/05-delivery/T-004-report.md` | 新增：本报告 |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS 文档、`apps/web`、端点 `endpoints/ai-providers.ts`/`stock-providers.ts`、集合 `AiProviders.ts`/`StockProviders.ts`、`payload.config.ts`、`importMap.js`、`ProviderSaveButton.tsx`、`AiProviderKeyField.tsx`、`StockProviderKeyField.tsx`、其他组件/既有 spec；`apps/cms/next-env.d.ts` 被 `next dev` 改写后已 `git restore`，未提交；无新增 npm 依赖；**无 DB 迁移**；无密钥/`.env` 改动。工作区其他未追踪/未提交改动（`.opencode/agents/lead.md`、`AGENTS.md`、`.opencode/agents/researcher.md`、`.opencode/commands/research.md`、`.opencode/skills/content-research/`、`docs/features/FEAT-004/**`、`docs/features/FEAT-005/{00-intake,02-prototype,03-design,STATUS.md}`、`prototypes/FEAT-004|005/`）未暂存、未纳入本任务提交。

## 3. TDD 红 → 绿证据

- 先写 `tests/e2e-admin/provider-overview.spec.ts`（数据前缀 `e2e-t4-<stamp>`；AI 临时记录 `afterAll` 按 id + 名称前缀清理并断言 0 残留，既有 AI 默认标记快照恢复；不改图库记录）。
- **红**（实现前，`--project admin-desktop --reporter=line`）：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts provider-overview.spec.ts --project admin-desktop --reporter=line`
  → **4 failed / 1 passed (2.4m)**（1 passed 为 `admin-setup`）。失败原因均暴露缺失行为：
  - API 用例：`http://127.0.0.1:8080/v1` 未加守卫时返回「无法连接 AI 服务…」而非安全拒绝文案，`toMatch(/不允许访问内网|仅支持 http|格式无效|包含用户名|无法解析/)` 失败；
  - 3 个 UI 用例：等待 `.provider-list__summary` 30s 超时（元素不存在）。
  - `afterAll` 清理正常（前缀兜底查询 0 残留）。
- **实现后首跑（desktop）**：`5 passed (53.1s)`（1 setup + 4 用例），一次转绿。
- **绿（目标 spec，双视口项目）**：
  `pnpm exec playwright test --config tests/playwright.admin.config.ts provider-overview.spec.ts --project admin-desktop --project admin-laptop --reporter=line`
  → **9 passed (1.0m)**（1 setup + 4 用例 × 2 视口）。

## 4. 执行过的命令与真实结果

| 命令 | 结果 |
|---|---|
| 红测（新 spec，desktop） | **4 failed / 1 passed (2.4m)**（缺失 SSRF 守卫与 `.provider-list__summary`；清理正常） |
| `provider-overview.spec.ts`（desktop） | **5 passed (53.1s)** |
| `provider-overview.spec.ts`（desktop+laptop） | **9 passed (1.0m)** |
| `visual-pages.spec.ts` + `tokens.spec.ts`（desktop） | **11 passed (1.3m)**（AI/图库供应商视觉 token、Key 留空保持/不回显、默认唯一、图库种子快照恢复、Napkin/能力组合校验、站点设置/用户/MediaPicker 回归全部通过） |
| `a11y-viewport.spec.ts`（desktop+laptop） | **9 passed (1.4m)**（AI/图库供应商页含新增摘要条/测试结果双视口无横向溢出、对比度与键盘基线通过） |
| `regression.spec.ts`（desktop） | **3 passed (51.7s)**（全链路含 AI 供应商编辑页 Key 留空保持原掩码、不回显） |
| `pnpm --filter @site/cms typecheck` | 通过（`next typegen` + `tsc --noEmit` 无错误） |
| `pnpm typecheck` | 通过（cms Done；web 0 errors / 0 warnings / 5 hints） |
| `pnpm build` | 通过（web Server built；cms Next.js 16.3.3 `Compiled successfully`、TypeScript 完成、`/admin/[[...segments]]` 与 `/api/[...slug]` 动态路由构建成功） |
| `pnpm test` | **82 passed, 2 skipped (1.6m)**（与既有 82 passed 基线一致） |
| `git restore -- apps/cms/next-env.d.ts` | 已还原自动改写，不提交 |
| `gh run view 52887284009 --json status,conclusion,jobs`（T-003 代码+报告 CI run，head `4bcaf8d`） | **completed / success**（18m9s）：`Typecheck & Build` completed/success、`Admin E2E (Playwright)` completed/success；链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284009 |
| `gh run list --branch main --limit 4/6`（T-003 相关） | T-003 报告回填提交 `937dfc9` 的 `CI` run `52887697685` 查询时 **in_progress**（16m59s，按纪律未等待/未轮询）；`Build & Deploy` run `52887284043`（`4bcaf8d`）completed/success（7m26s）；T-002 纯文档 run `52884071150` 仍为 completed/failure（既有 `list-status.spec.ts` 失败，已在 STATUS 记录，本任务未处理） |
| `git push origin main` | **成功**：`937dfc9..c1b84b4  main -> main`（PowerShell 将 stderr 进度行标红致 exit 1，实际已推送；`git status -sb` 为 `## main...origin/main` 已同步） |
| `gh run list --branch main --limit 6` + `gh run view 52889787898` / `52889787863`（推送后单次查询，head `c1b84b4`） | `CI` run `52889787898` **completed / failure（8s）**、`Build & Deploy` run `52889787863` **completed / failure（4s）**；annotations：**两个 job 均未启动**，原因为 GitHub 账号级提示 `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`；**非代码/测试失败**（`steps: []`、无日志，尚未在 runner 上执行任何步骤）；链接：https://github.com/TSamSun/Monorepo/actions/runs/52889787898 、https://github.com/TSamSun/Monorepo/actions/runs/52889787863 |

> 未运行：全量 `pnpm test:admin`（按测试纪律留给 T-010 一次执行）；未改动的 `dashboard`/`sidebar`/`identity`/`edit`/`list-status`/`list-header-toolbar`/`navigation`/`media-*` 等 spec 未运行（供应商页改动仅限 `ProviderListView`/新组件/`custom.scss` 追加段与 provider lib 测试函数，相关回归已由 `visual-pages`/`a11y-viewport`/`tokens`/`regression` 覆盖）。本轮 Next dev 未出现 `chunk.reason.enqueueModel` RSC 异常；测试结束时服务端有嵌入式 PG teardown 阶段的 `Connection terminated unexpectedly` 日志噪声（既有 harness 关闭现象，不影响用例结果）。

## 5. 偏差与范围说明

- **图库页「无新增/删除」与现状/原型的差异**：原型 interaction-spec §6/§10 写「图库无删除按钮、无新增按钮」，但仓库现状 `ProviderListView` 对所有集合均渲染页头「新建」按钮（`hasCreatePermission`）与行内「删除」按钮（`hasDeletePermission`），且既有 `visual-pages.spec.ts` **明确断言**图库页页头 `.btn--style-primary`「新建」按钮存在（行 695）。为遵守「不破坏 visual-pages 回归 / 只做任务范围 / 不改 access」约束，本任务**保留现状的图库新建/删除按钮不变**（未新增能力、也未移除既有控件）；`disableBulkEdit: true`/`disableBulkDelete: true` 与集合 access 未改。如产品口径要求图库页隐藏新建/删除，需另立变更并同步修改 `visual-pages.spec.ts` 断言（超出本任务范围）。
- **列表摘要统计口径**：摘要条基于当前列表页 `docs`（默认页面全部记录）实时派生；当供应商记录超过单页分页上限时，计数仅反映当前页。当前种子/实际记录数量（图库 3 条、AI 少量）远小于默认分页上限，未新增额外聚合请求；若未来记录很多需改为全量/服务端聚合（后续建议）。
- **「已停用」记录处理**：单条点击已停用记录不调用端点，直接行内提示「供应商已停用，未发起请求」（与原型一致；端点契约未改，未在服务端新增 enabled 拒绝逻辑）；「测试全部」只枚举 `enabled !== false` 记录，停用记录不调用且不产生结果。
- **无 Key 记录处理**：不跳过，交由现有端点按真实规则处理（AI openai-compatible 允许无 Key 如本地 Ollama；Napkin 无 Key 返回「未配置 API Key…」；图库无 Key 返回「未配置 API Key，无法测试连接」）；前端仅展示端点返回的脱敏文案。
- **SSRF 防护边界（已知限制）**：校验在 DNS 解析后对解析结果做检查，但 `fetch` 自身会再次解析（DNS rebinding 时间窗）——Node 内置 fetch 无法在不引入依赖/自定义 dispatcher 的前提下钉住已校验 IP；本任务按范围不新增依赖，已在 §7 记录。重定向（3xx）由 fetch 默认 follow，可能跳到私网地址——当前 endpoint 目标通常不会返回重定向，但为残余风险，后续可在 lib 层改为 `redirect: 'error'` 或逐跳校验（需评估对现网供应商兼容性）。
- **是否超出方案范围：无**。未新增端点/字段/迁移/依赖/权限模型，未改集合 hooks/access/保存按钮/密钥逻辑，未改其他集合/组件/既有 spec，未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、分析/方案/原型/STATUS。

## 6. 提交、推送与 CI

- 代码/测试/README 提交：**`c1b84b4`** — `feat(FEAT-005): add provider overview and connection tests with SSRF guard [T-004]`（仅 7 个本任务文件：`lib/ai-providers.ts`、`lib/stock-providers.ts`、`components/ProviderTestButton.tsx`、`components/ProviderListView.tsx`、`app/(payload)/custom.scss`、`tests/e2e-admin/provider-overview.spec.ts`、`tests/e2e-admin/README.md`；不含 `next-env.d.ts` 及工作区无关改动）。
- 推送：**成功**（`git push origin main` → `937dfc9..c1b84b4  main -> main`；推送后 `git status -sb` 为 `## main...origin/main`，无 ahead/behind；未 force push、未切分支、未改 remote）。
- **T-003 CI 结论（本次回填）**：`CI` run `52887284009`（head `4bcaf8d`，含 T-003 代码 `a1c131f`）：**completed / success**（18m9s），jobs：`Typecheck & Build` success、`Admin E2E (Playwright)` success。链接：https://github.com/TSamSun/Monorepo/actions/runs/52887284009 。T-003 报告回填提交 `937dfc9` 的 `CI` run `52887697685` 查询时 in_progress（纯文档提交，按纪律未等待）；T-002 纯文档 run `52884071150` 的既有 `list-status.spec.ts` 失败保持记录，不属本任务。
- **T-004 CI（head `c1b84b4`）**：
  - `CI` run `52889787898`：**completed / failure（8s）**；两个 job（`Typecheck & Build`、`Admin E2E (Playwright)`）均 **未启动**，annotations 为账号级 GitHub Actions 计费/额度提示（`The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`），`steps` 为空、无执行日志——**不是代码/测试失败**，需用户/lead 处理 GitHub 账号 Billing & plans（付款方式/ spending limit）后重跑。链接：https://github.com/TSamSun/Monorepo/actions/runs/52889787898
  - `Build & Deploy` run `52889787863`：**completed / failure（4s）**，同一账号级计费/额度 annotation（`Deploy to Ubuntu Server` 未启动）。链接：https://github.com/TSamSun/Monorepo/actions/runs/52889787863
  - 说明：推送后按纪律只做单次 `gh run list` / `gh run view` 查询，未轮询等待；本报告提交（纯文档）会再次触发 run，若账号额度恢复后可一并以最新 run 验证 `verify`/`admin-e2e`；在此之前 CI 结论需 lead 记录为「受账号计费阻塞，待重跑」。

## 7. 已知限制与后续建议

- **CI 受 GitHub 账号计费阻塞**：`c1b84b4` 的 `CI`/`Build & Deploy` 两个 run 在 runner 启动前即失败（见 §6），本地 `typecheck`/`build`/目标 E2E/回归/`pnpm test` 均已真实通过；需用户/lead 检查 GitHub 账号 Billing & plans（付款失败或 spending limit）后由 lead 触发/等待新 run 回填 `verify` + `admin-e2e`，不要以本次 failure 判定代码失败。
- **SSRF 残余风险**：① DNS rebinding（解析检查与 fetch 再次解析之间的时间窗）；② `fetch` 默认跟随 3xx 重定向，若公网目标返回 302 指向内网地址未被逐跳拦截；③ 本任务按方案「仅测试连接函数」加固，正常业务调用路径（AI 生成/图库搜索）未加同样守卫（供应商配置为管理员可信输入，且方案仅要求连接测试）。后续如需彻底收敛，可在 lib 层统一 `redirect: 'manual'`/逐跳校验并使用自定义 undici dispatcher 固定解析 IP（需评估依赖/兼容性，另立变更）。
- **DNS 解析超时 3s**：`lookup` 无原生超时，用 `Promise.race` 收敛为 3s 返回「无法解析…」；极端慢 DNS 环境下会提前失败（合理降级）。本地 Ollama 白名单精确为 `127.0.0.1`/`localhost` + 端口 `11434`；若用户以其他主机名/IP（如 `host.docker.internal` 或自定义端口）运行 Ollama，会被安全拒绝——需按需扩展白名单（当前严格遵守 details/原型约定）。
- **端到端测试为 mock 驱动**：UI 层成功/失败/测试全部用例通过 `page.route` mock 连接测试端点保证确定性（不发起真实外呼）；真实端点行为由 API 级用例覆盖（SSRF 拒绝、DNS 失败、Ollama 白名单不被前置拒绝、Napkin/图库无 Key 失败、未登录 401/`no-store`、Key 留空保持/默认唯一）。未在测试中真实连通任何外部 AI/图库/本地 Ollama 服务。
- **摘要条分页口径**：见 §5（当前页 `docs` 派生）；记录量大时建议改为全量计数或服务端聚合。
- **无已启用供应商**：`测试全部` 点击后仅在汇总区提示「没有已启用的供应商可测试」，未单独自动化覆盖（低风险分支）；`enabled` 全部停用时按钮仍可点击并给出该提示（非禁用）。
- **T-010 回归**：收尾任务需运行全量 `pnpm test:admin` 一次，复核既有 `visual-pages`/`a11y`/`tokens`/`regression` 与新增 `provider-overview` 全绿、无 `e2e-t4-` 残留；并复核 T-002 纯文档 run 的 `list-status.spec.ts` 失败是否偶发。
