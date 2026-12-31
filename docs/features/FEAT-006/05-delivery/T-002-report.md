# T-002 交付报告：/works 作品展示页（SSG + 排序 + 外链 + 空态 + SEO）

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-002（规模 M，依赖 T-001 已完成）
- 覆盖 AC：**AC-002（/works 作品展示页）**
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2/§3.2/§4 T-002/§5、`03-design/details.md` §1.2/§3.1/§3.2/§4.3/§5/§6（ADR-3/4/5）、`02-prototype/{flow,interaction-spec,design-notes}.md`（§2 `/works`）、`prototypes/FEAT-006/{views-site.js,styles.css}`、`00-intake/intake-sheet.md` AC-002

---

## 1. 实现摘要

### 1.1 `apps/web/src/lib/cms.ts`
- 新增导出 `compareWorks(a, b)`（作品排序比较器，details §1.2 / ADR-3）：
  1. `sortOrder` 数值升序；`null/undefined/NaN` 视为 `+∞`（排在有值者之后）；
  2. 同值/同空按 `publishedAt` ISO 字符串倒序，缺失视为最旧；
  3. 仍相同按 `slug` 字典序（保证确定性）。
- 新增 `fetchPublishedWorks(limit = 100)`（由 `fetchPublishedProducts` 改名）：查询参数与原先一致（`where[_status][equals]=published`、`sort=-publishedAt`、`limit`、`depth=1`、`locale=zh`、超时 2000ms）；CMS 结果与 snapshot 回退（`content.snapshot.json` 的 `products` 键**不改名**，ADR-5）均先过滤 `_status === 'published' || undefined`，再经 `compareWorks` 排序（并按 `limit` 截断）。
- **向后兼容取舍（偏差说明）**：按任务约束“T-002 不得破坏既有的 `typecheck`/`build`”，保留 `export const fetchPublishedProducts = fetchPublishedWorks` 别名（非 `@deprecated` JSDoc，避免 `astro check` 在旧调用点产生提示噪音）。现有 `pages/index.astro`、`pages/products/index.astro`、`pages/products/[slug].astro` 保持零改动，由 T-003（首页）/T-005（products 重定向 stub）迁移到 `fetchPublishedWorks`。别名行为与 `fetchPublishedWorks` 完全一致（含排序）。
- **`fetchProductForBuild` 保留未删**：details §1.2 计划删除，但任务约束明确“被 `products/[slug].astro` 引用（T-005 才替换该页），不要删除或破坏引用”；实际全仓 `git grep` 无任何消费方，保留不影响编译/构建，T-005 替换 products 页时可一并清理。

### 1.2 新组件 `apps/web/src/components/WorkCard.astro`（/works 与 T-003 首页复用）
- Props：`{ work: ProductSummary; index: number }`。
- 语义 `article.work-card`；要素对照 details §3.2 / interaction-spec §2：
  - 封面区：`coverUrl` 有值 → `<img class="work-cover-img" loading="lazy" alt={coverAlt || name}>`；无值 → `.work-cover-placeholder`（`role="img"` + `aria-label="占位画（无封面）：{name}"`，复用 `/assets/ink-mountain.svg` + `/assets/circuit-grid.svg`，不引远程图）。
  - `W-{pad(index+1)}` 序号（`.work-code`）、`time[datetime]` 发布时间（`.work-date`，文本 `formatDateCompact`）、作品名 `h3` + 副行首个标签 `small`、简介 `.work-summary`（**CMS 实际 `summary`**，空则「作品简介即将补充。」）、标签 chips `.work-tags span`。
  - 底部 `.work-foot`：注记「外部子站 · 新窗口」 + 外链 **「访问作品 ↗」**：`a.work-link` `href={linkUrl}` `target="_blank"` `rel="noopener noreferrer"`。
  - 防御：`resolveWorkLink` 校验 `new URL` 解析成功、协议 ∈ {http:, https:} 且含 hostname；缺失/非法（历史脏数据）时渲染 `<button type="button" class="btn btn-green work-link is-disabled" aria-disabled="true" disabled>` 占位，不出死链（A-2；正常数据不触发）。

### 1.3 新页面 `apps/web/src/pages/works/index.astro`（SSG）
- 默认 prerender（未设 `prerender=false`）；`await fetchPublishedWorks()`；构建产物含 `/works/index.html`（见 §3.3）。
- BaseLayout：`title="作品 — 作品索引 | AICOGLAB"`、description 作品口径、`canonical="https://aicoglab.com/works"`、`bodyClass="page-works"`；og:type 沿用默认 `website`。
- 页头沿用 `.page-head/.page-topline/.page-head-grid/.hero-readout` 版式：`WORKS // nn`、kicker/eyebrow `WORKS / 作品索引`、readout `WORKS/PAGES=SSG/LOCAL=100%/UPDATED`（UPDATED 取作品最新 `publishedAt`）。
- 作品网格 `.work-grid` + `WorkCard`（3 列 / ≤960 2 列 / ≤760 1 列，沿用既有断点）。
- 空态 `empty-panel`：「还没有已发布作品」+ 说明（后台发布后重新构建站点可见）+ 动作「前往作品管理」（`adminHref`）/「回到首页」+ 复用 ink-mountain/circuit-grid 插画。
- SSG 无运行期加载态（原型骨架仅演示设施，按 details §3.1 不实现）。
- 页脚暂时沿用现有 `SiteFooter products={footerLinks}`（`{name, slug}` 传参），不改页脚组件（T-003 范围）；页头 `SiteHeader` 同样保持现状（T-003 改导航）。

### 1.4 样式 `apps/web/src/styles/style-07b-extra.css`
- 文件末尾追加 `.work-grid` / `.work-card` / `.work-cover*` / `.work-body` / `.work-top` / `.work-code` / `.work-date` / `.work-summary` / `.work-tags` / `.work-foot` / `.work-ext-note` / `.work-link` 组件级段；沿用 07B token（`--line/--surface/--green/--stage-*` 等）、product-card 同款边框/圆角/hover 语言，以及 `html[data-theme="dark"]` 覆写（`.work-card:hover` 阴影、`.work-tags span` 边框/文字）、`@media (hover: none)` 与 ≤960/≤760 响应式。
- **未改未删** 任何既有 `.product-*` 规则（source-contract 静态契约保留）。

---

## 2. 变更文件清单

| 类型 | 文件 |
|---|---|
| 新增 | `apps/web/src/components/WorkCard.astro` |
| 新增 | `apps/web/src/pages/works/index.astro` |
| 修改 | `apps/web/src/lib/cms.ts`（`fetchPublishedWorks` + `compareWorks` + 兼容别名） |
| 修改 | `apps/web/src/styles/style-07b-extra.css`（末尾追加 work-card 段） |
| 修改（夹具） | `tests/fixtures/cms/products.json`（两条补 `linkUrl`/`sortOrder`；新增 2 条已发布空排序行；新增 1 条 `_status:"draft"` 草稿） |
| 新增（测试） | `tests/e2e/works.spec.ts`（AC-002，6 用例 × 双 project） |
| 修改（测试适配） | `tests/e2e/cross-page.spec.ts`（仅 T-15 的 `/products` 行计数按“已发布夹具”过滤 + `FixtureProduct._status?`，见 §4 偏差） |
| 新增 | `docs/features/FEAT-006/05-delivery/T-002-report.md`（本报告） |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`、`apps/cms/**`、`packages/shared/**`、`deploy/**`、`SiteHeader/SiteFooter`、`pages/index.astro`、`pages/products/*`、`pages/blog/*`（T-003～T-006 范围）；未新增 npm 依赖/端点/权限模型；未暂存既有无关改动（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005` 等）与 `.output`/`.pgdata`/`.env`/`content.snapshot.json`。

---

## 3. TDD 红 → 绿与自查证据

### 3.1 夹具设计（`tests/fixtures/cms/products.json`）
| slug | 名称 | `_status` | `sortOrder` | `publishedAt` | 作用 |
|---|---|---|---|---|---|
| `codepath` | 码径 CodePath | published | 5 | 2026-11-15 | sortOrder 最小 → 第 1 |
| `inknote` | 墨记 InkNote | published | 10 | 2026-12-01 | sortOrder 次小 → 第 2（发布时间更新但排序靠后，证明 sortOrder 优先） |
| `stillnote` | 蒸馏记 Stillnote | published | null | 2026-12-10 | 空排序，按发布时间倒序 → 第 3 |
| `trailog` | 山径 Trailog | published | null | 2026-10-01 | 空排序 → 第 4 |
| `draftwork` | 草稿作品 Draftwork | **draft** | 1 | 2026-12-20 | 若未过滤会排第一 → 断言不出现 |

- `linkUrl` 使用保留域 `https://example.invalid/<slug>`（https 合法、防误达）；`coverUrl` 为 `null`（走占位画）。
- 期望 `/works` 顺序：`codepath → inknote → stillnote → trailog`（4 张卡片，草稿不出现）。

### 3.2 红（实现前）
命令：
```
pnpm exec playwright test --config tests/playwright.config.ts works.spec.ts --project=desktop --reporter=line
```
结果：**5 failed / 1 passed**。
- 失败原因（预期）：`/works` 路由尚未实现 → `page.goto('/works')` 返回 **404**（`Expected: 200 / Received: 404`），卡片计数为 0 等；5 条页面用例均因 404 失败。
- 通过：1 条夹具前提用例（纯读 fixtures，验证排序/草稿/链接夹具满足断言前提）。

### 3.3 绿（实现后）
| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.config.ts works.spec.ts harness.spec.ts --reporter=line` | **22 passed (30.3s)**（11 用例 × desktop/mobile；works.spec 6 + harness.spec 5） |
| `pnpm exec playwright test --config tests/playwright.config.ts cross-page.spec.ts -g "T-15" --reporter=line` | **2 passed (19.0s)**（验证夹具新增行后既有 `/products` 计数适配有效） |
| `pnpm typecheck` | **0 errors**（`astro check` 27 files；5 hints 均为既有：site.js×4、products/[slug].astro×1，无本次新增） |
| `pnpm build` | **成功**（`@site/web` + `@site/cms`；`prerendering static routes` 含 `/works/index.html`） |
| 空态静态构建核验（`$env:CMS_INTERNAL_URL='http://127.0.0.1:1'; pnpm --filter @site/web build`，CMS 不可达且无快照 → `works` 返回空数组） | 产物 `apps/web/dist/client/works/index.html` 含 `还没有已发布作品`、`前往作品管理`、`回到首页`、`empty-art`（4 项匹配均为 `True`） |

`works.spec.ts` 覆盖点（双视口 desktop 1440 / mobile 390 均执行）：
1. 夹具前提（已发布 ≥4、不同 sortOrder 值、空 sortOrder 对、含草稿、linkUrl 合法）；
2. `/works` 200 + `main#main.works-page` + `body.page-works` + 页头（`WORKS // 04`、kicker `WORKS / 作品索引`、readout 四标签）+ SEO（title 精确 `作品 — 作品索引 | AICOGLAB`、canonical `https://aicoglab.com/works`、description 含「作品」不含「产品」、og:type `website`）；
3. 卡片数 = 已发布夹具数（4）；草稿名称与链接不出现在页面；
4. 排序：逐卡 `h3` 匹配期望顺序（`codepath → inknote → stillnote → trailog`），并显式断言关键相对顺序；
5. 每卡要素：`W-01..W-04`、`time[datetime=publishedAt]` 非空、`h3` 名称 + `small` 首标签、`.work-summary` = CMS summary、标签 chips 数量/文本、占位画 `role="img"` + `aria-label` 含「占位画（无封面）」+ 两个 SVG 同源资源、注记「外部子站 · 新窗口」、`a.work-link` 的 `href`=linkUrl / `target=_blank` / `rel` 含 `noopener`+`noreferrer` / 不含 `aria-disabled`；
6. 加载 `/works` 0 pageerror、0 console.error、`documentElement.scrollWidth <= window.innerWidth`（1440 与 390）。

---

## 4. 偏差、范围与未覆盖项

- **偏差 1（cms.ts 兼容别名）**：未直接给旧调用点全量改名，保留 `fetchPublishedProducts = fetchPublishedWorks` 别名（任务允许的两种做法之一）。旧 `/products` 列表与首页作品区因此同步采用作品排序顺序（行为增强，无破坏）；T-003/T-005 迁移调用点后可删除别名。
- **偏差 2（`fetchProductForBuild` 保留）**：details §1.2 要求删除，但任务约束要求 T-002 不删除/不破坏引用，本任务保留未改（实际当前无消费方），移交 T-005 替换 products 页时清理。
- **偏差 3（`cross-page.spec.ts` 最小适配）**：夹具新增草稿行使既有 T-15 `.products-index .product-row` 计数（原 `fixtureProducts.length`）与前台只渲染已发布作品不一致；仅将计数改为按 `_status !== 'draft'` 过滤的已发布夹具数并补 `_status?` 字段声明。**未做** T-003/T-005 的断言迁移（`/products`→`/works`、页脚遍历等仍留 T-003/T-005）。
- **偏差 4（`harness.spec.ts` 未改写）**：details §4.3 将「产品详情页 200」改写为 `/works 200` 属 T-003/T-005 的断言迁移（T-002 不替换 products 页，旧详情页仍存在）；本任务仅运行确认其保持绿色（5 用例 × 双 project 通过）。
- **未自动化（明确人工验证步骤）：空态**。现有 E2E harness（`tests/helpers/serve.mjs` + `cms-stub.mjs`）恒返回夹具数据，`/works` 为 SSG，无法在不改变 stub 行为（影响其它用例）的前提下制造“无已发布作品”的构建输入。人工步骤（供验收清单）：
  1. 确保本地无 CMS 可达且无 `apps/web/src/data/content.snapshot.json`（或临时将快照内 `products` 置空），执行 `pnpm --filter @site/web build`（可设 `CMS_INTERNAL_URL=http://127.0.0.1:1` 强制走回退空数组）；或本地 `pnpm dev` 在 CMS 无已发布作品时访问 `/works`；
  2. 访问构建/启动后的 `/works`，确认页头 `WORKS // 00`、`UPDATED —`，空态面板显示「还没有已发布作品」+ 说明文字 + 「前往作品管理」（`/admin` 或 `PUBLIC_CMS_URL/admin`）+「回到首页」（`/`）+ 水墨山形/电路网格插画；
  3. 在后台发布一条作品并重新构建后刷新 `/works`，确认空态消失、卡片渲染（SSG 需重新构建，符合 AC-002/details R-6 口径）。
  - 本次已用静态构建产物核验（见 §3.3 最后一行，4 项内容匹配）；浏览器层空态视觉/可点击性待人工/验收确认。
- **未做（按范围留给后续任务）**：首页 `#works` 与可见文案/导航/页脚「作品」口径、`/about`、`/blog` 标签去重、`/products*` 重定向、nginx/deploy、`/works` 的暗色逐页截图与对比度实测（暗色覆写已按现有 `html[data-theme="dark"]` 模式追加，双视口无横向溢出已自动化；T-006 收尾做暗色冒烟与全量回归）。
- **未运行全量回归**：按测试纪律只跑受影响 spec（works/harness + cross-page T-15），全量 `pnpm test`/`pnpm test:admin` 留 T-006 一次执行。
- **linkUrl 脏数据防御未自动化**：正常夹具均合法，`aria-disabled` 占位按钮分支为防御性实现（A-2，正常数据不触发），源码级可见，未单列夹具行（避免在 `/works` 页面出现不可点击卡片干扰 AC-002 断言）。

---

## 5. 提交、推送与 CI

- 代码/测试/夹具提交：`99c553c`（`feat(FEAT-006): add /works works showcase page with sorting and external links [T-002]`，7 文件：`WorkCard.astro`、`works/index.astro`、`cms.ts`、`style-07b-extra.css`、`tests/fixtures/cms/products.json`、`tests/e2e/works.spec.ts`、`tests/e2e/cross-page.spec.ts`）。
- 报告提交：`be94381`（`docs(FEAT-006): add T-002 delivery report [T-002]`）。
- CI 状态回填提交：`docs(FEAT-006): backfill T-002 push and CI status [T-002]`（本段所在提交，见 `git log -1`）。
- 推送状态：**已推送 `main`**（`git push origin main` 输出 `e569ca3..be94381  main -> main`；回填提交同样推送）。
- CI 状态（push 后单次 `gh run list --branch main --limit 3`，**未轮询等待**，查询时刻 run 仍在排队）：
  - `CI` run `52932920213`：`queued`（提交 `be94381`，2026-12-31T08:38:52Z 触发）→ https://github.com/TSamSun/Monorepo/actions/runs/52932920213
  - `Build & Deploy` run `52932920215`：`waiting`（同提交）→ https://github.com/TSamSun/Monorepo/actions/runs/52932920215
  - 列表同时可见上一条历史 run `CI` `52931224689`（T-001 backfill 提交 `e569ca3`）`completed / failure`（8s，与 STATUS 记录的历史 GitHub 计费/额度阻塞一致，非本次代码失败）。
  - 随后单次 `gh run list --branch main --limit 2` 显示上述两个 run 已 `completed / failure`（CI 9s、Build & Deploy 14s）；`gh run view 52932920213` 确认**未启动任务**，注解为 GitHub 计费/额度阻塞：`The job was not started because recent account payments have failed or your spending limit needs to be increased.`（`Typecheck & Build`、`Admin E2E (Playwright)` 两个 job 均同一原因）。**非本次代码/测试失败**；CI 回填结果如实记录，不改 CI、不强推，待 GitHub 计费恢复后由 lead 复核（与 STATUS 中 CI 阻塞记录一致）。
  - 本地已真实执行并通过：`pnpm typecheck`、`pnpm build`、目标 E2E（works + harness 22 passed、cross-page T-15 2 passed）。

---

## 6. 已知限制与后续建议

- `/works` 为 SSG：后台发布/修改作品后需重新构建站点才在前台可见（AC-002/details R-6 既定口径；空态说明与后台批量发布文案已同步该口径）。
- 页脚/页头/首页仍为旧「产品」口径（T-003 统一改版）；`fetchPublishedProducts` 别名待 T-003/T-005 清理；`fetchProductForBuild` 待 T-005 清理。
- 建议 T-003 复用 `WorkCard.astro` 时沿用 `work` + `index` 两 props（首页取排序后前 3 张），并由 T-003 迁移 `SiteFooter`（改为 `works?: { name; linkUrl }[]` 并在未传 props 时自取 `fetchPublishedWorks()`）。
- 建议 T-006 收尾补：`/works` 暗色模式冒烟（对照 `.work-card`/`.work-tags` 暗色覆写）、`works.spec` 纳入全量回归一次、人工走查空态与 navalism 真实卡片（CMS 实际 `summary`、linkUrl=`https://navalism.aicoglab.com/`）。
