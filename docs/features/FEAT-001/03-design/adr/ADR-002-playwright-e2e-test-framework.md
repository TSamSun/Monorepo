# ADR-002 — 测试框架选型：Playwright E2E（stub CMS + 构建产物环境）

- 日期：2026-12-28
- 状态：**Proposed（待 G3 用户确认）**
- 决策者：architect（阶段 3）；确认人：用户（G3）
- 关联：`../test-strategy.md`（落地细则）、`../architecture.md` §8/§11/§12（RK-5/RK-7/RK-8）、`../open-issues.md` OI-1/OI-2/OI-4；AGENTS.md §6（测试框架须在阶段 3 确定、测试文件放仓库根 `tests/`）

## 1. 背景

- 仓库现状无测试框架、无 `pnpm test`（AGENTS.md §6 要求本阶段确定框架与命令，落地后方可进入 G4 闭环）。
- 本期 AC 的验证需求本质上是**真实浏览器行为**：localStorage 持久化与存量值、`prefers-color-scheme` 模拟与 mql 监听、首帧着色时序（AC-023）、键盘可访问性（AC-020）、移动视口汉堡面板（AC-006）、跨页一致性（AC-016）、请求清单（AC-025）、DOM 删除断言（AC-008~013）。
- 被测物形态：Astro 7.5.2 站点（首页/博客 SSR `prerender=false`，产品详情 SSG）+ `public/assets/site.js` 原生 IIFE（非模块、无导出）+ 原生 CSS。首页数据依赖 Payload CMS，但 `lib/cms.ts` 有快照/空列表回退（现有 CI 在无 CMS/DB 时构建成功即为证据）。
- 约束：测试文件统一放仓库根 `tests/`（verifier 可写范围）；最小改动（不为测试重构生产代码）；Windows 本地 + ubuntu CI 双环境；Node 22.23.4 / pnpm 10.12.4。

## 2. 备选对比

| 方案 | 覆盖能力 | 代价 | 结论 |
|---|---|---|---|
| **A：Playwright（@playwright/test）E2E** | 真实 Chromium：JS 执行、localStorage、colorScheme 模拟/emulateMedia、键盘、视口、请求监听、首帧时序近似——覆盖全部可自动化 AC | 新增 1 个根 devDependency + 浏览器二进制下载（chromium 数百 MB，OI-4）；每次运行含一次 web 构建（数十秒） | **选定** |
| B：Vitest + jsdom/happy-dom 单元测试 | 可测纯逻辑 | site.js 为 public/ 下 IIFE，单测需先重构导出（违反最小改动）；jsdom 无真实布局/绘制/matchMedia 行为，首帧闪变、CSS 变量配色、移动断点全部测不了；Astro 组件渲染需实验性 Container API，引入额外复杂度 | 否决：覆盖不了本期主要 AC，且迫使生产代码重构 |
| C：纯 Node 脚本 + 构建产物 HTML 字符串断言 | 仅静态 DOM 删除断言（AC-008~013 部分） | 无 JS 执行 → 主题行为类 AC（002~007/016/020/023）全部无法自动化；SSR 首页还需起服务才能取 HTML | 否决：覆盖率不足，仅可作辅助（本方案以源码级静态断言形式保留其合理部分） |
| D：纯人工验证 | AGENTS 允许的人工兜底 | 无回归防护，跨页/双视口/存量值组合走查成本高且不可重复；用户已明确要求确定测试框架 | 否决为主方案；保留为 AC-021/022/023 视觉/真机项的补充层 |

## 3. 决定与环境设计

### 3.1 决定

- 采用 **Playwright**，仓库根唯一新增 devDependency `@playwright/test`（最新稳定版，lockfile 锁版本）；根脚本 `pnpm test` → `playwright test --config tests/playwright.config.ts`。
- 配置与全部测试基建放 `tests/`（含 `tests/playwright.config.ts`，守住 verifier 可写边界）；浏览器仅装 chromium（CI 可 `--with-deps`/`--only-shell`）。
- 验证分层：E2E 主层 + 源码级静态断言辅层（CSS 规则保留/删除、SiteFooter git diff）+ 人工补充层（视觉/真机矩阵/限速闪变）。不设单元测试层（理由见 §2-B）。

### 3.2 环境设计（RK-5 缓解：不依赖真实 CMS/DB）

- **stub CMS**：`tests/helpers/cms-stub.mjs` 原生 node:http 监听 127.0.0.1:3199，按 `tests/fixtures/cms/*.json`（对齐 @site/shared 类型）应答 `/api/products`、`/api/posts`、`/api/globals/site-settings`。
- **构建产物而非 dev**：产品详情 SSG 的 `getStaticPaths()` 在构建时执行（Astro 官方 routing-reference，见 §6），故在 stub 可达时执行 `pnpm --filter @site/web build`（env `CMS_INTERNAL_URL=http://127.0.0.1:3199`，`getCmsBaseUrl()` 运行时优先读该变量，lib/cms.ts L53–62），再 `node apps/web/dist/server/entry.mjs`（HOST=127.0.0.1、PORT=4399）承载 SSR 首页/博客。dev 模式 getStaticPaths 求值时机未获官方文档证实，不依赖。
- **就绪探针** `/healthz`（现状端点）；端口 4399/3199 避开 `pnpm dev`（4321/3000）。
- **单进程 serve 助手（RK-8）**：`tests/helpers/serve.mjs` 进程内起 stub → 子进程构建并等待退出码 → 设 env 后进程内 `import()` entry.mjs。Playwright 在 Windows 无优雅信号（官方 webServer 文档 gracefulShutdown 行），单进程保证被杀即全清、无孤儿。
- **CI**：新增独立 `e2e` job（checkout/setup/install → `playwright install --with-deps chromium` → `pnpm test`），无需 PostgreSQL/PAYLOAD_SECRET；既有 verify job（typecheck/build/compose）不动。`.github` 与 AGENTS.md 更新权限受限 → OI-1（G3 定执行人，建议用户手工）。
- 细则（配置要点、夹具字段、E2E_SKIP_BUILD 逃生门、reuseExistingServer 前提）见 `../test-strategy.md` §3。

## 4. 后果

- **正面**：全部 P0 AC 获得可重复自动化验证（architecture §11 映射 22/22）；真实浏览器行为（存储/mql/键盘/视口）可信覆盖；stub 环境使 CI 无需数据库、本地无需起 CMS；为仓库建立首个可复用测试基建（后续功能直接沿用）。
- **负面/代价**：新增 dev 依赖与浏览器二进制（体积/网络，OI-4；仅 dev 侧，生产 bundle 零影响，AC-025 不受损）；每次全量运行含一次 web 构建（数十秒，提供 E2E_SKIP_BUILD 复用）；Windows 进程清理需遵守单进程约束；CI 文件与 AGENTS.md 更新需走 OI-1 权限流程；Playwright chromium 不能替代 AC-022 真机矩阵（人工层保留）。
- **锁定效应**：测试基建一旦落地，后续功能默认沿用 Playwright；更换框架成本高——但这正是 AGENTS 期望的仓库级测试约定，属可接受锁定。
- **回退**：若 G3 否决，退回「人工验证 + 源码静态断言」兜底（AGENTS 允许），但 P0 AC 回归防护显著减弱，需用户明确接受。

## 5. 状态与后续

- Proposed → G3 用户确认后 Accepted。阶段 5 首个任务落地 §3 环境（搭建 + 基线测试），随后各任务 TDD（先红后绿）；G4 排任务前须先解决 OI-1 执行人。
- AGENTS.md §6「测试」段落与 CI 命令描述的更新：G3 通过后由**用户**（或用户明确豁免授权者）执行，本阶段不修改（技能规则：不在设计阶段动受保护文件）。

## 6. 来源（访问日期均为 2026-12-28）

- Playwright 官方文档（Context7 `/websites/playwright_dev` 检索 + 官方站核对）：
  - https://playwright.dev/docs/emulation （colorScheme context 选项、page.emulateMedia）
  - https://playwright.dev/docs/api/class-page （emulateMedia 参数与语义）
  - https://playwright.dev/docs/test-webserver （webServer command/cwd/env/url/timeout/reuseExistingServer；Windows 不支持 SIGTERM/SIGINT；顶层 webServer 先于 globalSetup）
  - https://playwright.dev/docs/test-global-setup-teardown （globalSetup/globalTeardown）
  - https://playwright.dev/docs/browsers （install/--with-deps/--only-shell、Windows 缓存路径、chrome/msedge channel）
- Astro 官方文档（Context7 `/withastro/docs` 检索 + 官方站核对）：
  - https://docs.astro.build/en/reference/routing-reference/ （output static 下 per-page prerender=false；getStaticPaths 构建时执行一次）
- 仓库证据（只读复核）：`apps/web/astro.config.mjs`（static+node standalone、port 4321）；`apps/web/src/lib/cms.ts` L53–62/L95–102/L148–173（CMS_INTERNAL_URL 优先、快照/空态回退）；`apps/web/src/pages/healthz.ts`；`apps/web/src/pages/products/[slug].astro` L12–18（SSG getStaticPaths）；`.github/workflows/ci.yml`（无 CMS/DB 构建成功基线）；`deploy/docker-compose.yml` L70–71（HOST/PORT 用法）；`packages/shared/src/index.ts`（夹具类型）。
