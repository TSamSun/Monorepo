# 实现报告 — T-005 补全跨页回归自动化（footer / 其它页面 / 跨页主题 / 请求清单 / SiteFooter 零 diff）

- 功能：FEAT-001
- 日期：2026-12-28
- 分支：`main`（工作区未提交；HEAD = `999d23d7e9e6b488c3920639a0a7b397186b9808`，即 STATUS.md 记录的本期基线 SHA）
- 覆盖 AC：AC-014（测试 T-14a/T-14b 主责）、AC-015（测试 T-15 E2E 部分 + T-N6）、AC-016（测试 T-16 跨页验证）、AC-025（测试 T-22）
- 依据：`04-plan/tasks.md` T-005、`03-design/test-strategy.md` §5（T-14a/T-14b/T-15/T-16/T-22）、§6（T-N6）、`03-design/api-contract.md` §2（跨页一致 / footer-note / 其它页面契约）、`03-design/architecture.md` §11
- **流程说明：合并实现（用户豁免逐任务 verify，见 `STATUS.md`「流程豁免记录」2026-12-28），待统一 verifier 验证。**
- **TDD 例外说明**：本任务为对最终形态的回归验证（预期先绿），非 TDD 红→绿流；依据 tasks.md T-005 任务卡「均为回归验证性质，非 TDD 红绿流——TDD 约定适用实现任务，本任务例外理由记入 impl 报告」。若出现红即视为发现回归缺陷（DEF-xxx）并回改对应切片；本次未出现缺陷。

## 变更摘要与文件

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `tests/e2e/cross-page.spec.ts` | 修改（扩展） | 保留原有 T-06；新增测试 T-14b、T-15、T-N6、T-16、T-22（每用例双 project 共 +10 条通过）及测试辅助函数（fixture 读取、主题状态读取、双主题组同构断言、按视口点击主题/真实导航、footer-note 原样断言） |
| `tests/e2e/source-contract.spec.ts` | 新增（T-004 已建；T-005 沿用其 T-14a 包装） | T-14a `git diff --exit-code` 包装在 T-004 落地，本任务复核其通过 |
| `docs/features/FEAT-001/05-delivery/T-005-impl.md` | 新增 | 本报告 |

未改动任何生产代码（无回归缺陷，无需回改）；未改 `SiteFooter.astro`（T-14a 退出码 0）、其它组件/页面/CSS/脚本/CMS/部署配置、受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`04-plan/**`、需求/设计/原型）；未 commit / 未 push / 未切分支。

## 新增/修改用例明细（test-strategy §5/§6 断言要点对照）

| 用例 | 覆盖 AC | 断言内容实现 |
|---|---|---|
| T-14b | AC-014 | 依次访问 `/`、`/products`、`/blog`、`/404`、`/products/inknote`（页面载入后逐页断言）：`.footer-note` 恰 1 个且可见；`textContent` 严格等于「Astro + Payload + PostgreSQL。本地优先，静态优先，不追踪读者。」；`innerHTML` 匹配 `/^Astro \+ Payload \+ PostgreSQL。<br\s*\/?>本地优先，静态优先，不追踪读者。$/`（br 结构原样）。状态码：`/`、`/products`、`/blog`、详情页 200，`/404` 为 404（见「与设计/计划的偏差」1） |
| T-15 | AC-015 | `/`：200、`main#main`、`.hero-grid`、`#products .section-head`、`#writing`、`#about` 各 1；`/products`：200、`main#main.products-page`、`.page-topline` 计数 1 且可见、`.products-index .product-row` 计数 = 夹具产品数（2）、`.download-band` 1；`/blog`：200、`main#main.blog-page`、`.page-topline` 1、`.blog-list .post-item` 计数 = 夹具文章数（5）、`.blog-aside` 1；`/products/inknote`：200、`main#main.product-page`、`h1` 含夹具产品名、`.product-features .section-head > p` 计数 1 且可见并含产品名、computed `font-size` > 0（共享规则样式生效） |
| T-N6 | AC-015（§6 负面） | 访问不存在路径 `/no-such-route-for-tn6`：HTTP 404；`main#main`、`.empty-panel` 各 1，`.empty-panel .eyebrow` 含「404 / NOT FOUND」；`.footer-note` 原样（同 T-14b 断言）；`expectThemeControlsIsomorphic`（header + 移动面板两主题组各 2 图标按钮、无文字节点、无 system）；点击 header 暗色 → `data-theme=dark`、localStorage=`dark`、4 枚按钮同步；点击亮色 → 回 `light`、storage=`light`、4 枚按钮同步 |
| T-16 | AC-016 | 双视口（desktop 1440 / mobile 390）均执行：`/products` 200 → 两主题组同构断言；按视口点击主题（桌面走 header 按钮、移动展开面板走 `.mobile-theme-switch` 按钮）切暗 → `data-theme=dark`、storage（键 `aicoglab-theme`）=`dark`、4 枚按钮 `aria-pressed`/`.is-active` 同步；**真实点击站内导航链接** `/products`→`/blog`（桌面 `.desktop-nav a[href="/blog"]`，移动展开面板 `#mobile-nav nav a[href="/blog"]`）→ `main#main.blog-page`、仍为 dark 且 storage=`dark`、两主题组同构、4 按钮同步（跨页导航偏好保留）；`/blog` 点选亮色 → light/storage light/同步；再点暗色 → dark/storage dark/同步；再真实导航回 `/products` → 仍 dark/storage=`dark`/4 按钮同步 |
| T-22 | AC-025 | `page.on('request')` 收集 `page.goto('/', { waitUntil: 'networkidle' })` 与 `page.goto('/products/inknote', { waitUntil: 'networkidle' })` 期间全部请求（每页单独清空收集）：每页请求数 > 0；每条请求 `new URL(url).origin === 'http://127.0.0.1:4399'`（全部同源、无第三方域；实测含文档、CSS/字体、site.js、favicon、图片等，无第三方域请求） |
| T-14a | AC-014 | 由 `tests/e2e/source-contract.spec.ts` 的 T-14a 用例包装：`git diff --exit-code 999d23d7e9e6b488c3920639a0a7b397186b9808 -- apps/web/src/components/SiteFooter.astro` 断言退出码 0（仅 desktop project 执行一次；浅克隆缺基线对象时显式 skip）。同时手工直接执行命令确认退出码 0 |

保留原有 T-06（AC-006 移动面板主题切换，仅 mobile 视口执行，desktop 按视口设计 skip）。

## 测试与验证

> 命令均在本机 PowerShell 经 `cmd /c` 执行，输出重定向到 `tests/.output/`（已 `.gitignore`）并以 `$LASTEXITCODE` 判定真实退出码（避免 PS 管道把 stderr 警告当错误导致假退出码 1，R-008）。

| 命令 | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `cmd /c "pnpm test tests/e2e/cross-page.spec.ts > log 2>&1"` | 本任务新增用例（T-14b/T-15/T-N6/T-16/T-22）+ T-06 | **通过，`EXITCODE=0`** | `11 passed, 1 skipped (32.3s)`：skipped = T-06 在 desktop project（按视口设计跳过） |
| `cmd /c "pnpm test tests/e2e/source-contract.spec.ts > log 2>&1"` | T-14a 包装 + T-004 静态断言复核 | **通过，`EXITCODE=0`** | `7 passed, 1 skipped (15.3s)`（skipped = T-14a 在 mobile project 不重复执行） |
| `cmd /c "pnpm test > log 2>&1"` | 全量首次完整运行（T-01~T-22 + T-N 自动化项） | **通过，`EXITCODE=0`** | `74 passed, 2 skipped (1.5m)`；skipped = T-06 desktop + T-14a mobile。对比基线 `57 passed, 1 skipped`：+17 passed（T-004 source-contract +7、T-005 cross-page +10）、+1 skipped（T-14a mobile，设计仅 desktop 执行一次） |
| `cmd /c "pnpm typecheck > log 2>&1"` | 类型检查 | **通过，`EXITCODE=0`** | apps/web `0 errors / 0 warnings / 5 hints`（5 hints 均为既有）；apps/cms Done |
| `cmd /c "pnpm build > log 2>&1"` | 构建（web + cms） | **通过，`EXITCODE=0`** | web（Astro）与 cms（Next）构建完成 |
| `cmd /c "git diff --exit-code 999d23d7e9e6b488c3920639a0a7b397186b9808 -- apps/web/src/components/SiteFooter.astro"` | T-14a 直接验证（AC-014 零 diff） | **通过，`T14A_EXIT=0`** | 零 diff 输出 |
| 端口检查 `netstat -ano \| findstr "LISTENING" \| findstr ":4399 :3199"` | 确认无残留服务（R-003/R-010） | 通过 | 运行后无 LISTENING 输出；运行前也确认无残留（确保非复用旧服务/stale dist） |

- **关于 TDD 红→绿**：本任务用例为回归性质（预期绿），按任务卡例外口径先写用例后运行即全绿（`11 passed, 1 skipped`），**未伪造红**；T-004 的红→绿证据见 `T-004-impl.md`。
- **缺陷记录**：**无 DEF-xxx**。全部新增回归用例首次完整运行即通过，未发现生产代码回归缺陷，因此无生产代码回改。
- **浏览器环境**：真实 Chromium（Playwright，desktop 1440×900 / mobile 390×844 两 project），构建产物环境（stub CMS `127.0.0.1:3199` + `dist/server/entry.mjs` `127.0.0.1:4399`），每次运行前无残留监听（webServer 重新构建 `@site/web`）。
- **未执行或不存在的检查及原因**：
  - 人工 Network 前后比对（§7.5，AC-025 人工部分）、人工多页目视（§7.7，AC-014/015 抽查）未执行：属 T-006 人工项，已按 `STATUS.md` 流程豁免记录留待用户验收；本任务以 T-22 请求清单自动断言 + T-14b/T-15 自动断言作为证据。
  - `pnpm dev`（localhost:4321）未启动（AC 硬判据以构建产物环境自动化为准，R-004）。

## 与设计/计划的偏差

1. **T-15/T-14b 对 `/404` 状态码的处理**：test-strategy §5 T-15 表述为「上述各页 HTTP 200」，而 `apps/web/src/pages/404.astro` 显式设置 `Astro.response.status = 404`（404 语义正确，不能也不应改为 200；不属于本期应改内容）。处理：T-14b 对 `/404` 断言状态码 404、其余四页 200；T-15 对四个内容页（`/`、`/products`、`/blog`、`/products/inknote`）断言 200 + main 关键结构；404 页的渲染/header 控件/footer-note 由 T-N6（未知路由 404 状态 + 内容断言）与 T-14b（`/404` footer-note）覆盖。以设计语义为准修正测试期望，未改生产代码。
2. **T-15 `/blog` 文章数断言**：补充断言 `.blog-list .post-item` 计数 = 夹具文章数（5）、`/products` `.products-index .product-row` 计数 = 夹具产品数（2），比「关键结构存在」更严格但依赖确定性 stub 夹具；如未来夹具数量变化，计数会随夹具 JSON 自动适配（测试读取夹具文件动态取值，不硬编码）。
3. **T-16 导航与主题操作方式**：桌面视口经 header 按钮点击主题、桌面 `.desktop-nav` 链接真实导航；移动视口展开移动面板经 `.mobile-theme-switch` 按钮点击主题、经 `#mobile-nav` 链接真实导航（而非仅 `page.goto`），更贴近真实跨页交互并同时覆盖移动面板同构。
4. **T-14a**：按可选口径包装入 `source-contract.spec.ts`（仅 desktop 执行、浅克隆时显式 skip 并注明原因，详见 `T-004-impl.md` 偏差 1）；直接 git 命令亦验证退出码 0。
5. **T-22 请求采集**：使用 `waitUntil: 'networkidle'` 确保页面加载完所有子资源后断言；采集的是浏览器端请求（服务端 SSR 对 stub CMS 的 `127.0.0.1:3199` 内部调用不会出现在 `page.on('request')` 中，符合 AC-025「不新增第三方浏览器请求」的判定对象）。
6. 无其它偏离；未改任何需求/设计/计划文档。

## 已知限制、风险与后续建议

- **无缺陷修复**：本任务未发现回归，因此未回改任何生产代码；若 verifier 阶段在执行/环境差异下出现失败，按任务卡记 DEF 并回改对应切片。
- **stale dist / 复用旧服务（R-010）**：`playwright.config.ts` 的 `reuseExistingServer: !CI` 在 4399 已有服务时会复用；本次每次运行前均确认 4399/3199 无监听，确保运行的是最新构建产物（T-004 CSS 改动已生效，source-contract 与计算样式均绿）。CI 环境不复用。
- **T-14a 浅克隆**：如在浅克隆（如未来 CI e2e job）运行，T-14a 用例会 skipped 而非失败；需以完整 git 历史或 verifier/release 手工执行该命令兜底（已写入 T-004 报告）。
- **`/404` 状态码口径**：T-15 未把 `/404` 记为 200（设计/实现语义均为 404），已在偏差 1 说明；供 verifier 知悉避免误判为覆盖缺口。
- **T-22 只覆盖首页与产品详情页**：按 test-strategy §5 T-22 断言要点（「首页/详情页」）实现；/products、/blog、/404 同源由共用 BaseLayout/SiteHeader/SiteFooter 结构自然保证，未逐一收集请求（可作后续增强）。
- **人工项**：AC-014/015 抽查、AC-025 Network 前后比对留待用户验收（T-006 已豁免）；自动化已提供替代证据。
- 后续建议：verifier 统一验证时重点复核 T-14a 手工命令、`/404` 偏差口径、T-16 双视口真实导航路径，以及全量 `pnpm test` 首次运行需无残留监听。

## 待确认问题

- 无阻塞问题。供主代理/verifier 知悉：
  1. T-15 `/404` 为 404 状态码（非 200）属设计语义，已在偏差 1 说明；如需严格按「各页 200」字面口径，需修改 404.astro 响应码（不建议，未做）。
  2. 全量 `pnpm test` 现为 `74 passed, 2 skipped`（相比基线 +17 passed / +1 skipped，均为新增用例与设计内跳过）。
  3. `04-plan/tasks.md` 状态列与 `STATUS.md` 由 delivery-lead 维护，本任务未改。

## DoD 自查

- [x] `pnpm test` 全量绿：`74 passed, 2 skipped`（desktop + mobile 两 project；T-01~T-22 自动化项 + T-N 系列全部通过；skipped 为设计内跳过）。
- [x] 无缺陷；若发现缺陷的口径已写明（本次无 DEF）。
- [x] 已写 `05-delivery/T-005-impl.md`（新增/修改用例与结果、缺陷记录、T-14a 结果）。
- [x] `pnpm typecheck`、`pnpm build` 退出码 0；未改生产代码；SiteFooter 零 diff；受保护文件零触碰；4399/3199 无残留监听。
- [ ] verifier 统一验证通过（本任务随 T-002~T-005 合并实现后一次性验证，待 `verifier` 执行）。
