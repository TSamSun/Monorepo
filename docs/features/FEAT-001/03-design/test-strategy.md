# 测试策略 — FEAT-001

- 版本：v1.0（2026-12-28）
- 状态：待 G3 确认
- 关联：`architecture.md` §11（AC → 设计 → 测试对照表，T 编号以该表为准）、`api-contract.md`（断言契约）、`data-model.md`、`adr/ADR-002-playwright-e2e-test-framework.md`、`open-issues.md` OI-1/OI-4

## 1. 现状与选型结果

- 仓库现状：**无测试框架、无 `pnpm test` 脚本**（AGENTS.md §6；根 `package.json` 仅有 `test:regression:save` 这一无关脚本）。按 AGENTS 要求，测试框架与命令须在本阶段确定、阶段 5 落地后方可进入 G4 验收闭环。
- **选型结果：Playwright（`@playwright/test`）端到端测试**，仓库根唯一新增 devDependency。备选对比（Vitest+jsdom、纯 Node 静态断言、纯人工）与否决理由见 ADR-002。
- 验证分层总原则：
  - **E2E（主层）**：真实 Chromium 执行页面 JS，覆盖主题行为（localStorage、matchMedia、首帧、键盘、移动视口）与 DOM 删除断言。
  - **源码级静态断言（辅层）**：CSS 共享规则保留/死规则删除、`SiteFooter.astro` 零 diff（git 命令）。
  - **人工检查（补充层）**：视觉对比、真实多浏览器矩阵、限速闪变观察、对比度取色复核——AC 文本明确允许人工的项。
  - 不设单元测试层：`site.js` 为 `public/` 下原生 IIFE（非模块），单测需先重构导出，违反最小改动约束；其行为契约（api-contract §5）全部可由 E2E 黑盒覆盖。
- TDD 约定（AGENTS §6）：每个实现任务**先写失败测试再实现**；测试基建搭建任务（T-21 之外的首个任务）例外——先搭环境并让既有行为基线测试通过，再写本期新断言（红→绿）。

## 2. 首次搭建清单（阶段 5 任务范围）

| 项 | 内容 | 执行人/权限 |
|---|---|---|
| 依赖 | 仓库根 `pnpm add -Dw @playwright/test`（最新稳定版，lockfile 锁定精确版本；**不引入其它测试包**） | implementer（根 package.json 非受保护文件） |
| 浏览器 | 本地 Windows：`pnpm exec playwright install chromium`；CI（ubuntu）：`pnpm exec playwright install --with-deps chromium`（headless 可用 `--only-shell` 减体积）。二进制缓存于 `%USERPROFILE%\AppData\Local\ms-playwright`（来源：playwright.dev/docs/browsers，访问 2026-12-28） | implementer / CI |
| 根脚本 | `package.json` scripts 增加：`"test": "playwright test --config tests/playwright.config.ts"`、`"test:e2e": "playwright test --config tests/playwright.config.ts"`（`pnpm test` 即全量 E2E） | implementer |
| 配置 | **`tests/playwright.config.ts`**（放 tests/ 内而非仓库根：verifier 可写范围为 `tests/**`，配置随测试同域维护；root script 用 `--config` 指向它） | implementer 创建，verifier 可维护 |
| 测试文件 | 全部位于仓库根 `tests/`（与 verifier 可写范围一致，AGENTS §6） | implementer / verifier |
| CI | `.github/workflows/ci.yml` 新增 `e2e` job（§8.2）；既有 verify job 不动 | **超出 implementer/verifier 权限 → OI-1，G3 定执行人（建议用户手工）** |
| AGENTS.md | §6 技术栈/测试命令描述更新（补 `pnpm test`） | 同上 OI-1（G3 通过后由用户更新） |

目录规划：

```text
tests/
├─ playwright.config.ts        # 唯一配置；webServer/projects/baseURL
├─ e2e/
│  ├─ theme.spec.ts            # T-01~05、T-07、T-17、T-18、T-20、T-N1~N4
│  ├─ home-removal.spec.ts     # T-08、T-09a、T-10~13（含 CSS 源码级静态断言）
│  ├─ cross-page.spec.ts       # T-06、T-14b、T-15、T-16、T-22
│  └─ source-contract.spec.ts  # T-14a（git diff 包装，可选）+ 死规则/共享规则静态断言
├─ helpers/
│  ├─ serve.mjs                # webServer 入口：stub CMS + 构建 + 启动 web（单进程，§3.4）
│  ├─ cms-stub.mjs             # 夹具 CMS HTTP 服务（§3.1）
│  └─ contrast.ts              # WCAG 相对亮度/对比度计算（T-18）
└─ fixtures/
   └─ cms/                     # products.json / posts.json / site-settings.json（§3.5）
```

## 3. 测试环境架构（stub CMS + 构建产物）

### 3.1 stub CMS（替身）

- 原生 `node:http` 服务，监听 `127.0.0.1:3199`，按 `tests/fixtures/cms/*.json` 应答 web 的三类请求（`lib/cms.ts` 现状调用面）：
  - `GET /api/products?*` → `{ docs: ProductDetail[], totalDocs }`
  - `GET /api/posts?*` → `{ docs: PostSummary[], totalDocs }`
  - `GET /api/globals/site-settings?*` → `{ socialChannels: [...] }`
- 忽略查询参数差异（locale/where/sort/limit 由夹具全量满足）；响应 <10ms，远小于 `FETCH_TIMEOUT_MS`（4000/2000ms）。
- web 侧通过 **`CMS_INTERNAL_URL=http://127.0.0.1:3199`** 指向 stub：`getCmsBaseUrl()` 运行时优先读 `CMS_INTERNAL_URL`（lib/cms.ts L53–62），可覆盖根 .env 的 `PUBLIC_CMS_URL`（假设与核实见 OI-2）。**不修改任何生产代码/配置来适配测试。**

### 3.2 web 构建与运行（为什么用构建产物而非 dev）

- 产品详情页为 SSG：`getStaticPaths()` 在**构建时**执行一次（来源：docs.astro.build/en/reference/routing-reference/，访问 2026-12-28）。要让 `/products/<slug>` 在测试中可访问且带夹具数据，必须在 **stub 可达时执行 `astro build`**。dev 模式下 getStaticPaths 的求值时机未获官方文档明确证实，本方案不依赖未核实行为。
- 流程：`pnpm --filter @site/web build`（env 带 `CMS_INTERNAL_URL`）→ 产物含夹具产品详情页 → `node apps/web/dist/server/entry.mjs`（env：`HOST=127.0.0.1`、`PORT=4399`、`CMS_INTERNAL_URL` 同上）承载 SSR 首页/博客实时请求。HOST/PORT 环境变量用法有仓库证据（deploy/docker-compose.yml L70–71）。
- 可行性证据：现有 CI 在无 CMS/DB 服务时 `pnpm build` 成功（lib/cms.ts 快照/空列表回退）；本环境只是把回退数据源换成 stub，构建必然可行且数据可控。
- 端口隔离：web 4399、stub 3199，避开 `pnpm dev` 的 4321/3000，人工走查与自动化可并行。
- 就绪探针：`http://127.0.0.1:4399/healthz`（现状端点，200 + JSON，不依赖 CMS）。
- 耗时与复用：每次全量运行含一次 web 构建（数十秒量级）。提供 `E2E_SKIP_BUILD=1` 逃生门（仅复用已有 dist，**改动源码后禁用**）；`reuseExistingServer: !process.env.CI` 时复用的前提是既有服务同样由 serve.mjs 启动（带 stub），否则断言环境不成立——配置注释必须写明。

### 3.3 Playwright 配置要点（tests/playwright.config.ts）

- `testDir: './e2e'`（相对配置目录）；`webServer: { command: 'node tests/helpers/serve.mjs', cwd: <仓库根>, url: 'http://127.0.0.1:4399/healthz', timeout: 240_000, reuseExistingServer: !process.env.CI }`（webServer 支持 command/cwd/env/url/timeout/reuseExistingServer；顶层 webServer 先于 globalSetup 启动——来源：playwright.dev/docs/test-webserver、/docs/test-global-setup-teardown，访问 2026-12-28）。
- `use: { baseURL: 'http://127.0.0.1:4399', colorScheme: 'light' }`（默认浅色，避免宿主机系统偏好干扰；深色场景用 `test.use({ colorScheme: 'dark' })` 或 `page.emulateMedia({ colorScheme })`——来源：playwright.dev/docs/emulation、/docs/api/class-page，访问 2026-12-28）。
- projects：`desktop`（chromium，viewport 1440×900）与 `mobile`（chromium，viewport 390×844，isMobile/hasTouch）；两 project 跑同一批 spec，spec 内按 AC 需要声明适用视口（AC 约定桌面 1440 / 移动 390，断点 ≤960 呈汉堡形态）。
- 存储种子：`context.addInitScript` 在页面脚本执行前写/删 `aicoglab-theme`（首访、存量 system、非法值场景）；每个 test 独立 context，天然隔离。
- reporter：CI 用 `line`/`html`（失败留存 trace/截图到 `tests/.output/`，加入 .gitignore 由 implementer 处理）。

### 3.4 serve 助手单进程要求（Windows，RK-8）

- Playwright 在 Windows 上不支持 SIGTERM/SIGINT 优雅关闭（来源：playwright.dev/docs/test-webserver 表格 gracefulShutdown 行，访问 2026-12-28），强杀进程树可能遗留孤儿子进程。
- 因此 `serve.mjs` 必须**单进程承载**：进程内启动 stub CMS（node:http）→ 以子进程方式执行构建并**等待完成**（execFile/spawn + exit 码检查）→ 设置 `process.env` 后 **`await import()` 进程内加载 `dist/server/entry.mjs`**（standalone 入口 import 即监听）。全程只有 serve.mjs 一个常驻进程，Playwright 杀它即全清。
- 构建失败必须非零退出并输出日志（webServer 启动失败即测试失败，不得静默降级）。

### 3.5 夹具数据要求（tests/fixtures/cms/）

- 类型对齐 `@site/shared`（packages/shared/src/index.ts）：`ProductDetail`（含 `id/name/slug/summary/tags[]/features[{text}]/publishedAt/_status:'published'`，至少 1 个产品 features ≥2 条，确保详情页「核心功能」`.section-head > p` 区块渲染）、`PostSummary`（≥4 条，首页 recentPosts 取 4）、`SiteSettings.socialChannels`（≥1 条 about 位渠道，覆盖 about-social 分支）。
- 夹具文案不得含「系统」二字以外的敏感断言词；文章标题可含「系统」（用于验证 AC-005 作用域收口：正文不计违规，api-contract §2.1）。
- 空态分支（产品/文章为 0）不建第二套服务：由人工走查覆盖（§7.6），原型 G2 已演示空态排版。

## 4. 断言口径（与 api-contract 对齐）

- 「不在 DOM 中」= `locator.count() === 0`（渲染产物查询不到），**禁止**以 `display:none`/`hidden` 通过；文本缺席断言限定区域根（hero 区/主题控件区），避免误伤正文（AC-005 作用域 = 主题控件，G2 design-notes §7 口径）。
- 主题生效 = `html[data-theme]` 值 + 配色变化（可断言 `getComputedStyle(document.body).backgroundColor` 在亮/暗间不同）+ `aria-pressed`/`.is-active` 同步（4 枚按钮全体）。
- 选中态断言以**解析结果**为准（含未显式选择场景，ADR-001）。
- 视觉「无异常」类：自动化做可量化代理（无横向滚动、关键元素 boundingBox 非零、保留元素存在），最终视觉判定以人工双视口截图对比为准（基线 = 改动前现状，可用 `02-prototype/screenshots/03-before-1440-light-full.png` 与改动前 dev 实拍）。

## 5. 测试清单（T-01~T-22，与 architecture §11 一一对应）

| 编号 | AC（优先级） | 层级 | 文件 | 断言要点 |
|---|---|---|---|---|
| T-01 | AC-001（P0） | E2E desktop | theme.spec.ts | 桌面 `.theme-switch` 恰 2 按钮；各含 1 个 SVG；`textContent.trim()===''`；无「亮/暗/系统」文字节点；`data-theme-set` = light/dark |
| T-02 | AC-002（P0） | E2E desktop | theme.spec.ts | 点太阳 → `data-theme=light`、body 背景为亮色值、太阳 `aria-pressed=true`+`.is-active`、月亮 false；移动组 4 按钮同步 |
| T-03 | AC-003（P0） | E2E desktop | theme.spec.ts | 点月亮 → dark 分支同上；再点太阳回 light（往返幂等） |
| T-04 | AC-004（P0） | E2E desktop+mobile | theme.spec.ts | 显式选暗 → `page.reload()` 后 data-theme/选中态不变、localStorage=dark；导航至 /products 再回首页仍保留 |
| T-05 | AC-005（P0） | E2E 双视口 | theme.spec.ts | 全页 `[data-theme-set]` 共 4 枚且取值 ⊆{light,dark}；无 `[data-theme-set=system]`；两个切换组 textContent 无「系统/跟随系统」；移动面板展开后复查 |
| T-06 | AC-006（P0） | E2E mobile | cross-page.spec.ts | 390 视口点 `.nav-toggle` 开面板；`.mobile-theme-switch` 内恰 2 图标按钮、无文字按钮；`.mobile-theme-label`=「主题」；点选行为与 T-02/03 一致；Esc 关闭面板不受影响 |
| T-07 | AC-007（P1） | E2E desktop | theme.spec.ts | ① `colorScheme:'dark'`+清存储（首访）→ 首帧 dark、月亮选中；存量种子 `system` → 同样 dark+月亮选中；② 点太阳固定 light 后 `emulateMedia({colorScheme:'dark'})` → 保持 light 不自动切换；③ 未显式选择时 emulateMedia 切换 → 跟随（设计行为，ADR-001） |
| T-08 | AC-008（P0） | E2E 双视口 | home-removal.spec.ts | `.hero-topline*` 计数 0；三段装饰文本在 hero 区缺席；`.hero-inner` 首子元素为 `.hero-grid`（非隐藏残留） |
| T-09a | AC-009（P0） | E2E 双视口 | home-removal.spec.ts | `document.scrollWidth <= innerWidth`（无横向滚动）；eyebrow/h1/lead/按钮组/readout boundingBox 非零且可见；hero-grid 顶部 padding 计算值存在（52/38/30px 档） |
| T-09b | AC-009（P0） | 人工 | §7.1 | 双视口截图与改动前基线对比：无重叠/截断/异常空洞 |
| T-10 | AC-010（P0） | E2E+静态 | home-removal.spec.ts | `#products .section-head > p` 计数 0；kicker/h2 文本保留；`.section-head` computed border-bottom-width=1px、margin-bottom>0；静态断言：CSS 中 `.section-head > p` 规则仍存在 |
| T-11 | AC-011（P0） | E2E | home-removal.spec.ts | `.about-by` 计数 0、「— AICOGLAB / 站点自述」缺席；`.about-statement` kicker+blockquote 可见 |
| T-12 | AC-012（P0） | E2E | home-removal.spec.ts | `dl.about-facts` 计数 0；FOCUS/STACK/CONTENT/COMMENTS dt 文本在 about 区缺席；`.about-copy` 两段正文保留 |
| T-13 | AC-013（P0） | E2E | home-removal.spec.ts | `.newsletter-meta` 计数 0；NO SPAM/1 \/ MONTH/UNSUBSCRIBE ANYTIME 缺席；eyebrow/h3「实验室来信」/说明段/禁用按钮「订阅即将开放」（disabled）保留 |
| T-14a | AC-014（P0） | git 命令 | verifier/release 执行 | `git diff --exit-code <基线> -- apps/web/src/components/SiteFooter.astro`（退出码 0 = 零 diff；基线=本期首个改动提交的父提交）；可选包装进 source-contract.spec.ts（node:child_process） |
| T-14b | AC-014（P0） | E2E 多页 | cross-page.spec.ts | /、/products、/blog、/404、/products/<夹具slug> 各页 `.footer-note` 文本 =「Astro + Payload + PostgreSQL。本地优先，静态优先，不追踪读者。」（含 br 结构） |
| T-15 | AC-015（P0） | E2E+静态 | cross-page.spec.ts | 上述各页 HTTP 200；各页 main 关键结构存在；**详情页 `.section-head > p` 计数 ≥1**（夹具 features 区块）；`.page-topline` 在 /products 存在；静态断言：`.hero-topline/.about-by/.about-facts/.newsletter-meta/.home-newsletter` 规则已从两 CSS 移除、`.section-head > p` 与 `.theme-switch` 保留 |
| T-16 | AC-016（P0） | E2E 双视口 | cross-page.spec.ts | /products 与 /blog：header 均 2 图标按钮；点选切换生效；跨页导航偏好保留（同 localStorage 键）；移动面板同构 |
| T-17 | AC-020（P0） | E2E | theme.spec.ts | 4 枚按钮 aria-label/title=「亮色主题」「暗色主题」；SVG aria-hidden=true；Tab 序列可达两按钮（focus 断言）；Enter 与 Space 各触发一次切换；aria-pressed 随动 |
| T-18 | AC-021（P1） | E2E+计算 | theme.spec.ts + contrast.ts | 亮/暗 × 选中/未选中 4 组合：取 computed color（图标 currentColor）与 backgroundColor，WCAG 对比度 ≥3:1；选中/未选中底色不同（可区分） |
| T-19 | AC-022（P1） | 人工矩阵 | §7.2 | Chrome/Edge 1440 + Android Chrome/iOS Safari 390，≥3 组通过、第 4 组记录差异；控制台无新增未捕获错误 |
| T-20 | AC-023（P1） | E2E+静态+人工 | theme.spec.ts | 种子 dark + `colorScheme:'light'`（证明存储优先）→ `goto(waitUntil:'commit')` 后尽早 evaluate `data-theme==='dark'`；静态断言：服务 HTML 的 head 内联脚本位于 body/样式之前且含存储读取；人工限速复核 §7.3 |
| T-21 | AC-024（P0） | 命令 | 本地+CI | `pnpm typecheck` 与 `pnpm build` 退出码 0、无新增错误（既有 CI verify job 继续承担） |
| T-22 | AC-025（P2） | E2E+人工 | cross-page.spec.ts | 监听 `page.on('request')` 收集首页/详情页加载全量请求：全部同源（127.0.0.1:4399），无第三方域；人工 Network 前后比对 §7.5 |

> 编号勘误：`architecture.md` §4.4「非法存储值负面用例，见 test-strategy T-12」中的「T-12」为笔误（T-12 按 §11 对照表对应 AC-012）；该负面用例以本文件 **T-N1** 为准。AC↔T 映射一律以 architecture §11 与本表为准，不改动上游文件。

## 6. 负面 / 边界用例（T-N 系列）

| 编号 | 场景 | 构造方式 | 预期 |
|---|---|---|---|
| T-N1 | 存储值为非法字符串（如 `banana`） | addInitScript 种子 | head 与 getMode 回退内部 system → 按 colorScheme 解析；对应图标选中；无控制台错误（architecture §4.4） |
| T-N2 | localStorage 不可用（隐私模式模拟） | addInitScript 以 throwing getter 覆写 `window.localStorage` | 页面不抛错；head catch 加固后按 mql 解析，与 site.js 回退解析一致（首帧无跳变）；点选会话内生效、刷新后回到系统解析（无持久化） |
| T-N3 | 未显式选择时系统偏好变化 | 清存储 + `emulateMedia` dark→light | 主题与选中图标跟随变化（mql 监听门槛 mode==='system'）；显式点选后再切换 → 固定（与 T-07②③互为正反） |
| T-N4 | 快速连续点击 / 重复点击同一按钮 | 双击、连点 5 次 | 终态与单击一致（幂等）；localStorage 终值正确；无错误 |
| T-N5 | 键盘-only 全流程 | 仅用 keyboard API | Tab 进入主题组、Enter/Space 切换、焦点可见（:focus-visible）；与 T-17 合并执行亦可 |
| T-N6 | 未知路由 404 兜底 | goto 不存在路径 | 404 页渲染、header 主题控件可用、footer-note 原样（并入 T-15） |

## 7. 人工验证步骤（AC 允许人工的项，逐条可执行）

前置：`pnpm dev` 启动完整环境（嵌入式 PostgreSQL + CMS + web，http://localhost:4321），或使用 §3 自动化环境 URL。改动前基线截图：现状 dev 实拍 + `02-prototype/screenshots/`（03-before 系列）。

1. **§7.1 AC-009 / AC-008 目视（T-09b）**：1440 与 390 双视口打开首页 → 对照基线检查 hero 顶部无横线/留白条、eyebrow~readout 完整、无重叠/截断/横向滚动；关于区/订阅区删除后无空洞级失衡（Q-005 自然塌缩口径）。截图存档至 `05-delivery/`。
2. **§7.2 AC-022 浏览器矩阵（T-19）**：4 组合 = 桌面 Chrome 1440、桌面 Edge 1440、Android Chrome 390、iOS Safari 390。每组执行：两态切换 → 刷新保留 → 移动面板（窄视口）→ 首页 4 区删除目视 → 控制台 0 新增错误。≥3 组通过即达标，第 4 组差异如实记录（AC-022 原文口径）。
3. **§7.3 AC-023 限速闪变（T-20 人工部分）**：DevTools Network 限速 Slow 3G → 保存暗色偏好 → 刷新 5 次：首帧即暗色，无「先亮后暗」；再清存储模拟首访（系统深色）重复观察。
4. **§7.4 AC-021 对比度复核（T-18 人工部分）**：DevTools 取色器量亮/暗 × 选中/未选中图标色与底色，对比度 ≥3:1（WCAG 2.1 非文本）；选中/未选中肉眼可区分。
5. **§7.5 AC-025 Network 比对**：改动前后各录制首页加载请求清单：无新增第三方域、无新增请求类型（图标内联，不产生资源请求）。
6. **§7.6 空态分支走查（补充，非 AC 硬判据）**：CMS 无已发布产品/文章时首页 `.home-empty` 分支排版完整、section-head 底线正常（原型 G2 已演示，真实环境抽查一次）。
7. **§7.7 AC-014/015 抽查**：首页 + /products + /blog + /404 + 任一产品详情页：footer-note 原样、详情页 `.section-head > p` 仍在、各页布局与基线一致；AC-020 可选用屏幕阅读器（NVDA/VoiceOver）抽读「亮色主题/暗色主题，切换按钮，已按下/未按下」。

## 8. 运行命令与 CI

### 8.1 本地（Windows / Node 22.23.4 / pnpm 10.12.4）

```bash
pnpm add -Dw @playwright/test          # 首次搭建（implementer）
pnpm exec playwright install chromium  # 首次安装浏览器
pnpm test                              # 全量 E2E（自动构建 web + stub + 双 project）
pnpm test tests/e2e/theme.spec.ts      # 单文件（参数透传）
pnpm test -- --project=desktop         # 单视口
pnpm typecheck && pnpm build           # AC-024 构建回归（既有命令）
git diff --exit-code <基线> -- apps/web/src/components/SiteFooter.astro   # AC-014（T-14a）
```

### 8.2 CI 变更（新增 e2e job；既有 verify job 不动；执行人见 OI-1）

```yaml
  e2e:
    name: E2E (Playwright)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10.12.4 }
      - uses: actions/setup-node@v4
        with: { node-version: 22.23.4, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec playwright install --with-deps chromium
      - run: pnpm test
```

- e2e job **不需要** PostgreSQL/PAYLOAD_SECRET（stub CMS 替代，RK-5 缓解）；web 构建在 serve.mjs 内完成。
- 该 YAML 为设计规格示意，落地时以仓库既有风格为准；`.github` 修改权限受限 → **OI-1（G3 决策：建议用户手工添加，或用户明确豁免并记录 STATUS.md 后授权执行）**。

### 8.3 DoD（每任务与整体验收）

- [ ] `pnpm test` 全绿（desktop + mobile 两 project；T-01~T-22 中自动化项 + T-N 系列全部通过）
- [ ] `pnpm typecheck`、`pnpm build` 退出码 0（T-21 / AC-024）
- [ ] `git diff --exit-code <基线> -- apps/web/src/components/SiteFooter.astro` 退出码 0（T-14a / AC-014）
- [ ] 人工项（§7.1~7.7）执行并记录结果/截图到 `05-delivery/<T>-qa.md`；AC-022 ≥3 组通过
- [ ] 每条 P0 AC 至少一种自动化验证通过（architecture §11 覆盖表无遗漏）
- [ ] 推送后 CI `verify` 与 `e2e` 均绿（G5 记录到 STATUS.md）
- [ ] 测试文件全部位于 `tests/`；未修改受保护文件（.opencode/.github/AGENTS.md/opencode.jsonc，OI-1 除外流程）

## 9. 测试数据与替身汇总

| 替身/数据 | 用途 | 边界 |
|---|---|---|
| stub CMS（fixtures） | 产品/文章/站点设置数据源 | 仅测试进程内；不写生产目录、不提交快照 |
| `colorScheme` context 选项 / `emulateMedia` | 系统深浅色模拟（AC-007/023） | Playwright 官方能力（来源见 ADR-002） |
| `addInitScript` 存储种子/覆写 | 首访、存量 system、非法值、localStorage 禁用 | 每 test 独立 context，互不污染 |
| 改动前截图基线 | 视觉对比（AC-009/015） | dev 实拍 + G2 原型 before 截图 |

## 10. 局限与风险（如实声明）

- **闪变断言是近似**：`waitUntil:'commit'` 后尽早 evaluate 只能证明「首帧着色脚本先于内容生效」，不能逐像素证明无闪变；最终以 §7.3 人工限速观察为准（AC-023 本身允许人工）。
- 构建耗时：每次全量运行含一次 web 构建；`E2E_SKIP_BUILD=1` 仅限未改源码的重复运行。
- 浏览器二进制下载依赖网络（OI-4）；受阻时按 AC 允许的人工步骤兜底并如实记录，不伪称自动化通过。
- Playwright chromium ≠ 真实 Chrome/Edge/Safari 全矩阵：AC-022 的达标判定以人工矩阵为准，自动化双视口只是补充。
- 空态分支无自动化（§3.5），由 §7.6 人工抽查覆盖；被删元素为静态标记，两种数据分支下删除行为一致，风险低。
