# 实现计划 — FEAT-001 首页元素标注改动与主题切换图标化（Astro Web 功能迭代）

- 版本：v0.1（2026-12-28）
- 状态：待 G4 确认
- 依据：`01-requirements/acceptance-criteria.md`（AC-001~016、020~025）、`02-prototype/*`（G2 approved）、`03-design/*`（architecture §3 改动清单 C-1~C-7、§4 主题收口、§5 图标契约、§6 死样式清单、§11 AC→测试对照；api-contract；data-model；test-strategy §2/§5/§8；ADR-001/002；open-issues）、`04-plan/risks.md`
- 编号区分：**本计划任务编号为 `T-0xx`（三位，T-001 起）**；`test-strategy.md` §5/§6 的测试用例编号为两位（测试 T-01~T-22、T-N1~T-N6）。本文引用测试时一律写作「测试 T-xx」。
- 执行约定：
  - 单人模式直接在 `main` 按任务提交（不创建任务分支/PR）；每个任务至少一个 Conventional Commit：`feat|fix|test|chore(FEAT-001): <summary> [T-0xx]`。
  - **任务状态列（`状态`）由 delivery-lead 维护**（实现/验证/交付状态变化时同步本表与 `STATUS.md`），初始均为 `todo`；每个任务实现后须经 `verifier` 独立验证（`PASS`/`PASS_WITH_NOTES`）方可进入下一任务/`/ship`。
  - T-14a（测试 T-14a，AC-014 的 `git diff --exit-code <基线> -- apps/web/src/components/SiteFooter.astro`）的「基线」= 本期首个改动提交的父提交 SHA，由 delivery-lead 在 T-002（或首个改动任务）开工时记录并同步 STATUS.md。若本工作区 git 不可用，见 `risks.md` R-013/P-001 的替代口径。
  - 所有实现任务不得修改受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`）与已批准的需求/设计/原型文档；T-007 除外（执行人=用户，OI-1 决策）。
- 已确认口径（不重开）：Q-001~Q-006 与 A-09 撤回按 G1/G2 批准口径；OI-3：`data-theme-mode` 未显式选择时沿用 `system`（测试断言行为而非字面量）；OI-1：CI 与 AGENTS.md 更新由**用户手工执行**（T-007）；测试框架 Playwright、测试文件全部位于仓库根 `tests/`；AC-014 `SiteFooter.astro` 零改动；AC-024 `pnpm typecheck`/`pnpm build`。

## 任务总览与顺序

| 顺序 | 任务 | 标题 | 优先级 | 规模 | 依赖 | 覆盖 AC | 执行代理 | 状态 |
|---|---|---|---|---|---|---|---|---|
| 1 | T-001 | 搭建 Playwright E2E 测试基建（stub CMS + 构建产物环境）并跑通冒烟 | P0 | M | 无 | 支撑全部自动化 AC（测试 T-01~T-22 harness；AC-024 链路前提） | implementer | done |
| 2 | T-002 | 主题切换改为太阳/月亮两态图标并收口 system（桌面+移动面板） | P0 | M | T-001 | AC-001~007、016(组件侧)、020、021、023 | implementer | done |
| 3 | T-003 | 删除首页 5 处标注元素（hero-topline 整体 + 4 处） | P0 | S | T-001 | AC-008~013（自动化侧） | implementer | done |
| 4 | T-004 | 清理死样式（architecture §6.1 清单）并以静态断言保护共享规则 | P0 | S | T-002、T-003 | AC-008/012/013(规则清理贡献)、AC-010/015(静态保留断言) | implementer | done |
| 5 | T-005 | 补全跨页回归自动化（footer/其它页面/跨页主题/请求清单） | P0 | M | T-002、T-003、T-004 | AC-014、015、016(跨页验证)、025（自动化侧） | implementer（verifier 可维护 tests/） | done |
| 6 | T-006 | 全量回归与人工验证收尾（§7.1~7.7 + 测试 T-21 正式记录） | P0 | S | T-005 | AC-009/021/022/023/025(人工侧)、AC-024、AC-014/015 抽查 | verifier + 用户（真机矩阵） | todo |
| 7* | T-007 | 更新 CI workflow（新增 e2e job）与 AGENTS.md §6 | P0 | S | T-001 | AC-024（CI e2e 门禁，贡献） | **用户（手工）** | todo |

\* T-007 逻辑上只依赖 T-001（`pnpm test` 命令稳定即可按 §8.2 规格落 CI），但**必须在首次 `/ship` 推送前完成**，否则 e2e 不进 CI 门禁（risks.md R-012）。

顺序与并行性说明（先风险、后铺量）：

```text
M1 环境风险前置：T-001（Playwright 下载/stub 环境/OI-2 假设验证）
M2 功能垂直切片：T-002 ∥ T-003（文件互不相交，可并行；单人模式按序执行亦可）
                T-004（须待 T-002 图标样式落定 + T-003 元素出 DOM）
M3 验证收尾：    T-005 → T-006；T-007（用户）随 T-001 完成后任意时点启动，首次 /ship 前收口
```

- 无循环依赖；每个任务独立可验证、可回滚（回滚 = revert 提交，data-model §4）。
- T-002 与 T-003 若并行执行，两者均只依赖 T-001 且改动文件集合不相交（`SiteHeader/site.js/BaseLayout/extra-css 主题区` vs `index.astro` + 不同 spec 文件），互不阻塞。

## 验收标准 → 任务矩阵

验证方式列：**自动**=Playwright/静态断言（测试编号），**人工**=test-strategy §7 步骤；两者皆有时标注主次。

| AC | 优先级 | 覆盖任务 | 验证方式与说明（多任务共同覆盖时各自贡献） |
|---|---|---|---|
| AC-001 | P0 | T-002 | 自动：测试 T-01（theme.spec，DOM/文本断言，1440） |
| AC-002 | P0 | T-002 | 自动：测试 T-02 |
| AC-003 | P0 | T-002 | 自动：测试 T-03 |
| AC-004 | P0 | T-002 | 自动：测试 T-04（reload/跨页重访） |
| AC-005 | P0 | T-002 | 自动：测试 T-05（主题控件作用域断言，含移动面板） |
| AC-006 | P0 | T-002 | 自动：测试 T-06（390 面板，mobile project） |
| AC-007 | P1 | T-002（+T-006 复核） | 自动：测试 T-07（colorScheme 模拟 + 存量 system 种子）；人工 DevTools 复核并入 T-006 |
| AC-008 | P0 | T-003（主）、T-004（规则侧贡献）、T-006（目视） | 自动：测试 T-08（容器计数 0，非隐藏）；T-004 删 §6.1 边框/留白规则；目视截图在 T-006 §7.1 |
| AC-009 | P0 | T-003、T-006 | 自动：测试 T-09a（无横向滚动/元素可见代理）；人工：测试 T-09b 双视口截图对比（T-006 §7.1） |
| AC-010 | P0 | T-003、T-004 | 自动：测试 T-10 E2E 部分（T-003）+ 静态断言「`.section-head > p` 规则仍存在」（T-004） |
| AC-011 | P0 | T-003 | 自动：测试 T-11 |
| AC-012 | P0 | T-003、T-004 | 自动：测试 T-12（T-003）；T-004 清理 extra 暗色覆写 L2286–2288/L2521 |
| AC-013 | P0 | T-003、T-004 | 自动：测试 T-13（T-003）；T-004 清理 `.home-newsletter` 块 L161–169 |
| AC-014 | P0 | T-005（主）、T-006、全部实现任务（约束） | 自动：测试 T-14a（git diff 门禁/替代口径）+ T-14b（各页 footer-note）；人工抽查 §7.7（T-006）；「零改动」为 T-002~T-005 DoD 硬约束 |
| AC-015 | P0 | T-005（主）、T-004（静态部分）、T-006（截图对比） | 自动：测试 T-15（4 页 200 + 详情页 `.section-head > p` ≥1 + 静态 CSS 断言——E2E 部分 T-005、静态部分 T-004）；人工 §7.7 |
| AC-016 | P0 | T-002（组件实现）、T-005（跨页验证） | 自动：测试 T-16（/products /blog 双视口切换+偏好保留）；人工跨页走查并入 T-006 |
| AC-020 | P0 | T-002（+T-006 抽查） | 自动：测试 T-17（属性 + Tab/Enter/Space）；可选屏幕阅读器抽读（T-006 §7.7） |
| AC-021 | P1 | T-002、T-006 | 自动：测试 T-18（computed style + contrast.ts ≥3:1）；人工取色复核 §7.4（T-006） |
| AC-022 | P1 | T-006 | 人工：测试 T-19 浏览器矩阵 ≥3 组；Playwright chromium 双视口（T-002/T-005）为自动化补充 |
| AC-023 | P1 | T-002、T-006 | 自动：测试 T-20（commit 时机 earliest-evaluate + head 脚本位置静态断言）；人工限速观察 §7.3（T-006，最终以人工为准，test-strategy §10） |
| AC-024 | P0 | T-006（主记录）、T-001~T-005（各任务 DoD 必跑）、T-007（CI 门禁） | 自动：测试 T-21（`pnpm typecheck`/`pnpm build` 退出码 0，本地+CI） |
| AC-025 | P2 | T-005、T-006 | 自动：测试 T-22（请求全同源断言）；人工 Network 前后比对 §7.5（T-006） |

**覆盖结论**：22 条 AC（功能 16：AC-001~016 + 非功能 6：AC-020~025）全部有任务归属；每条 P0 AC 至少一种自动化验证；无「无 AC 归属」任务（T-001 为纯基建任务，支撑全部自动化 AC，符合技能允许的基础设施任务口径）。测试 T-01~T-22、T-N1~T-N6 全部映射到任务（T-001~T-005），无孤儿测试。

## 任务卡

### T-001 搭建 Playwright E2E 测试基建（stub CMS + 构建产物环境）并跑通冒烟

- **优先级 / 规模**：P0 / M
- **状态**：done
- **执行代理**：implementer（根 `package.json` 非受保护文件；`tests/**` 与 verifier 可写范围一致）
- **覆盖 AC**：支撑 AC-001~025 全部自动化验证（测试 T-01~T-22 的运行 harness）；本任务自身直接验证 AC-024 链路前提（基建不破坏 `pnpm typecheck`/`build`）
- **依赖**：无
- **范围与边界**：
  - 新建：`tests/playwright.config.ts`、`tests/e2e/`、`tests/helpers/serve.mjs`、`tests/helpers/cms-stub.mjs`、`tests/helpers/contrast.ts`、`tests/fixtures/cms/{products,posts,site-settings}.json`、`tests/e2e/harness.spec.ts`（冒烟专用，非 T 编号）、`tests/.gitignore`（忽略 `.output/` 等测试产物）。
  - 修改：根 `package.json`（devDependencies 增 `@playwright/test`；scripts 增 `test`、`test:e2e`，指向 `--config tests/playwright.config.ts`）+ `pnpm-lock.yaml`。
  - **不做**：不改 `apps/**` 任何源码/配置；不引入 Playwright 之外的测试包（ADR-002）；不写本期新 AC 断言（T-002 起）；不动 `.github/`（CI 属 T-007）。
- **实现要点**（按 `test-strategy.md` §2/§3、ADR-002 §3）：
  - `serve.mjs` **单进程承载**（§3.4，RK-8）：进程内起 stub CMS（node:http，127.0.0.1:3199）→ 子进程执行 `pnpm --filter @site/web build`（env `CMS_INTERNAL_URL`）并检查退出码（构建失败必须非零退出，不得静默降级）→ 设 `HOST=127.0.0.1`/`PORT=4399`/`CMS_INTERNAL_URL` 后进程内 `await import('apps/web/dist/server/entry.mjs')`。
  - 配置按 §3.3：`testDir:'./e2e'`、`webServer`（command `node tests/helpers/serve.mjs`、url `http://127.0.0.1:4399/healthz`、timeout 240s、`reuseExistingServer:!process.env.CI`，注释写明复用前提=同由 serve.mjs 启动）、`baseURL`、默认 `colorScheme:'light'`、projects desktop(1440×900)/mobile(390×844, isMobile/hasTouch)、失败 trace/截图入 `tests/.output/`。
  - stub 应答 `lib/cms.ts` 三类调用面（§3.1）；夹具对齐 `@site/shared` 类型（§3.5：产品 ≥1 且 features ≥2 保证详情页 `.section-head > p` 区块渲染；文章 ≥4；socialChannels ≥1）；夹具标题可含「系统」二字（验证 AC-005 作用域收口）。
  - `E2E_SKIP_BUILD=1` 逃生门（§3.2，注释标明改源码后禁用）。
  - **OI-2 运行时验证**（open-issues）：冒烟中确认夹具详情页 200 且渲染夹具数据，即证实 `CMS_INTERNAL_URL` 优先于根 `.env` 的 `PUBLIC_CMS_URL`；若失效，按 OI-2 改用 webServer env 显式注入并复查 `getCmsBaseUrl()`（lib/cms.ts L53–62），**不改生产代码**，并将结论写入 impl 报告。
  - Windows：`pnpm exec playwright install chromium`（缓存在 `%USERPROFILE%\AppData\Local\ms-playwright`；网络受阻走 R-001 缓解）。
- **测试要求**：
  - 新增：`tests/e2e/harness.spec.ts` 冒烟断言——`GET /healthz` 200；首页 200 且渲染 `.hero-topline`（**现状基线 before**，证明 stub+SSR 链路）；`/products/<夹具slug>` 200 且含夹具产品名（证明 stub+SSG+OI-2）；首页加载过程控制台无未捕获错误。
  - TDD 例外声明：本任务为基建搭建，test-strategy §1 约定「先搭环境并让基线测试通过」——冒烟断言针对现状代码应直接绿；本期新断言自 T-002 起先红后绿。
  - 运行命令：`pnpm add -Dw @playwright/test`；`pnpm exec playwright install chromium`；`pnpm test`；`pnpm typecheck && pnpm build`（确认无破坏）。
- **DoD**：
  - [ ] `pnpm test` 全绿（两 project 的冒烟）；`pnpm typecheck`/`pnpm build` 退出码 0
  - [ ] OI-2 结论（优先机制是否成立）已记录；夹具/端口/单进程要求逐项符合 §3
  - [ ] 仅新增 devDependency `@playwright/test`；未触碰 apps/** 与受保护文件
  - [ ] 已写 `05-delivery/T-001-impl.md`（含命令与输出摘要）；verifier 验证通过
- **风险 / 备注**：浏览器下载网络（R-001）、PowerShell 参数透传差异（R-008）、孤儿进程（R-003）、stale dist（R-010，注意本仓库 `apps/web/dist` 已存在旧产物，首次必须真实重建）。

### T-002 主题切换改为太阳/月亮两态图标并收口 system（桌面 + 移动面板）

- **优先级 / 规模**：P0 / M（≈1 人日；标记+样式+引擎为同一交付单元，拆开会产生「图标无选中态」的中间破损态，故不拆）
- **状态**：done
- **执行代理**：implementer
- **覆盖 AC**：AC-001、002、003、004、005、006、007（实现+自动化）、AC-020、AC-021（自动部分）、AC-023（自动部分）、AC-016（组件侧实现；跨页验证在 T-005）
- **依赖**：T-001
- **范围与边界**：
  - 修改：`apps/web/src/components/SiteHeader.astro`（C-1：桌面 L44–48、移动 L78–85 两组按钮）、`apps/web/public/assets/site.js`（C-3：主题 IIFE L375–443）、`apps/web/src/layouts/BaseLayout.astro`（C-4：head 脚本 L39–55 **仅 catch 分支**）、`apps/web/src/styles/style-07b-extra.css`（C-5 中 §5.2 主题区 L2095–2147）、`tests/e2e/theme.spec.ts`（新建）、`tests/e2e/cross-page.spec.ts`（新建，仅先放测试 T-06）、`tests/e2e/harness.spec.ts`（把现状「3 文字按钮」基线断言改写为非主题类断言或移除，记录原因）。
  - **不做**：不改 `index.astro`（T-003）、不清理 §6.1 死规则（T-004）、不改存储键名/取值语义（data-model）、不重构 site.js 其它 IIFE、不改 `SiteFooter.astro`。
- **实现要点**（按 architecture §4/§5、api-contract §2/§3/§5、ADR-001，实现不得偏离）：
  - 标记契约（§5.1）：每容器恰好 2 枚按钮（`data-theme-set="light"|"dark"`、`aria-label`/`title`「亮色主题/暗色主题」、初始 `aria-pressed="false"`）；按钮内仅 1 个内联 SVG（`aria-hidden="true"`、`focusable="false"`、`stroke="currentColor"`），**SVG 几何逐字取自 G2 原型** `prototypes/FEAT-001/index.html` L688–689，不得自行改绘；无任何文字节点；删除 `data-theme-set="system"` 按钮；移动按钮补齐 `aria-label`/`title`（R-002 基线改进）；容器 `role="group"` 与 `.mobile-theme-label`「主题」保留（Q-003）。
  - 引擎收口（§4.3 表，最小 diff）：`applyTheme()` 选中判定 `=== mode` → `=== resolved`（1 行）；`setMode()` 白名单收窄 `light|dark`（1 行）；`getMode()/resolveTheme()/mql 监听门槛/初始化` **零改动**（存量 `system` 兼容=AC-007）；注释更新。
  - `BaseLayout.astro`：正常路径零改动；catch 分支加固为「尝试 mql 解析，mql 不可用才回退 light」且 `data-theme-mode='system'`，与 site.js 回退解析一致（§4.4/§4.5 首帧不变式）。
  - 样式契约（§5.2）：`.theme-switch` 容器原样；`button` 改 `width:34px; padding:0; inline-grid`（高 28px 等保留）；新增 `button svg{15px; pointer-events:none}`；选中反色 `[aria-pressed="true"]` 与 hover 规则保留复用；移动覆写 padding 归 0；不新增 `theme-icon-btn` 类名；聚焦沿用全局 `:focus-visible`。
  - 开工前 grep 两 CSS 全量 `theme-switch|mobile-theme` 媒体查询覆写，防遗漏（research-notes 局限项，R-007）。
  - OI-3 口径：`data-theme-mode` 沿用 `system`，断言行为不断言 `default`。
- **测试要求**（TDD：先写以下全部为红，再实现转绿；test-strategy §5/§6 断言要点为准）：
  - 新增 `tests/e2e/theme.spec.ts`：测试 T-01、T-02、T-03、T-04、T-05、T-07、T-17、T-18（配 `contrast.ts`）、T-20（含 head 脚本位置静态断言）、负面 T-N1（非法值 `banana`）、T-N2（localStorage 禁用 + 首帧无跳变）、T-N3（未显式选择跟随/显式后固定）、T-N4（连点幂等）；种子一律 `context.addInitScript`。
  - 新增 `tests/e2e/cross-page.spec.ts`（本任务仅测试 T-06：390 开面板 2 按钮、无文字按钮、「主题」标签在、点选行为一致、Esc 关闭不受影响）。
  - 运行命令：`pnpm test tests/e2e/theme.spec.ts`、`pnpm test tests/e2e/cross-page.spec.ts`、`pnpm test -- --project=mobile`、收尾 `pnpm test && pnpm typecheck && pnpm build`。
  - 人工附带：双态/双视口截图存 `05-delivery/`（供 T-006 与 UAT 对照）；AC-021 人工取色复核留待 T-006。
- **DoD**：
  - [ ] 测试 T-01~T-07、T-17、T-18、T-20、T-N1~N4 先失败后通过；`pnpm test` 全量绿（含 T-001 冒烟回归）
  - [ ] `pnpm typecheck`、`pnpm build` 退出码 0；dev（`pnpm dev`，localhost:4321）人工抽查桌面+移动面板图标形态
  - [ ] `SiteFooter.astro`、`index.astro` 及 §6 清单外 CSS 零 diff；SVG 与原型逐字一致
  - [ ] 已写 `05-delivery/T-002-impl.md`（含 grep 复核记录、T-14a 基线 SHA）；verifier 验证通过
- **风险 / 备注**：本任务是 RK-2 核心（R-006：三处联动一致性）；移动端另有 R-007 未穷尽覆写风险。

### T-003 删除首页 5 处标注元素（hero-topline 整体、section-head>p、about-by、about-facts、newsletter-meta）

- **优先级 / 规模**：P0 / S
- **状态**：done
- **执行代理**：implementer
- **覆盖 AC**：AC-008、009（自动部分）、010、011、012、013（E2E 侧；规则清理与静态断言贡献在 T-004，目视在 T-006）
- **依赖**：T-001（可与 T-002 并行，文件不相交）
- **范围与边界**：
  - 修改：`apps/web/src/pages/index.astro`——仅删 5 处标记：L67–71 `.hero-topline` **整个容器**（含 3 span 与装饰 `<i>`）、L216 `#products .section-head > p`、L303 `p.about-by`、L313–318 `dl.about-facts`（4 组 div/dt/dd）、L325 `div.newsletter-meta`；`tests/e2e/home-removal.spec.ts`（新建）。
  - **不做**：不改任何 CSS（死规则暂留无害，T-004 清理）；不动首页其余标记/数据分支（NG-2；被删元素为静态标记，与有值/空态分支无关）；不改其它页面。
- **实现要点**：architecture §3 C-2「只删这 5 处标记，其余一律不动」；api-contract §2.3 删除契约（渲染产物计数 0，禁止 `display:none`/`hidden` 空壳；`.hero-inner` 首子元素应为 `.hero-grid`）；保留项断言基线：kicker「01 // PRODUCTS」/h2、`.section-head` 底线与 margin、`.about-statement` kicker+blockquote、`.about-copy` 两段正文、订阅区 eyebrow/h3/说明段/禁用按钮「订阅即将开放」；间距自然塌缩 Q-005（不做补偿）。
- **测试要求**（TDD 先红后绿）：
  - 新增 `tests/e2e/home-removal.spec.ts`：测试 T-08（双视口计数 0 + 文本缺席 + hero-inner 首子元素）、T-09a（无横向滚动、eyebrow/h1/lead/按钮组/readout boundingBox 非零、hero-grid 顶部 padding 计算值）、T-10（p 计数 0、kicker/h2 保留、computed border-bottom 1px、margin>0；「`.section-head > p` 规则仍存在」静态断言由 T-004 落 source-contract，本任务可先在本文件写入预期为绿的占位断言或移交 T-004，二选一并在 impl 报告注明）、T-11、T-12、T-13（含禁用按钮保留）。
  - 运行命令：`pnpm test tests/e2e/home-removal.spec.ts`（两 project）、`pnpm test && pnpm typecheck && pnpm build`。
  - 人工附带：dev 双视口目视 hero 顶部无横线/留白条（截图，正式判定在 T-006 §7.1）。
- **DoD**：
  - [ ] 测试 T-08~T-13、T-09a 先失败后通过；全量 `pnpm test` 绿
  - [ ] `pnpm typecheck`、`pnpm build` 退出码 0；除 5 处标记外 `index.astro` 零 diff；`SiteFooter.astro` 零 diff
  - [ ] 已写 `05-delivery/T-003-impl.md`（删除前后 DOM 摘要）；verifier 验证通过
- **风险 / 备注**：误删相邻标记或只删 span 留容器空壳（RK-3）→ T-08 计数断言兜底。

### T-004 清理死样式（§6.1 清单）并以静态断言保护共享规则（§6.2）

- **优先级 / 规模**：P0 / S
- **状态**：done
- **执行代理**：implementer
- **覆盖 AC**：AC-008、012、013（对应死规则清理，防止「隐藏残留/样式孤儿」）、AC-010（`.section-head > p` 保留静态断言，测试 T-10 静态部分）、AC-015（测试 T-15 静态断言部分：死规则已移除 + 共享规则保留）
- **依赖**：T-002（同文件 `style-07b-extra.css` 主题区先定稿，避免互相踩踏）、T-003（元素出 DOM 后规则才为死）
- **范围与边界**：
  - 修改：`apps/web/src/styles/style-07b.css`、`apps/web/src/styles/style-07b-extra.css`（仅 §6.1 清单命中行）、`tests/e2e/source-contract.spec.ts`（新建，源码级静态断言）。
  - **不做**：不删 §6.2 保留清单任何规则（含 `.page-topline`、`.newsletter-form*/.form-note*`、`--hero-*` 变量定义）；不碰 footer 规则；不做与清单无关的 CSS 重构（NG-5）；不改 markup/组件。
- **实现要点**：architecture §6——
  - 删除（§6.1）：07b `L150/L151/L152/L153`、`L613/L614`（≤760 块内两行）、`L247`、`L250–253`、`L646`、`L265`；extra `L161–166`、`L167–169`（`.home-newsletter` 块）、`L2286–2288`（dark `.about-facts div` 整条）、`L2521`（分组规则 `L2515–2526` 中仅摘 `html[data-theme="dark"] .about-facts,` 一行，**该分组其余选择器与声明块必须原样保留**）。
  - 判定纪律（§6 开头）：每条删除前 grep 复核选择器在 `apps/web/src`（pages/components/layouts）与 `apps/cms` 中除被删元素外无任何使用；保留项见 §6.2（`.section-head > p` 被产品详情页使用，R-007——**误删即 AC-015 回归**，本任务最高风险点）。
  - 行号以改动前文件为准（T-002 已改 extra L2095–2147 区域，行号可能位移；执行时按选择器定位，勿按行号盲删）。
- **测试要求**（TDD：静态断言先红后绿）：
  - 新增 `tests/e2e/source-contract.spec.ts`：读取两 CSS 源文件断言——`.hero-topline`、`.hero-topline-mid`、`.hero-topline-right`、`.about-by`、`.about-facts`、`.newsletter-meta`、`.home-newsletter` 选择器**不再出现**；`.section-head > p`、`.theme-switch`、`.mobile-theme-switch`、`.mobile-theme-label`、`.page-topline`、`.newsletter-form` **仍存在**；extra L2515 分组规则保留其余选择器（可断言 `html[data-theme="dark"] .section-head` 与声明块完整）。
  - 回归：`pnpm test` 全量（重点 home-removal 的计算样式断言 T-08/T-10~T-13 不因误删破坏）；`pnpm build`（CSS 语法）+ `pnpm typecheck`。
  - 人工附带：dev 双视口截图对照（hero 顶部、产品区底线、关于区、订阅卡）。
- **DoD**：
  - [ ] §6.1 清单 14 处全部删除且静态断言红→绿；§6.2 保留断言全绿
  - [ ] `pnpm test && pnpm typecheck && pnpm build` 全绿；两 CSS 之外零 diff
  - [ ] 已写 `05-delivery/T-004-impl.md`（删除规则清单 + 每条 grep 复核证据）；verifier 验证通过
- **风险 / 备注**：共享规则误伤（R-005）；行号位移（见实现要点）。

### T-005 补全跨页回归自动化（footer / 其它页面 / 跨页主题 / 请求清单 / SiteFooter 零 diff）

- **优先级 / 规模**：P0 / M
- **状态**：done
- **执行代理**：implementer 编写；verifier 可在 `tests/**` 内维护/追加用例
- **覆盖 AC**：AC-014（测试 T-14a/T-14b 主责）、AC-015（测试 T-15 E2E 部分 + T-N6）、AC-016（测试 T-16 跨页验证）、AC-025（测试 T-22）
- **依赖**：T-002、T-003、T-004（对最终形态做整体回归）
- **范围与边界**：
  - 修改：`tests/e2e/cross-page.spec.ts`（扩展：测试 T-14b、T-15、T-16、T-22、T-N6）、`tests/e2e/source-contract.spec.ts`（可选：包装测试 T-14a 为 node:child_process git 断言；不做包装则由 verifier 手工执行该命令，见 test-strategy §5 该行「可选」）。
  - **原则上不改生产代码**：本任务预期「先绿」；若红=发现回归缺陷，回改对应切片（在 impl 报告记录缺陷编号 DEF-xxx，修复计入对应任务范围的小幅追加，不再新开任务）。
- **实现要点**：test-strategy §5 对应行断言要点——
  - T-14b：`/`、`/products`、`/blog`、`/404`、`/products/<夹具slug>` 各页 `.footer-note` 文本原样（含 br 结构）。
  - T-15：上述各页 200；各页 main 关键结构存在；**详情页 `.section-head > p` 计数 ≥1**（夹具 features 区块）；`.page-topline` 在 /products 存在；T-N6 未知路由 404 页 header 控件可用 + footer-note 原样（并入）。
  - T-16：/products 与 /blog 双视口——header 均 2 图标按钮；点选切换生效；跨页导航偏好保留（同键）；移动面板同构。
  - T-22：`page.on('request')` 收集首页/详情页全量请求，断言全部同源 127.0.0.1:4399、无第三方域。
  - T-14a：`git diff --exit-code <基线SHA> -- apps/web/src/components/SiteFooter.astro` 退出码 0（基线由 delivery-lead 在 T-002 记录；git 不可用时按 R-013 替代口径并在 qa 报告注明）。
  - 注意 `reuseExistingServer` 复用前提（须为 serve.mjs 启动的环境），必要时先杀残留进程再跑。
- **测试要求**：
  - 新增用例即测试 T-14a/b、T-15、T-16、T-22、T-N6（均为回归验证性质，非 TDD 红绿流——TDD 约定适用实现任务，本任务例外理由记入 impl 报告，test-strategy §1）。
  - 运行命令：`pnpm test tests/e2e/cross-page.spec.ts`；`pnpm test`（全量首跑=本期测试清单 T-01~T-22 + T-N 完整绿）；`pnpm typecheck && pnpm build`。
- **DoD**：
  - [ ] `pnpm test` 全量绿：桌面+移动两 project 的全部自动化测试项通过（§8.3 第 1 条达成）
  - [ ] 若发现缺陷：修复后全量复绿，缺陷与修复记录在 impl 报告
  - [ ] 已写 `05-delivery/T-005-impl.md`；verifier 验证通过
- **风险 / 备注**：git 环境可用性（R-013/P-001）；夹具/stale dist 假通过（R-010）。

### T-006 全量回归与人工验证收尾（浏览器矩阵 / 截图 / 限速闪变 / 对比度 / Network 比对 / AC-024 记录）

- **优先级 / 规模**：P0 / S（人工步骤多但无代码产出；真机矩阵部分依赖用户时间，可与 T-007 穿插）
- **状态**：todo
- **执行代理**：verifier（执行 test-strategy §7 全部人工步骤并记录、跑全量命令）；用户（AC-022 矩阵中 Android Chrome / iOS Safari 真机部分）
- **覆盖 AC**：AC-009（测试 T-09b 目视）、AC-021（人工取色复核）、AC-022（测试 T-19 矩阵，主责）、AC-023（人工限速观察）、AC-024（测试 T-21 正式记录）、AC-025（人工 Network 比对）、AC-014/015（§7.7 抽查复核）
- **依赖**：T-005
- **范围与边界**：
  - 不改生产代码；verifier 仅可在 `tests/**` 内补断言（如需）；产出全部为记录/截图。
  - 前置：`pnpm dev`（localhost:4321 完整环境）或 T-001 自动化环境 URL；改动前基线=现状 dev 实拍 + `02-prototype/screenshots/03-before-1440-light-full.png`。
- **实现要点**：逐条执行 test-strategy §7.1~§7.7：双视口目视（§7.1）、浏览器矩阵 Chrome/Edge 1440 + Android Chrome/iOS Safari 390（§7.2，≥3 组通过、第 4 组如实记录差异）、限速 Slow 3G 刷新 5 次闪变观察（§7.3）、对比度取色（§7.4）、改动前后 Network 请求清单比对（§7.5）、空态分支走查（§7.6，非 AC 硬判据）、AC-014/015/020 抽查+可选 NVDA/VoiceOver 抽读（§7.7）。同时执行 `git diff --exit-code <基线> -- apps/web/src/components/SiteFooter.astro`（T-14a 兜底，若未包装入 spec）。
- **测试要求**：
  - 命令：`pnpm test`（全量）、`pnpm typecheck`、`pnpm build`（=测试 T-21 / AC-024 退出码 0，本地记录）。
  - 人工：上述 §7.1~7.7 逐项执行，结果+截图归档 `05-delivery/`（verifier 汇总入 `05-delivery/<T>-qa.md`）。
  - 核对 test-strategy §8.3 DoD 清单逐项打勾（自动化绿、T-14a 通过、人工项记录、每条 P0 AC ≥1 自动化通过）。
- **DoD**：
  - [ ] §8.3 本地各项达成并留痕（截图/记录文件路径写入 qa）
  - [ ] AC-022 至少 3 组浏览器通过（真机组由用户提供或记录为 UAT 延后项——延后须 delivery-lead 记录并获用户认可，P-003）
  - [ ] 未新增任何生产代码/配置改动；受保护文件零触碰
- **风险 / 备注**：真机矩阵依赖用户设备（R-011）；「闪变自动化是近似、最终以 §7.3 人工为准」（test-strategy §10）。

### T-007 更新 CI workflow（新增 e2e job）与 AGENTS.md §6 —— **执行人：用户（手工）**

- **优先级 / 规模**：P0 / S
- **状态**：todo
- **执行代理**：**用户**（OI-1 G3 决策：`.github/` 与 `AGENTS.md` 超出 implementer/verifier/delivery-lead 可写范围，由用户手工执行；如用户改为豁免授权某代理，须在 STATUS.md 记录豁免人/日期/原因）
- **覆盖 AC**：AC-024（贡献：e2e 进 CI 门禁，达成 §8.3「推送后 CI `verify` 与 `e2e` 均绿」的前置）
- **依赖**：T-001（`pnpm test` 与浏览器安装命令稳定后可按规格落 CI）；**须在首次 `/ship` 推送前完成**（否则 CI 无 e2e 门禁，R-012）
- **范围与边界**：
  - 修改（由用户）：`.github/workflows/ci.yml`——按 test-strategy §8.2 YAML 规格新增独立 `e2e` job（`runs-on: ubuntu-latest`；checkout → pnpm 10.12.4 → node 22.23.4(cache pnpm) → `pnpm install --frozen-lockfile` → `pnpm exec playwright install --with-deps chromium` → `pnpm test`；无需 PostgreSQL/PAYLOAD_SECRET；具体步骤风格以仓库既有写法对齐）；既有 `verify` job 不动。
  - 修改（由用户）：`AGENTS.md` §6「代码与测试」——补记测试框架 `@playwright/test`、测试目录 `tests/`、命令 `pnpm test` 及 CI e2e job，替换「当前仓库尚无测试框架与 pnpm test 脚本」表述。
  - **不做**：不改 web/cms 构建步骤语义；不加其它 CI 依赖；implementer/verifier 不得代改。
- **测试要求**：
  - 本地预检（供用户参考）：`pnpm test` 全绿；确认 `pnpm-lock.yaml` 已含 `@playwright/test`。
  - 推送后：GitHub Actions 中 `verify` 与 `e2e` 均绿，结果由 delivery-lead 记入 STATUS.md（G5 流程）。
- **DoD**：
  - [ ] 两个文件由用户更新并提交；CI 首次运行 e2e job 通过
  - [ ] STATUS.md 记录执行人与完成日期
- **风险 / 备注**：CI 端浏览器下载体积（可用 `--only-shell` 减体积，OI-4/R-001）；若用户长期未执行，按 R-012 在交付记录标注「e2e 暂不进 CI」的已知缺口。

## 测试编号 → 任务对照（完整性核对）

| 测试 | 编写任务 | 测试 | 编写任务 | 测试 | 编写任务 |
|---|---|---|---|---|---|
| T-01~T-05、T-07、T-17、T-18、T-20、T-N1~N4 | T-002（theme.spec） | T-06 | T-002（cross-page.spec 首建） | T-08、T-09a、T-10（E2E）、T-11、T-12、T-13 | T-003（home-removal.spec） |
| T-10（静态保留）、T-15（静态断言） | T-004（source-contract.spec） | T-14a（可选包装）、T-14b、T-15（E2E）、T-16、T-22、T-N6 | T-005（cross-page / source-contract） | T-09b、T-19、T-20（人工）、T-21、T-18（人工）、T-22（人工）、§7.6 空态 | T-006（人工/命令记录） |

## 状态维护说明

- 本表 `状态` 列（todo / in_progress / done / blocked）由 **delivery-lead** 在实现、验证、交付、门禁变化时更新，并同步 `STATUS.md` 任务表；planner 不预填完成。
- `/plan` 通过后，delivery-lead 将 7 个任务同步到 `STATUS.md`「任务」节。
