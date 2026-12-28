# 实现报告 — T-003 删除首页 5 处标注元素（hero-topline 整体、section-head>p、about-by、about-facts、newsletter-meta）

- 功能：FEAT-001
- 日期：2026-12-28
- 分支：`main`（工作区未提交；HEAD = `999d23d7e9e6b488c3920639a0a7b397186b9808`，即 STATUS.md 记录的本期基线 SHA）
- 覆盖 AC：AC-008、AC-009（自动化部分）、AC-010、AC-011、AC-012、AC-013（E2E 侧；死样式清理与静态保留断言在 T-004，目视在 T-006/UAT）
- 依据：`04-plan/tasks.md` T-003、`03-design/architecture.md` §3 C-2、`api-contract.md` §2.3、`test-strategy.md` §5（T-08、T-09a、T-10~T-13）、`02-prototype/interaction-spec.md`（区域 C~F）
- **流程说明：本次为合并实现（用户豁免逐任务 verify，见 `STATUS.md`「流程豁免记录」2026-12-28），待统一 verifier 验证。**

## 变更摘要与文件

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `apps/web/src/pages/index.astro` | 修改 | **仅删除 5 处标记（共 -14 行，无新增/改动）**：① 原 L67–71 `.hero-topline` 整个容器（含 3 个 `span` 与装饰 `<i>`）；② 原 L216 `#products .section-head > p`（「人文定其方向，技术成其形状。每一件都本地优先，长期维护。」）；③ 原 L303 `p.about-by`（「— AICOGLAB / 站点自述」）；④ 原 L313–318 `dl.about-facts`（4 组 `div/dt/dd`）；⑤ 原 L325 `div.newsletter-meta`（NO SPAM / 1 / MONTH / UNSUBSCRIBE ANYTIME）。**未改任何 CSS**（死规则暂留，T-004 清理），未改其它标记与数据分支（产品/文章有值/空态 `home-empty`、`about-social` 均原样） |
| `tests/e2e/home-removal.spec.ts` | 新增 | 测试 T-08、T-09a、T-10（E2E 部分）、T-11、T-12、T-13（6 条用例 × desktop + mobile 两 project = 12 条） |
| `tests/e2e/harness.spec.ts` | 修改 | 「首页 200 且渲染现状基线元素与夹具数据」中的 `.hero-topline` 计数断言 → 改为 `.hero-grid` 计数 1（不再依赖已删元素），并注释原因；夹具文章标题断言保留 |
| `docs/features/FEAT-001/05-delivery/T-003-impl.md` | 新增 | 本报告 |

未改动：`apps/web/src/styles/style-07b.css` 与 `style-07b-extra.css`（`git diff` 0 行，T-004 负责）、`SiteFooter.astro`（`git diff` 0 行）、其它页面/组件/CMS/部署配置、受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`04-plan/**`、需求/设计/原型）；未 commit / 未 push / 未切分支。

## 关键决策

1. **整容器删除**：`.hero-topline` 连同 3 个 `span` 与装饰 `<i>` 整体移除（RK-3 防「只删 span 留空壳」）；`.hero-inner` 首元素子节点直接为 `.hero-grid`，由 T-08 断言。
2. **只删标记不改 CSS**：任务卡明确「死规则暂留无害，T-004 清理」，两 CSS 零 diff；因此 `.hero-topline*`/`.about-by`/`.about-facts`/`.newsletter-meta` 规则仍在 CSS 中（T-004 清理清单 §6.1）。
3. **T-10 静态断言归属**：按 tasks.md T-003「二选一」约定，`CSS 中 .section-head > p 规则仍存在` 的静态断言**移交 T-004**（`tests/e2e/source-contract.spec.ts`），本任务只在 `home-removal.spec.ts` 头部注释说明，不做重复断言（T-10 本任务负责 E2E 部分：`p` 计数 0、kicker/h2 保留、computed `border-bottom` 1px + `margin-bottom` > 0）。
4. **hero 文本缺席的精确作用域**：hero 内融合 SVG 含 `<text>INK & CIRCUIT // 2026</text>` 与 header brand 含 `Build. Share. Compound.`，故 T-08 采用「`.hero span` 文本精确匹配（trim 后）」判断三段装饰文案缺席，同时用 `.hero` 文本断言 `AICOGLAB // 个人站`、`Build. Share. Compound.` 缺席，避免误伤保留内容。
5. **T-09a 的 padding 预期**：按 `style-07b.css` 现状断点推导（>960 → 52px，≤960 → 38px，≤760 → 30px；desktop 1440=52px、mobile 390=30px），验证删除后 hero 顶部间距自然由 `.hero-grid` 自身 padding 承担（Q-005 不做补偿）。

## 删除前后 DOM 摘要（实测）

| 检查点 | 删除前（红阶段实测） | 删除后（绿阶段实测） |
|---|---|---|
| `.hero-topline` / `.hero-topline-mid` / `.hero-topline-right` / `.hero-topline-right i` 计数 | 1 / 1 / 1 / 1 | 0 / 0 / 0 / 0 |
| `.hero-inner` 首元素子节点 | `div.hero-topline` | `div.hero-grid` |
| `.hero span` 文本含「AICOGLAB // 个人站」「Build. Share. Compound.」「INK & CIRCUIT」 | 是 | 否（`.hero` 文本亦无前两项） |
| `#products .section-head > p` 计数 | 1 | 0 |
| `#products .section-head` = kicker + h2；computed `border-bottom-width` / `margin-bottom` | 存在；1px solid；36px(desktop)/26px(mobile) | 保留不变（1px solid；>0） |
| `.about-by` 计数；`.about-statement` 末子元素 | 1；`p.about-by` | 0；`blockquote` |
| `#about dl` / `#about dt` / `dl.about-facts` 计数 | 1 / 4 / 1 | 0 / 0 / 0 |
| `#about .about-copy > p` 计数 | 3（lead + 两段正文） | 3（lead + 两段正文，全部可见） |
| `.newsletter-meta` 计数；`.about-newsletter` 子元素 | 1；`p, h3, p, button, div` | 0；`p, h3, p, button`（禁用按钮「订阅即将开放」保留且 `disabled`） |
| 横向滚动（desktop 1440 / mobile 390） | `scrollWidth <= innerWidth`（T-09a 预绿） | `scrollWidth <= innerWidth`；eyebrow/h1/lead/按钮组/readout boundingBox 非空且 >0；hero-grid padding-top = 52px / 30px |

## 测试与验证

| 命令（本会话经 `cmd /c` 执行） | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `pnpm test tests/e2e/home-removal.spec.ts`（删除前，红） | TDD 红：确认 5 处元素仍在 DOM | **失败（按预期红）** | `10 failed, 2 passed (1.2m)`；T-08、T-10、T-11、T-12、T-13 在 desktop + mobile 均失败，典型：`locator('.newsletter-meta') Expected: 0 Received: 1`、`.hero-topline` 计数 1、`#products .section-head > p` 计数 1、`.about-by` 计数 1、`dl.about-facts` 计数 1；T-09a 两 project 通过（删除前布局正常，作为删除后回归守护） |
| `pnpm test tests/e2e/home-removal.spec.ts tests/e2e/harness.spec.ts`（删除后，绿） | TDD 绿 + harness 回归（含 `.hero-topline`→`.hero-grid` 改写） | **通过，退出码 0** | `22 passed (41.0s)`（home-removal 12 + harness 10） |
| `pnpm test`（全量） | 全部自动化（harness + theme + cross-page + home-removal） | **通过，退出码 0** | `57 passed, 1 skipped (1.2m)`；skipped = T-06 在 desktop project（按视口设计跳过） |
| `pnpm typecheck` | 类型检查 | **通过，退出码 0** | `0 errors / 0 warnings / 5 hints`（hints 均为既有，非本任务引入） |
| `pnpm build` | 构建回归（AC-024 链路） | **通过，退出码 0** | web（Astro）+ cms（Next）构建完成 |
| `git diff -- apps/web/src/pages/index.astro` | 确认仅 5 处删除 | 通过 | 4 个 hunk、14 行纯删除，无新增/修改行 |
| `git diff -- apps/web/src/components/SiteFooter.astro` | AC-014 零 diff | 通过 | 0 行 |
| `git diff -- apps/web/src/styles/style-07b.css` | 本任务未改 CSS | 通过 | 0 行 |
| 端口检查 `netstat -ano \| findstr "LISTENING" \| findstr ":4399 :3199"` | 无残留服务（R-003/R-010） | 通过 | 无 LISTENING 输出 |

- **先失败后通过证据（红→绿）**：
  - 红：上述 `10 failed, 2 passed`（T-08/T-10/T-11/T-12/T-13 × 双视口均因元素仍在 DOM 失败；T-09a 为布局不变量，删除前即绿，如实标注）。
  - 绿：删除 5 处标记后 `home-removal.spec.ts` 全绿（12 passed）；随后全量 `pnpm test` 57 passed。
- **浏览器验证**：真实 Chromium（Playwright，desktop 1440×900 / mobile 390×844）在构建产物环境（stub CMS + `dist/server/entry.mjs`，端口 4399/3199）完成 DOM 计数/文本缺席/computed style/boundingBox 断言。
- **未执行或不存在的检查及原因**：
  - 人工双视口目视（T-09b / T-006 §7.1）与截图对比未执行：T-006 人工收尾已按 `STATUS.md` 流程豁免记录留待用户验收目视；implementer 可写范围不含截图文件，未向 `05-delivery/` 写截图。
  - `pnpm dev` 未启动（避免占用 4321/嵌入式 PostgreSQL；AC 硬判据以构建产物环境自动化为准，R-004）。
  - 空态分支走查（§7.6，非 AC 硬判据）未执行：被删元素为静态标记，与数据分支无关（api-contract §1 / data-model §1），留待用户验收抽查。

## 与设计/计划的偏差

1. **T-10 静态断言移交 T-004**：按 tasks.md T-003「二选一」约定，未在本任务 `home-removal.spec.ts` 中写 CSS 静态保留断言（仅在文件头注释说明），由 T-004 `source-contract.spec.ts` 承担；不构成覆盖缺口。
2. **T-08 文本缺席断言作用域收窄**：因 hero 融合 SVG 文本 `INK & CIRCUIT // 2026` 与 header brand 文本 `Build. Share. Compound.` 含相同子串，采用 `.hero span` 精确文本集合 + `.hero` 文本断言组合；仍覆盖三段装饰文案缺席，且避免误伤保留内容。
3. **harness.spec.ts 基线断言更新**：`.hero-topline` 计数 1 → `.hero-grid` 计数 1（任务卡/T-001 报告已预期）。
4. 无其它偏离；未改任何 CSS、其它页面、受保护文件、需求/设计/计划文档。

## 已知限制、风险与后续建议

- **死 CSS 规则仍在**：`.hero-topline*`、`.about-by`、`.about-facts*`、`.newsletter-meta`、`.home-newsletter*` 等规则尚未清理（任务边界），由 T-004 按 architecture §6.1 清单删除并加静态断言；T-004 需保留共享规则 `.section-head > p`（产品详情页仍使用，AC-015）与 extra 暗色分组其余选择器。
- **T-003 未改 extra 主题区行号，但 T-002 已使 extra.css 行号位移**：T-004 须按选择器定位删规则，勿按原行号盲删。
- **目视类 AC（AC-009 视觉对比、AC-011/012/013 无空洞失衡）**：自动化仅做量化代理（无横向滚动、关键元素 boundingBox 非零、hero-grid padding 保留、容器末子元素/子元素结构），最终以用户验收目视/截图对比为准（T-006 §7.1 已豁免留待 UAT）。
- **跨页共享规则未在本任务回归**：产品详情页 `.section-head > p` 仍由 T-001 冒烟（`.product-features .section-head > p` 含夹具产品名，本次全量 `pnpm test` 中仍绿）覆盖；完整跨页断言（T-14b/T-15/T-16/T-22）由 T-005 补齐。
- 后续建议：T-004 清理死规则后重点复跑 `home-removal.spec.ts`（重点 T-10~T-13 的计算样式/结构断言）与产品详情页冒烟，确保共享规则未被误删。

## 待确认问题

- 无阻塞问题。供主代理/verifier 知悉：
  1. T-09a 在删除前即绿（布局不变量守护），红→绿证据来自 T-08/T-10~T-13；未伪造红。
  2. 人工目视/截图（T-09b、§7.1）按 T-006 豁免留待用户验收；如需在 verifier 阶段补拍可由 verifier 在 `05-delivery/` 内追加。
  3. `04-plan/tasks.md` 状态列与 `STATUS.md` 由 delivery-lead 维护，本任务未改。

## DoD 自查

- [x] 测试 T-08~T-13、T-09a 已编写；除 T-09a（删除前布局不变量，已如实说明）外均先红后绿；全量 `pnpm test` 绿（`57 passed, 1 skipped`）。
- [x] `pnpm typecheck`、`pnpm build` 退出码 0；`index.astro` 除 5 处标记删除外零 diff（-14 行纯删除）；`SiteFooter.astro` 零 diff；两 CSS 零 diff。
- [x] 已写 `05-delivery/T-003-impl.md`（含删除前后 DOM 摘要）。
- [ ] 人工双视口目视/截图（T-09b、T-006 §7.1）——未执行（T-006 人工项已豁免，留待用户验收）。
- [ ] verifier 统一验证通过（本任务随 T-002~T-005 合并实现后一次性验证，待 `verifier` 执行）。
