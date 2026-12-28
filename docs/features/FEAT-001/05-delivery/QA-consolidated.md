# QA 合并验证报告 — FEAT-001（T-001~T-005 一次性整体验证）

- 功能：FEAT-001 首页元素标注改动与主题切换图标化
- 日期：2026-12-28
- 验证人：verifier（独立上下文，未参与实现）
- 分支 / 提交 / 工作区：`main` / HEAD = `999d23d7e9e6b488c3920639a0a7b397186b9808`（= T-14a 基线，本期改动均未提交，dirty 工作区）
- 实现报告：`05-delivery/T-001-impl.md` ~ `T-005-impl.md`（均已读取并独立复核，不以其结论为准）
- 流程依据：`STATUS.md`「流程豁免记录」2026-12-28 —— 用户豁免逐任务验证，T-001~T-005 合并一次验证；T-006（人工收尾）/T-007（CI e2e + AGENTS.md §6）waived
- **总体结论：PASS_WITH_NOTES**
- 各任务结论：**T-001 PASS · T-002 PASS · T-003 PASS · T-004 PASS · T-005 PASS**

## 1. 验证范围

- 目标任务：T-001（Playwright 基建）、T-002（主题两态图标 + system 收口）、T-003（首页 5 处删除）、T-004（死样式清理 + 静态契约）、T-005（跨页回归自动化）。
- 覆盖 AC：AC-001~016、AC-020~025 共 22 条（AC-017~019 不存在于本期 AC 文件）。
- 实际检查的改动（`git diff 999d23d…` + `git status --porcelain` 含未跟踪）：
  - 生产：`apps/web/src/components/SiteHeader.astro`、`apps/web/public/assets/site.js`、`apps/web/src/layouts/BaseLayout.astro`、`apps/web/src/pages/index.astro`、`apps/web/src/styles/style-07b.css`、`apps/web/src/styles/style-07b-extra.css`、根 `package.json`、`pnpm-lock.yaml`。
  - 测试（未跟踪，全部逐文件读取）：`tests/playwright.config.ts`、`tests/e2e/{harness,theme,home-removal,cross-page,source-contract}.spec.ts`、`tests/helpers/{serve.mjs,cms-stub.mjs,contrast.ts}`、`tests/fixtures/cms/*.json`、`tests/.gitignore`。
- 未检查 / 未执行的范围与原因：
  - T-006 人工项（双视口目视截图对比、真机浏览器矩阵、限速闪变观察、人工取色、Network 前后比对、屏幕阅读器抽读）：用户已豁免，留待 UAT（见 §8）。
  - T-007（CI e2e job、AGENTS.md §6）：用户已豁免，CI 保持 typecheck + build。
  - 未另行启动 Playwright MCP 手工走查：UI 关键路径已由真实 Chromium 双视口自动化套件覆盖（76 用例），且 T-006 人工目视已豁免；不重复占用 4399/3199 环境。
  - 未读取 `.env`（遵守安全底线）；OI-2 以运行时行为证据核实（夹具详情页 200 + 夹具数据渲染）。

## 2. 逐任务结论与证据

| 任务 | 结论 | 关键独立证据 |
|---|---|---|
| T-001 基建 | PASS | `pnpm test` 全量由 verifier 真实运行（74 passed / 2 skipped，退出码 0）；serve.mjs 单进程（stub→构建子进程退出码检查→进程内 import entry）逐行复核符合 test-strategy §3.4；夹具对齐 @site/shared（产品 2 个 features≥2、文章 5 篇、socialChannels 2 条含 about 位）；OI-2 成立（harness 详情页用例渲染夹具产品名，本次运行通过）；仅新增 `@playwright/test 1.66.1` 一个 devDependency（lockfile 包集合比对证实，见 §7） |
| T-002 主题图标 | PASS | diff 逐行核对：SVG 几何与 G2 原型 `prototypes/FEAT-001/index.html` L688–689 **逐字一致**（太阳 circle r=3.9 + 8 射线 path、月亮 path 完全相同；仅按 architecture §5.1 增加 `focusable="false"`，已记录偏差）；桌面/移动各恰 2 按钮、无文字节点、无 system；aria-label/title/aria-pressed=false/aria-hidden 齐备；site.js 确为最小 diff（applyTheme `=== resolved` 1 行 + setMode 白名单 1 行 + 注释；getMode/resolveTheme/mql 门槛/初始化经读取现行文件 L370–454 证实零改动）；BaseLayout 仅 catch 分支加固（mql 解析 + colorScheme），正常路径零改动；T-01~05/07/17/18/20/T-N1~N4 本次全部通过 |
| T-003 首页删除 | PASS | `index.astro` diff = 4 hunk / **-14 行纯删除、0 新增**，恰为 5 处（hero-topline 整容器含 3 span+装饰 i、#products section-head>p、about-by、dl.about-facts 4 组、newsletter-meta）；T-08~13/T-09a 双视口通过（计数 0 非隐藏、hero-inner 首子元素 hero-grid、保留项与 computed style 断言） |
| T-004 死样式清理 | PASS | 07b diff = -13 行纯删除，逐条对应 §6.1（L150–153/L247/L250–253/L265/L613–614/L646）；extra 清理 -13 行（home-newsletter 块 9 行 + dark .about-facts div 3 行 + 分组仅摘 `.about-facts` 1 行），分组其余 9 选择器与 `border-color: var(--line);` 声明块原样保留（diff + source-contract 专项断言双重证实）；§6.2 共享规则（`.section-head > p` 含 ≤760 覆写、`.theme-switch*`、`.page-topline`、`.newsletter-form*/.form-note*`、`--hero-*` 变量）全部保留；主题区 §5.2 适配正确（34px/padding 0/inline-grid/svg 15px/移动 padding 0，容器与 hover/反色规则未动）；source-contract 4 用例本次通过 |
| T-005 跨页回归 | PASS | cross-page 扩展用例（T-14b/T-15/T-N6/T-16/T-22）本次全部通过；T-16 为真实点击站内导航链接跨页（桌面 .desktop-nav / 移动 #mobile-nav），非仅 goto；T-14a 包装用例通过 + verifier 手工 `git diff --exit-code` 退出码 0；`/404` 状态码口径修正合理（`404.astro` 显式 `Astro.response.status = 404`，测试按 404 语义断言，未改生产代码，见 §6）；无生产代码回改（diff 证实 T-005 仅动 tests/） |

## 3. 验收标准对照（22 条）

验证方式缩写：自动 = 本次 verifier 真实运行的 Playwright 用例（desktop 1440×900 + mobile 390×844 双 project，真实 Chromium，stub CMS + 构建产物环境）；静态 = source-contract 源码断言；命令 = verifier 独立执行；人工豁免 = T-006 waived 留待 UAT。

| AC | 优先级 | 验证方式 | 证据与结果 | 判定 |
|---|---|---|---|---|
| AC-001 | P0 | 自动 T-01 + 手工 diff 比对 | theme.spec L122：两组各恰 2 按钮、各 1 SVG、textContent.trim()===''、无「亮/暗/系统」文字、子元素仅 svg、SVG 属性契约；verifier 逐字比对原型 L688–689 几何一致。双 project 通过 | 通过 |
| AC-002 | P0 | 自动 T-02 | 点太阳 → data-theme=light、bodyBg=rgb(242,241,236)、colorScheme=light、storage=light、太阳 aria-pressed=true+is-active、月亮 false、4 按钮同步。通过 | 通过 |
| AC-003 | P0 | 自动 T-03 | 点月亮 → dark 分支同上（bodyBg=rgb(14,20,18)）；再点太阳回 light（往返幂等）。通过 | 通过 |
| AC-004 | P0 | 自动 T-04 | 显式选暗 → reload 后 data-theme/选中态/storage 不变；goto /products 再回首页仍 dark。通过 | 通过 |
| AC-005 | P0 | 自动 T-05 | 全页 [data-theme-set] 共 4 枚且取值 ⊆{light,dark}；无 system 按钮；两个 role=group 主题组文本无「系统/跟随系统」；.theme-switch 容器无文字节点；移动面板展开后复查（mobile project）。通过 | 通过 |
| AC-006 | P0 | 自动 T-06（mobile） | 390 开面板：2 图标按钮、无文字按钮、「主题」行标签保留、aria-label/title 补齐、点选与桌面一致（4 按钮同步）、Esc 关闭不受影响。mobile 通过；desktop 按视口设计 skip（合理） | 通过 |
| AC-007 | P1 | 自动 T-07①×2/②/③ + T-N1/T-N3 | colorScheme=dark 首访（无存储）→ dark+月亮选中、不写存储；存量 system 种子 → 同行为且值不被改写（零迁移）；显式点选后 emulateMedia 变暗不跟随；未显式选择时跟随系统变化。全部通过。人工 DevTools 复核豁免留待 UAT | 通过（自动化；人工部分豁免） |
| AC-008 | P0 | 自动 T-08 + 静态 + diff | .hero-topline* 计数 0（非 display:none）、三段装饰文本 hero 区缺席、.hero-inner 首子元素=hero-grid；边框/留白 CSS 规则已删（07b L150–153/L613–614，source-contract 断言 0 命中）。目视豁免留待 UAT | 通过（自动化；目视豁免） |
| AC-009 | P0 | 自动 T-09a | 双视口无横向滚动（scrollWidth<=innerWidth）、eyebrow/h1/lead/按钮组/readout 可见且 boundingBox>0、hero-grid padding-top=52px(1440)/30px(390) 自然塌缩。T-09b 双视口截图对比豁免留待 UAT | 通过（自动化代理；目视豁免） |
| AC-010 | P0 | 自动 T-10 + 静态 | #products .section-head>p 计数 0、文案缺席；kicker「01 // PRODUCTS」/h2 保留；computed border-bottom 1px solid、margin-bottom>0；静态断言 `.section-head > p` 规则（含 ≤760 覆写）仍存在。通过 | 通过 |
| AC-011 | P0 | 自动 T-11 | .about-by 计数 0、「— AICOGLAB / 站点自述」缺席；kicker+blockquote 保留可见；容器末子元素=blockquote（无空壳）。通过 | 通过 |
| AC-012 | P0 | 自动 T-12 + 静态 | dl.about-facts/#about dl/#about dt 计数 0；FOCUS/STACK/CONTENT/COMMENTS 缺席；.about-copy 3 段（lead+2 正文）保留可见；extra 暗色覆写已删（静态断言）。通过 | 通过 |
| AC-013 | P0 | 自动 T-13 + 静态 | .newsletter-meta 计数 0；NO SPAM/1 / MONTH/UNSUBSCRIBE ANYTIME 缺席；eyebrow/h3「实验室来信」/说明段/禁用按钮「订阅即将开放」（disabled）保留；卡片子元素恰 [p,h3,p,button]。通过 | 通过 |
| AC-014 | P0 | 命令 T-14a + 自动 T-14b | verifier 手工 `git diff --exit-code 999d23d… -- apps/web/src/components/SiteFooter.astro` **退出码 0（零 diff）**；包装用例同通过；T-14b 五页（/、/products、/blog、/404、/products/inknote）.footer-note 文本严格相等 + innerHTML br 结构匹配。人工抽查豁免 | 通过 |
| AC-015 | P0 | 自动 T-15 + T-N6 + 静态 | /、/products、/blog、/products/inknote 均 200 + main 关键结构；详情页 `.product-features .section-head > p` 计数 1、可见、含产品名、computed font-size>0（共享规则生效）；/products .page-topline 存在；产品行/文章行计数=夹具数；T-N6 未知路由 404 + empty-panel + footer-note 原样 + 主题控件可用；静态断言死规则已移除/共享保留。人工截图对比豁免 | 通过（自动化；人工豁免） |
| AC-016 | P0 | 自动 T-16 | /products 与 /blog 双视口：两主题组同构 2 图标按钮；按视口点选（移动走面板按钮）切换生效；真实点击导航链接跨页往返偏好保留（同键 aicoglab-theme）、4 按钮同步。通过 | 通过 |
| AC-020 | P0 | 自动 T-17 | 4 按钮 aria-label/title=「亮色主题/暗色主题」、SVG aria-hidden=true；Tab 可达（:focus-visible 命中）、Enter/Space 触发真实切换（dark→light 往返）、aria-pressed 随动。屏幕阅读器抽读为可选项，豁免 | 通过 |
| AC-021 | P1 | 自动 T-18 | 亮/暗 × 选中/未选中 4 组合 contrastRatio≥3:1（contrast.ts WCAG 计算）；图标 currentColor 继承；选中/未选中底色可区分；尺寸契约 34×28 / 15×15。人工取色复核豁免 | 通过（自动化；人工豁免） |
| AC-022 | P1 | 人工矩阵（豁免） | T-006 waived：Chrome/Edge 1440 + Android Chrome/iOS Safari 390 真机矩阵未执行；Playwright chromium 双视口自动化为补充证据（本次全绿）。**不标为已验证** | 未验证（人工豁免，留待 UAT） |
| AC-023 | P1 | 自动 T-20 + T-N2 | 种子 dark+系统浅色：waitUntil commit 后首个 data-theme=dark、MutationObserver 历史首值 dark 且不含 light；静态断言 head 内联脚本（无 src、含 localStorage/matchMedia）先于 body 与样式；T-N2 存储禁用降级路径历史=['dark'] 无跳变。人工限速观察豁免（自动化为近似，test-strategy §10） | 通过（自动化近似；人工豁免） |
| AC-024 | P0 | 命令（verifier 独立运行） | `pnpm typecheck` 退出码 0（web 0 errors/0 warnings/5 既有 hints；cms Done）；`pnpm build` 退出码 0（Astro Complete! + Next Finished）。CI e2e job 豁免（T-007），CI 保持 typecheck+build | 通过 |
| AC-025 | P2 | 自动 T-22 | 首页与详情页 networkidle 全量请求逐条 origin===http://127.0.0.1:4399，无第三方域；图标内联 SVG 零资源请求；生产依赖零新增（lockfile 比对）。人工 Network 前后比对豁免 | 通过（自动化；人工豁免） |

**小结**：21/22 条通过（其中 8 条含已豁免的人工部分，自动化证据充分）；AC-022 为纯人工矩阵，按用户豁免记「未验证、留待 UAT」，不虚标通过。每条 P0 AC 均有本次真实运行的自动化/命令证据。

## 4. 发现的问题

### Blocker
- 无。

### Major
- 无。

### Minor
- **m-1** 工作区存在**与 FEAT-001 无关的受保护文件改动**：`.opencode/agents/{delivery-lead,implementer,verifier}.md`、`.opencode/commands/{accept,build,ship,verify}.md`、`.opencode/skills/delivery-workflow/{SKILL.md,references/status-template.md}`、`AGENTS.md`（均为 modified），另有未跟踪 `.opencode/commands/tweak.md`。逐行核对 diff：内容**全部是「/tweak 轻量通道」工作流基建**（档位分级、CR 流程等），与 FEAT-001 生产改动无任何关联；文件修改时间 19:39–19:41。五份实现报告均声明未触碰受保护文件，FEAT-001 生产 diff 亦不含这些文件。归属无法在本上下文确证（疑似并行的工作流维护工作流）。**要求**：delivery-lead 向用户确认归属；release-engineer 提交 FEAT-001 时**必须排除**这些文件（只纳入 §1 列出的 FEAT-001 范围），不得混入本期提交。
- **m-2** 未跟踪 `apps/cms/AGENTS.md`（678B）与 `apps/cms/CLAUDE.md`（11B）：内容为 Next.js 16.3.3 `next dev/build` 自动生成的 nextjs-agent-rules 块（文件自述由 `generate-agent-files.js` 写入），非本期实现产物。是否入库/忽略由 delivery-lead/用户决定；同样不得未经确认混入 FEAT-001 提交。

### Nit
- **n-1** `pnpm-lock.yaml` 附带差异比 T-001 报告描述略多：除 libc 字段移除与 next peer 快照更新外，还新增 `@embedded-postgres/darwin-arm64/darwin-x64@17.12.0-beta.19` 可选平台条目（与既有 embedded-postgres 同版本，optional:true）及个别既有包的 `deprecated` 元数据。verifier 以包集合比对证实**无任何依赖版本升级**，新增包仅 playwright 三件套；无害，报告描述可补全。
- **n-2** 运行环境 Node v26.15.1（`.nvmrc` 为 22.23.4；engines>=22.23.4 满足，与实现者会话一致）；CI 按 22.23.4 运行。建议后续在 22.x 下复跑一次全量以消除版本差异疑虑（非阻塞）。
- **n-3** T-15 对详情页 `.section-head > p` 断言计数 ===1（夹具确定性下比 AC 的 ≥1 更严，可接受）；第二个夹具产品 codepath 详情页与 blog 详情/预览页未单独自动化（共用 SiteHeader/同一模板，风险低；test-strategy T-16 仅要求 /products 与 /blog）。
- **n-4** source-contract 静态断言为子串匹配（T-004 报告已声明局限）：未来 CSS 注释提及死类名会误报，届时需同步调整。
- **n-5** T-14a 浅克隆守卫：未来 CI 若 fetch-depth=1，该用例将显式 skip 而非失败；需完整历史或手工命令兜底（本次 verifier 已手工执行退出码 0）。T-007 豁免后 CI 暂无 e2e job，属用户已确认的已知缺口。

## 5. 实际执行的命令与结果（verifier 独立运行，非引用实现报告）

| 命令 | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `git status --porcelain` / `git rev-parse HEAD` / `git branch --show-current` | 范围与基线 | 通过 | main；HEAD=999d23d（基线）；改动文件与 §1 一致 + m-1/m-2 所列无关项 |
| `git diff 999d23d… -- <6 个生产文件>` | 逐行审查 | 通过 | 见 §2；index.astro -14/0、07b -13/0、extra 清理 -13 + 主题区适配、site.js 2 行逻辑、BaseLayout 仅 catch |
| `git diff 999d23d… -- package.json pnpm-lock.yaml` + 包集合比对（git show 基线 vs 现行） | 依赖面审查 | 通过 | 仅 @playwright/test 1.66.1 + test/test:e2e 脚本；lockfile 无版本升级（n-1） |
| 运行前 `netstat -ano \| findstr LISTENING \| findstr ":4399 :3199"` | 排除 reuseExistingServer 复用旧服务 | 通过 | 无监听（findstr 退出码 1=无匹配）→ 本次必为 serve.mjs 新启动 |
| `cmd /c "pnpm test > tests\.output\qa-full-test.log 2>&1"`（全量） | 全部自动化 AC | **通过，TEST_EXIT=0** | `Running 76 tests using 2 workers` → **74 passed, 2 skipped (1.5m)**；skip=T-06 desktop（视口设计）+ T-14a mobile（仅 desktop 执行一次），与实现报告一致 |
| `cmd /c "pnpm typecheck > tests\.output\qa-typecheck.log 2>&1"` | AC-024 | **通过，TYPECHECK_EXIT=0** | web：0 errors / 0 warnings / 5 hints（既有：site.js execCommand/searchInput、products/[slug].astro item 等）；cms Done |
| `cmd /c "pnpm build > tests\.output\qa-build.log 2>&1"` | AC-024 | **通过，BUILD_EXIT=0** | web `[build] Complete!`（Server built in 9.46s）；cms Next `Finished TypeScript` |
| `git diff --exit-code 999d23d7e9e6b488c3920639a0a7b397186b9808 -- apps/web/src/components/SiteFooter.astro` | T-14a / AC-014 手工兜底 | **通过，T14A_EXIT=0** | 零 diff 输出 |
| 运行后 `netstat … :4399 :3199` | 无残留进程（RK-8） | 通过 | 无 LISTENING |
| `$env:E2E_SKIP_BUILD`（Process/User/Machine 三级） | 排除逃生门假通过 | 通过 | 均为空 → serve.mjs 必然真实重建 |

**stale dist / 复用假通过排查**：① 运行前 4399/3199 无监听，`reuseExistingServer` 无对象可复用；② `E2E_SKIP_BUILD` 三级环境均未设置，serve.mjs 代码路径必然执行构建并检查退出码；③ 依赖夹具的 SSG 详情页用例（harness、T-15）本次通过，证明运行期 dist 为 stub 构建产物。日志中未见 `[serve]`/构建 stdout 的原因已核实：Playwright 1.66.1 webServer 默认仅在 `stdout==='pipe'` 或 debug 时转发 stdout（`node_modules/.pnpm/playwright@1.66.1/…/lib/runner/index.js` L984–985），stderr（NO_COLOR 警告）正常转发——非跳过构建。

## 6. 测试质量评估

- **真实覆盖 AC 与负面场景**：22 条 AC 中 21 条有自动化/命令证据；负面用例 T-N1（非法值 banana）、T-N2（localStorage 抛错 + 首帧无跳变 MutationObserver 序列）、T-N3（跟随/固定正反）、T-N4（连点 5 次 + 双击幂等）、T-N6（未知路由 404）齐全。断言均为具体值（计数、精确文本、computed style、对比度阈值、存储值），未发现空断言、恒真断言或写死结果。
- **无 display:none 侥幸**：删除类断言一律 `toHaveCount(0)` + 结构断言（hero-inner 首子元素、about-statement 末子元素、newsletter 卡片子元素序列），并有 source-contract 死选择器 0 命中兜底。
- **无错误放宽**：T-18 对比度阈值保持 ≥3:1；测试内注入 `transition:none` 仅为取终态计算值（测试侧稳定性处理，未改产品样式，且追加了 34×28/15×15 尺寸断言）——合理。T-06/T-14a 的 skip 均为设计内视口/一次性约束并注明原因，非弱化。
- **`/404` 状态码口径修正合理**：`404.astro` 显式设置 404，test-strategy「各页 200」为表述瑕疵；实现按语义断言 404（T-14b）+ 内容断言（T-N6），未改生产代码迁就测试，处理正确。
- **harness 基线改写合规**：「3 文字按钮」→ header 基础结构、「.hero-topline」→ .hero-grid，均按任务卡预期并注释原因，非删除保护性断言。
- **TDD 例外如实**：T-20/T-09a/§6.2 保留断言/T-14a 实现前即绿（守护既有行为），实现报告已如实标注，未伪造红；T-005 回归性质例外符合任务卡。
- **verifier 本次未新增测试**：现有覆盖充分，未发现需要补测的缺口；未修改任何 tests/ 既有文件。
- 环境隔离良好：每 test 独立 context + addInitScript 种子；默认 colorScheme=light 防宿主干扰；夹具计数动态读取不硬编码。

## 7. 范围与受保护文件检查

- **FEAT-001 生产改动未越界**：恰为 architecture §3 声明的 6 个文件 + 根 package.json/pnpm-lock.yaml/tests/**；`SiteFooter.astro` 零 diff（命令证实）；其它页面、apps/cms、packages/shared、deploy/、scripts/、.github/ 零改动；存储键名/取值语义未变（data-model 契约保持）。
- **需求/设计/原型/计划文档**：docs/ 整体未跟踪（无 git 基线可比），以文件时间戳核对——01-requirements（16:39–16:40）、02-prototype（17:06–17:11）、03-design（17:33–17:38）、risks.md（17:57）均早于实现报告（18:20–20:04），未被实现期触碰；tasks.md/STATUS.md（20:05）为 delivery-lead 维护的状态同步，符合分工。
- **受保护文件异常**：见 m-1（.opencode/* 与 AGENTS.md 的 /tweak 工作流改动，内容无关 FEAT-001，须排除出本期提交并由 delivery-lead 确认归属）、m-2（next 自动生成的 apps/cms/AGENTS.md、CLAUDE.md）。`.github/`、`opencode.jsonc` 零改动。
- 无密钥/敏感信息入库迹象；tests/.output/ 已被 tests/.gitignore 忽略；未读取 .env。
- 档位越界说明：本功能为完整流程（L2 口径，G1–G4 approved），不适用轻量通道档位核对；无。

## 8. 残余风险与建议（含豁免遗留）

1. **T-006 已 waived（用户豁免，留待 UAT 目视确认）**：AC-009 双视口截图对比、AC-021 人工取色复核、AC-022 真机矩阵（≥3 组）、AC-023 限速 Slow 3G 闪变观察（自动化仅近似，最终以人工为准）、AC-025 Network 前后比对、AC-014/015 人工抽查、可选屏幕阅读器抽读。UAT 清单应包含上述项；AC-022 在本报告记「未验证」。
2. **T-007 已 waived**：CI 无 e2e job（保持 typecheck+build），AGENTS.md §6 仍写「尚无测试框架」与事实不符——用户已确认暂缓；如后续恢复，按 test-strategy §8.2 规格执行并注意 n-5 浅克隆守卫与浏览器下载（OI-4，本机曾经 npmmirror 镜像安装）。
3. **提交卫生（m-1/m-2）**：release-engineer 只提交 FEAT-001 范围文件；无关工作区改动由 delivery-lead 与用户另行处置。
4. **环境差异（n-2）**：本机 Node 26 与 .nvmrc 22 不同（engines 满足、全绿）；CI 为 22.23.4，推送后以 CI 结果为准（G5）。
5. **覆盖边缘（n-3）**：codepath 详情页、blog 详情/预览页未单独自动化（共用组件/模板，风险低）；如需可在 UAT 顺带目视。
6. 闪变自动化为近似证据（test-strategy §10 已声明）；首帧不变式在正常与降级路径均有 T-20/T-N2 守护，残余风险低。

## 9. 结论

**PASS_WITH_NOTES**：T-001~T-005 全部 PASS；22 条 AC 中 21 条有本次独立运行的有效证据通过，AC-022 按用户豁免记未验证留待 UAT；无 blocker/major 缺陷；minor 2 项（均为工作区提交卫生问题，非 FEAT-001 实现缺陷）、nit 5 项。可进入 `/ship`（提交范围须按 §7/§8.3 收口；push 需用户批准；G5/G6 仍由用户确认）。
