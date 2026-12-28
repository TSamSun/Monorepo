# 实现报告 — T-001 搭建 Playwright E2E 测试基建（stub CMS + 构建产物环境）并跑通冒烟

- 功能：FEAT-001
- 日期：2026-12-28
- 分支：`main`（工作区未提交，HEAD 基线 `999d23d`）
- 覆盖 AC：支撑 AC-001~025 全部自动化验证（测试 T-01~T-22 的运行 harness）；本任务自身直接验证 AC-024 链路前提（基建不破坏 `pnpm typecheck`/`pnpm build`）
- 依据：`04-plan/tasks.md` T-001、`03-design/test-strategy.md` §1~§5/§8、`03-design/architecture.md` §3/§10/§11、`03-design/adr/ADR-002-playwright-e2e-test-framework.md`、`03-design/open-issues.md` OI-2/OI-4、`04-plan/risks.md` R-001/R-002/R-003/R-008/R-010

## 变更摘要与文件

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `tests/playwright.config.ts` | 新增 | `testDir:'./e2e'`；`outputDir: tests/.output/test-results`；reporter：`list`（CI 为 `line`）+ `html`（`.output/html-report`、`open:'never'`）；`use: { baseURL:'http://127.0.0.1:4399', colorScheme:'light', trace:'retain-on-failure', screenshot:'only-on-failure', video:'off' }`；projects：`desktop`（chromium 1440×900）、`mobile`（chromium 390×844、`isMobile`/`hasTouch`）；`webServer`：`command:'node tests/helpers/serve.mjs'`、`cwd` 仓库根、`url:'http://127.0.0.1:4399/healthz'`、`timeout:240_000`、`reuseExistingServer:!process.env.CI`（注释写明复用前提=4399 上已有服务必须同样由 serve.mjs 启动；残留旧进程会复用旧 dist，R-010） |
| `tests/e2e/harness.spec.ts` | 新增 | 冒烟 5 例（对现状代码直接为绿，见 TDD 例外）：① `GET /healthz` 200 + `{ok:true,service:'web'}`；② 首页 200 + `.hero-topline` 计数 1 + `#writing` 含夹具文章标题（运行期 SSR 命中 stub）；③ `/products/<夹具 slug>` 200 + `h1` 含夹具产品名 + `.product-features .section-head > p` 含产品名（stub+SSG+OI-2）；④ 首页 `waitUntil:'load'` 无 `pageerror`；⑤ 现状基线（before）：桌面主题组 3 枚文字按钮「亮/暗/系统」、全页 `[data-theme-set]` 共 6 枚（供 T-002 改写/移除） |
| `tests/helpers/serve.mjs` | 新增 | webServer 单进程入口：进程内 stub CMS(127.0.0.1:3199) → 子进程 `pnpm --filter @site/web build`（env `CMS_INTERNAL_URL`，等待退出并检查退出码；失败/缺入口非零退出并关闭 stub）→ 端口占用预检 → `process.env.HOST/PORT/CMS_INTERNAL_URL`（并删除 `ASTRO_NODE_AUTOSTART` 确保 import 即监听）→ 进程内 `await import(pathToFileURL(apps/web/dist/server/entry.mjs))`；`E2E_SKIP_BUILD=1` 逃生门（注释标明改源码/根 `.env` 后禁用） |
| `tests/helpers/cms-stub.mjs` | 新增 | 原生 node:http 127.0.0.1:3199；`GET /api/products` → `{docs,totalDocs}`、`GET /api/posts` → `{docs,totalDocs}`、`GET /api/globals/site-settings` → `{socialChannels}`；支持 `where[slug][equals]` 过滤，其余查询参数忽略；非 GET → 405、未知路径 → 404；`E2E_STUB_VERBOSE=1` 时打印全部请求，否则仅打印 ≥400 |
| `tests/helpers/contrast.ts` | 新增 | WCAG 2.1 相对亮度/对比度 + `rgb()/rgba()/#rgb/#rrggbb` 解析（供 T-18；`tsc --noEmit` 通过、黑白色对比度校验=21） |
| `tests/fixtures/cms/products.json` | 新增 | 2 个产品：`inknote`「墨记 InkNote」（features 3 条）、`codepath`「码径 CodePath」（features 2 条）；字段对齐 `@site/shared` `ProductDetail`（含 `id/name/slug/summary/tags/features[{id,text}]/screenshots/publishedAt/_status:'published'/createdAt/updatedAt/seo`） |
| `tests/fixtures/cms/posts.json` | 新增 | 5 篇文章（≥4），字段对齐 `PostSummary`；首条标题「构建本地优先系统的三条经验」含「系统」二字（供后续 AC-005 作用域校验） |
| `tests/fixtures/cms/site-settings.json` | 新增 | `socialChannels` 2 条：wechat（QR，`placements` 含 `about/footer/article`）+ github（link，`placements:['about']`），覆盖 `about-social` 分支 |
| `tests/.gitignore` | 新增 | 忽略 `.output/`（失败 trace/截图、HTML 报告） |
| `package.json` | 修改 | devDependencies 增 `"@playwright/test": "1.66.1"`（精确版本，与仓库既有 devDeps 风格一致）；scripts 增 `"test": "playwright test --config tests/playwright.config.ts"`、`"test:e2e": "playwright test --config tests/playwright.config.ts"` |
| `pnpm-lock.yaml` | 修改 | 由 `pnpm add -Dw @playwright/test` + `pnpm install --lockfile-only` 生成；新增 `@playwright/test@1.66.1` / `playwright@1.66.1` / `playwright-core@1.66.1` 及 root importer 条目 |

未改动：`apps/**` 源码与配置、`.github/`、`.opencode/`、`AGENTS.md`、`opencode.jsonc`、需求/设计/原型/计划其它内容；未 commit / 未 push / 未切分支。

## 测试与验证

| 命令 | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `pnpm add -Dw @playwright/test`（经 `pnpm.cmd`） | 安装唯一新增 devDependency | 通过 | `+ @playwright/test ^1.66.1`；随后 pin 为 `1.66.1` 并 `pnpm install --lockfile-only` | 
| `pnpm exec playwright install chromium`（默认 CDN） | 下载 chromium | **失败（R-001 触发）** | 600s 超时；`cdn.playwright.dev` 连接超时（`curl` 返回 000），临时 zip 0 字节；`ms-playwright` 未落地任何浏览器 |
| `$env:PLAYWRIGHT_DOWNLOAD_HOST='https://cdn.npmmirror.com/binaries/playwright'; pnpm exec playwright install chromium` | 用镜像重试 | 通过 | 下载 `chromium-1260`（Chrome for Testing 161.0.8219.4）、`chromium_headless_shell-1260` 138.9MiB、`ffmpeg-1013`、`winldd-1007` 到 `%LOCALAPPDATA%\ms-playwright` |
| `pnpm exec playwright test --config tests/playwright.config.ts --list` | 校验配置/用例加载 | 首次失败→修复后通过 | 首次：`Configuration Error: HTML reporter output folder clashes with the tests output folder`；改为 `.output/test-results` + `.output/html-report` 分设子目录后：`Total: 10 tests in 1 file`（desktop 5 + mobile 5） |
| `pnpm test`（全量，cmd 执行） | 两 project 冒烟 | **通过，退出码 0** | `Running 10 tests using 2 workers` → `10 passed (25.1s)`（desktop+mobile 各 5 例全绿；首次运行含 serve 构建+启动） |
| `pnpm test`（typecheck+build 之后复跑） | 确认无回归、留下夹具 dist | **通过，退出码 0** | `10 passed (24.6s)`；结束后 4399/3199 无 LISTENING 端口（无残留进程） |
| `pnpm test --project=mobile`（cmd） | 单 project 参数可用性（R-008） | **通过** | 仅 mobile：`5 passed (22.2s)` |
| `pnpm test -- --project=mobile`（cmd） | 验证 design §8.1 写法 | **参数未生效（仅记录，不改文档）** | pnpm 10.12.4 将 `--` 原样透传：实际命令 `playwright test --config ... "--" "--project=mobile"`，仍跑 10 例；**可用写法：`pnpm test --project=mobile`**（不加 `--`） |
| `pnpm exec playwright test --config tests/playwright.config.ts --list --project=mobile` | 等价写法 | 通过 | `Total: 5 tests in 1 file` |
| `pnpm test tests/e2e/harness.spec.ts --list` / `pnpm test:e2e --list` | 文件过滤与 `test:e2e` 脚本 | 通过 | `Total: 10 tests in 1 file` |
| `pnpm typecheck && pnpm build`（cmd） | AC-024 链路前提 | **通过，退出码 0** | typecheck：`apps/web typecheck: - 0 errors / - 0 warnings / - 5 hints`、`apps/cms typecheck: Done`；build：web 构建成功，cms Next 构建完成 |
| `E2E_SKIP_BUILD=1 node tests/helpers/serve.mjs`（经临时脚本） | 逃生门 | 通过 | `READY in 1.1s`；首页/详情/索引/博客均 200 且夹具数据在位；注释已标明改源码后禁用 |
| `node tests/helpers/serve.mjs`（E2E_STUB_VERBOSE=1，手工两轮） | OI-2 与三类调用面 | 通过 | 就绪 14–15s；stub 命中 `GET /api/products`、`GET /api/posts`、`GET /api/globals/site-settings` 均 200（构建期 + 运行期）；`/healthz` 200；`/`、`/products/inknote`、`/products/codepath`、`/products`、`/blog` 均 200；终止后端口释放 |
| `pnpm exec tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --strict tests/helpers/contrast.ts` | 辅助文件类型检查 | 通过，退出码 0 | 另手工校验 `contrastRatio('#000000','#ffffff') === 21`、`rgb(14, 20, 18)` 解析正常 |

- **先失败后通过证据（红→绿）**：
  - 本任务为首次搭建测试基建，按 `test-strategy.md` §1 与任务卡声明 **TDD 例外**：冒烟断言针对现状基线（before）应直接绿，本期新断言自 T-002 起先红后绿。
  - 实际出现的红→绿：`--list` 首次因 HTML 报告目录与测试产物目录冲突报 `Configuration Error`（红）→ 分设 `.output/test-results` 与 `.output/html-report` 后配置加载通过（绿）。
- **手工/浏览器验证**：真实 Chromium（Playwright 1.66.1 / Chrome Headless Shell 161.0.8219.4）在 desktop 1440×900 与 mobile 390×844 双 project 执行冒烟；首页无未捕获脚本错误（`pageerror` 为空）；首页与详情页渲染夹具数据。
- **未执行或不存在的检查及原因**：
  - 默认 CDN 浏览器下载未成功（网络无法访问 `cdn.playwright.dev`），改用 npmmirror 镜像完成安装（见「偏差」）；CI 侧（ubuntu）是否需镜像由用户/T-007 视 runner 网络决定。
  - 未执行 `git diff --exit-code` 类检查（无基线要求，T-14a 属 T-005/T-006）。
  - 未做构建失败非零退出的破坏性演练（需临时改源码，越过本任务边界）；`serve.mjs` 中构建退出码/缺入口/端口占用的非零退出路径已按代码逻辑实现并复核。

## OI-2 结论（运行时验证）

- **结论：`CMS_INTERNAL_URL` 优先机制成立**（`CMS_INTERNAL_URL > PUBLIC_CMS_URL > 默认 http://localhost:3000`，`apps/web/src/lib/cms.ts` L53–62）。未读取根 `.env` 内容，未修改任何生产代码，无需 webServer env 额外注入方案。
- **证据**：
  1. 构建期：`serve.mjs` 以 env `CMS_INTERNAL_URL=http://127.0.0.1:3199` 执行 `pnpm --filter @site/web build`；`getStaticPaths()` 命中 stub `/api/products`（verbose 日志 200），生成 `/products/inknote`、`/products/codepath` 夹具详情页。
  2. 运行期：`/` SSR 返回 200 且渲染夹具文章标题「构建本地优先系统的三条经验」与夹具产品名「墨记 InkNote」（`#writing` 含该标题；stub `/api/posts`、`/api/products`、`/api/globals/site-settings` 均命中 200）。
  3. 冒烟断言：`/products/inknote` 200 + `h1` 含「墨记 InkNote」+ `.product-features .section-head > p` 含产品名；若非 stub 数据源，构建期不可能产出该 slug。
- 备注：根 `.env` 可能定义了 `PUBLIC_CMS_URL=http://localhost:3000`（本机 `pnpm dev` 的 CMS 亦在 3000 监听），实际仍命中 stub，进一步佐证优先级。

## 与设计/计划的偏差

1. **HTML 报告目录位置**：Playwright 不允许 HTML reporter `outputFolder` 与 `outputDir` 相同（会清理产物目录导致冲突），故测试产物落 `tests/.output/test-results/`、HTML 报告落 `tests/.output/html-report/`（均在 `tests/.output/` 内，已被 `tests/.gitignore` 忽略）。与 test-strategy §3.3「失败留存 trace/截图到 tests/.output/」实质一致。
2. **`harness.spec.ts` 追加 2 项基线断言**（任务卡冒烟四项之外）：① 首页 `#writing` 含夹具文章标题——强化 OI-2 运行期验证；② 现状主题组 3 枚文字按钮（桌面「亮/暗/系统」、全页 6 枚 `[data-theme-set]`）——对齐 `tasks.md` T-002 卡片中「把现状『3 文字按钮』基线断言改写/移除」的预期，便于 T-002 做红→绿基线切换；若 verifier 认为超出 T-001 冒烟口径，可删除该用例。
3. **devDependency 版本写法**：`pnpm add -Dw` 默认写入 `^1.66.1`，按仓库既有 devDeps 精确版本风格与 test-strategy「lockfile 锁定精确版本」改为 `"1.66.1"` 并 `pnpm install --lockfile-only` 同步锁文件。
4. **`pnpm-lock.yaml` 附带差异**：pnpm 10.12.4 重写 lockfile 时移除了部分包的 `libc:` 字段，并因 `next` 将 `@playwright/test` 记为可选 peer 而更新了相关 peer 快照字符串；属 pnpm 自身规范化与依赖图自然结果，无版本升级。
5. **R-008 参数透传实测差异**：设计 §8.1 写的 `pnpm test -- --project=desktop` 在 pnpm 10.12.4 下会把 `--` 原样传给 Playwright，导致 `--project` 未按预期生效（实测仍跑 10 例）；**实际可用写法为 `pnpm test --project=mobile`（不加 `--`）或 `pnpm exec playwright test --config tests/playwright.config.ts --project=mobile`**；文件过滤 `pnpm test tests/e2e/<file>.spec.ts` 实测可用（`--list` 验证）。未改设计文档，后续任务按本报告可用写法执行。
6. **R-001/OI-4 浏览器下载**：默认 `cdn.playwright.dev` 在 600s 内无响应（HEAD 超时、临时 zip 0 字节）；改用 `PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright` 经复测可达（HTTP 200）后成功安装 chromium + headless shell 到 `%LOCALAPPDATA%\ms-playwright`。该镜像仅为本地安装时的临时环境变量，未写入仓库/配置。
7. **运行环境差异（R-008 记录）**：本会话 PowerShell 执行策略阻止 `pnpm.ps1`，全部命令经 `pnpm.cmd` / `cmd /c` 执行（用户常规终端可能无此限制）；本会话 `node -v` 为 `v26.15.1`（`.nvmrc` 为 `22.23.4`，`engines >=22.23.4` 满足；`serve.mjs` 构建子进程经 `shell:true` 在 cmd 下解析 `pnpm.cmd` 验证可用）；`pnpm dev` 占用的 4321/3000 全程未受影响。
8. **任务卡状态单元格未能更新**：按交付指引尝试仅改 `04-plan/tasks.md` 中 T-001 状态单元格为 `done`（总览表行 + 任务卡「状态」行），但编辑被权限层拒绝（`Permission denied: edit`，`04-plan/**` 不在 implementer 可写范围）；`tasks.md` 保持 `todo`，需由 delivery-lead 同步为 `done`。`STATUS.md` 未改（由 delivery-lead 维护）。

## 已知限制、风险与后续建议

- **`harness.spec.ts` 的现状基线断言会在后续任务失效**：`.hero-topline` 断言在 T-003 删除该元素后需同步更新；「3 枚文字按钮」断言在 T-002 后需改写/移除（任务卡 T-002 已预期）。
- **stale 产物风险（R-010）**：`E2E_SKIP_BUILD=1` 与本地 `reuseExistingServer: true` 会复用既有 dist/服务；改动 `apps/**`、`packages/**` 或根 `.env` 后必须完整重建（不设 `E2E_SKIP_BUILD`）并先终止残留 serve.mjs 进程。当前 `tests/playwright.config.ts` 与 `serve.mjs` 注释已写明前提。另注意根 `pnpm build` 会以非 stub 数据源重建 `apps/web/dist`，之后若直接 `E2E_SKIP_BUILD=1` 将不含夹具详情页。
- **浏览器二进制缓存**：本机已缓存在 `%LOCALAPPDATA%\ms-playwright`（`chromium-1260`、`chromium_headless_shell-1260`、`ffmpeg-1013`、`winldd-1007`）；未安装 firefox/webkit（ADR-002 仅 chromium）。
- **Windows 单进程清理**：serve.mjs 严格单进程（stub 与 web 同进程，构建子进程在启动阶段同步等待退出）；实测 Playwright 结束后 4399/3199 无 LISTENING 残留。若出现端口占用，`serve.mjs` 会快速非零退出并提示 `netstat -ano | findstr :<port>`。
- **测试产物位置**：`tests/.output/`（`test-results/`、`html-report/`）由 `tests/.gitignore` 忽略；当前工作区已生成该目录（未跟踪、不入库）。
- **后续任务建议**：
  - T-002 起使用 `pnpm test --project=mobile`（勿用 `--`）；需要单文件用 `pnpm test tests/e2e/<name>.spec.ts`。
  - 夹具文案已避开断言敏感词（仅文章标题含「系统」二字用于 AC-005 作用域验证）；后续新增断言如需要额外夹具字段（如 `description` richText）可直接扩展 `tests/fixtures/cms/*.json`。
  - T-007（用户手工）CI e2e job 在 ubuntu runner 通常可直连 Playwright CDN；如遇网络问题可增设 `PLAYWRIGHT_DOWNLOAD_HOST` 或按 §8.2 用 `--with-deps`/`--only-shell`。
  - 本机默认 CDN 不可达属于网络环境问题（OI-4/R-001 触发），若用户/verifier 需复现安装，可复用已下载缓存或使用镜像环境变量。

## 待确认问题

- 无阻塞问题。仅需主代理/用户知悉：
  1. 本地 chromium 安装因默认 CDN 不可达使用 npmmirror 镜像完成（R-001 缓解）；是否需要在 CI（T-007）预设镜像由用户决定。
  2. `pnpm test -- --project=...` 在 pnpm 10.12.4 下参数不生效（R-008），后续以 `pnpm test --project=...` 为准；是否回改 `test-strategy.md` §8.1 示例由 delivery-lead/用户决定（本任务不改设计文档）。
  3. `harness.spec.ts` 额外包含「现状 3 文字按钮」与「首页含夹具文章标题」两项基线断言；如 verifier 认为超出 T-001 冒烟范围可移除/由 T-002 处理。
  4. `pnpm-lock.yaml` 存在 pnpm 重写产生的附带元数据差异（`libc:` 字段、`next` peer 快照），未引入任何非预期依赖版本升级。
  5. `04-plan/tasks.md` 的 T-001 状态单元格编辑被权限层拒绝，需 delivery-lead 将其置为 `done`（连同 `STATUS.md` 任务表）。

## DoD 自查

- [x] 目标任务范围与覆盖 AC 已实现：`tests/**` 基建齐备，`serve.mjs` 单进程（stub→构建→进程内 import entry）、`E2E_SKIP_BUILD=1` 逃生门、双 project 配置、夹具对齐 `@site/shared`（产品 2 个且 features≥2、文章 5 篇、socialChannels 2 条含 about 位）、fail trace/截图入 `tests/.output/`。
- [x] `pnpm test` 全绿（`10 passed`，desktop+mobile，退出码 0）；`pnpm typecheck`/`pnpm build` 退出码 0；单 project/单文件参数形式已实测并记录（R-008）。
- [x] OI-2 结论已记录（优先机制成立，运行时证据），未改生产代码。
- [x] TDD 合理例外已记录（基建任务，冒烟对现状基线直接绿；配置冲突红→绿已记录）。
- [x] 仅新增 `@playwright/test` 一个 devDependency；未触碰 `apps/**` 与受保护文件；未 commit/push/切分支；`tests/.output/` 已忽略；任务结束无 4399/3199 残留监听。
- [x] 实现报告已写入 `docs/features/FEAT-001/05-delivery/T-001-impl.md`。
- [ ] `04-plan/tasks.md` 中 T-001 状态置 `done`——编辑被权限层拒绝（`04-plan/**` 对 implementer 只读），待 delivery-lead 更新。
- [ ] verifier 验证通过（待 verifier 执行）。
