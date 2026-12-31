# FEAT-006 技术细节（details.md · 留档）

- 配套核心方案：`plan.md`（用户只确认核心；本文件不要求逐项确认）
- 日期：2026-12-31 · 作者：architect
- 基线：`00-intake/intake-sheet.md`（AC-001～AC-007、Q-001～Q-008 已确认）、`02-prototype/{flow,interaction-spec,design-notes}.md`（已确认原型）、仓库代码只读核实（下文路径均为核实依据）。
- 编号约定：ADR-x 关键决策；Q-Dx 待上游拍板；A-x 实现期待验证假设。

---

## 1. 接口契约

### 1.1 对外 HTTP 接口

**无新增端点**。变化仅在 Payload 自动生成的 `products` REST 面（鉴权/访问控制沿用 `Products.ts` 现状：匿名只读已发布，登录可写）：

| 面 | 变化 |
|---|---|
| `GET /api/products`（及 `?draft=true`） | 文档新增 `linkUrl: string`（必填后）、`sortOrder: number \| null`；其余字段不变。旧字段（downloadUrl 等）继续返回 |
| `POST /api/products`、`PATCH /api/products/:id` | `linkUrl` 必填 + http/https 校验（§2.2）；不合法返回 Payload 标准 400 校验错误（`errors[]` 含字段名与消息）。**既有测试/脚本建数据必须补 linkUrl**（§5.2） |
| `GET /api/products/versions*`、`POST /api/products/versions/:id`（恢复） | 版本快照随字段自动包含 `linkUrl`/`sortOrder`（迁移已加版本列）；行为不变 |
| `GET /api/globals/site-settings` | 不变；`about` placement 渠道数据被 /about 页消费 |
| 批量发布（原生 PublishMany） | 行为不变；确认弹窗共用说明文案「产品页为构建时生成」→「作品页为构建时生成」（payload.config i18n） |

幂等/版本约定：迁移 up 幂等（回填带 `IS NULL` 守卫）；REST 契约向后兼容（只增字段不删字段）。

### 1.2 模块函数契约（apps/web/src/lib/cms.ts）

```
fetchPublishedWorks(limit = 100): Promise<ProductSummary[]>
```
- 由 `fetchPublishedProducts` 改名；查询参数不变（`where[_status][equals]=published`、`sort=-publishedAt`、`limit`、`depth=1`、`locale=zh`，超时 2000ms）。
- 返回前统一执行**作品排序比较器**（对 CMS 结果与 snapshot 回退结果同构）：
  1. `sortOrder` 数值升序；`null/undefined/NaN` 视为 `+∞`（排在有值者之后）；
  2. 同值（含同为空）按 `publishedAt` ISO 字符串倒序；`publishedAt` 缺失视为最旧；
  3. 仍相同按 `slug` 字典序（保证确定性）。
- 过滤 `_status === 'published' || undefined`（沿用现状）。
- 回退链：CMS 失败 → `content.snapshot.json` 的 `products`（键名不改）→ 空数组。
- **删除** `fetchProductForBuild`（详情页取消后无消费方；全仓 grep 确认仅 `products/[slug].astro` 使用）。
- `fetchPublishedPosts*`、`fetchSiteSettings`、`fetchPreviewPost` 不变。

`packages/shared`：`ProductSummary` 增 `linkUrl?: string | null`、`sortOrder?: number | null`（`ProductDetail` 继承）。类型名保留 Product*（与集合 slug `products` 一致；改名 Works* 会波及 cms/web/tests 多处且无收益）。

---

## 2. 数据模型

### 2.1 新增字段（collections/Products.ts，「作品信息」tab 内）

| 字段 | 类型 | 约束 | admin |
|---|---|---|---|
| `linkUrl` 作品链接 | `text` | `required: true`；自定义 `validate`（§2.2）；**非 localized** | description：「必填。前台『访问作品』直接使用该地址；允许子域名与外部链接，仅 http/https。」；位置建议紧随 summary 之后（原型字段顺序：名称/slug/简介/作品链接/排序/标签） |
| `sortOrder` 排序 | `number` | 可空、无默认值；Payload number 自带数字校验（本地源码核实 `payload/dist/fields/config/types.d.ts:379` NumberField，2026-12-31） | description：「值小者优先；留空按发布时间倒序（排在有排序值的作品之后）。」 |

旧字段全部保留不删（Q-001）；`downloadUrl`/`downloadLabel`/`pricingRef`/`features`/`screenshots`/`videoUrl` 的 admin.description 增补「旧字段（保留）：前台作品页不消费」口径，避免误导。`name` 标签「产品名称→作品名称」、`screenshots` 标签「产品截图→作品截图」（array labels.plural 同步）、tab「产品信息→作品信息」、集合 labels singular/plural「产品→作品」、admin.description「作品信息；作品页在构建时静态生成。」。access/hooks（slug 归一、publishedAt 自动补）/versions/drafts/enableQueryPresets 均不变。

### 2.2 linkUrl 校验规则（validate 实现要点）

- 空值：`required: true` 由 Payload 先行拦截（行内 `.field-error` + toast，沿用 edit.spec 既有断言机制）。
- 非空：`trim` 后 `new URL(value)` 解析；失败或 `protocol ∉ {http:, https:}` 或 hostname 为空 → 返回中文错误：
  - 解析失败/协议不符统一文案：`作品链接需以 http:// 或 https:// 开头，且为合法 URL（不允许 ftp、javascript 等协议）`。
- 接受子域名（`https://navalism.aicoglab.com/`）与任意外部域；不做可达性探测（构建期/保存期不发起外呼）。
- 负面用例：`ftp://x`、`javascript:alert(1)`、`navalism.aicoglab.com`（无协议）、`https://`（无主机）均拒绝；`http://localhost:3000` 合法（本地开发可用）。

### 2.3 数据库迁移与回滚

新增 `apps/cms/src/migrations/20261231_120000_feat006_works.ts` 并在 `index.ts` 注册（手写 SQL，沿用 `20261217_120000_product_download.ts` 惯例；该惯例无 drizzle .json 快照，仓库已有 3 个同款先例）。列名/表名依据现有迁移核实：主表 `products`、版本表 `_products_v`（版本列 `version_` 前缀）、number→`numeric`（先例 `site_settings_social_channels.sort_order numeric`，20261217_132620:20）。

**up 要点**（单事务 `db.execute(sql\`...\`)`）：
```sql
ALTER TABLE "products" ADD COLUMN "link_url" varchar;
ALTER TABLE "products" ADD COLUMN "sort_order" numeric;
ALTER TABLE "_products_v" ADD COLUMN "version_link_url" varchar;
ALTER TABLE "_products_v" ADD COLUMN "version_sort_order" numeric;
-- 回填：现有记录作品链接取 downloadUrl（navalism → https://navalism.aicoglab.com/）
UPDATE "products" SET "link_url" = "download_url"
  WHERE "link_url" IS NULL AND "download_url" IS NOT NULL;
UPDATE "_products_v" SET "version_link_url" = "version_download_url"
  WHERE "version_link_url" IS NULL AND "version_download_url" IS NOT NULL;
-- AC-003 可见文案：站点设置渠道描述（20261217_132620 种子的「获取产品更新与构建记录」）
UPDATE "site_settings_social_channels"
  SET "description" = replace("description", '产品更新', '作品更新')
  WHERE "description" LIKE '%产品更新%';
```
- 幂等性：ADD COLUMN 在已 push 过的本地库会报重复列——本地 dev 由 `push:true` 自动同步 schema，迁移主要面向生产（`push:false`，cms 容器启动自动 `payload migrate`，deploy/README.md:161）。若本地需演练 up，先对干净库执行（A-1：实现期在本地嵌入式 PG 验证 up/down 各一次并记录）。
- 回填范围：所有 `download_url` 非空记录（当前生产仅 navalism 一条已发布）；版本表同步回填保证版本历史/恢复一致。
- **down**：`ALTER TABLE ... DROP COLUMN` 四列 + 渠道描述 `replace('作品更新','产品更新')` 反向替换。回填数据随列删除丢失（不可逆，已接受：down 仅用于灾难回滚，回滚后旧代码不消费 linkUrl）。
- 无新表、无索引需求（排序在应用层；列表量级 ≤100）。`sort_order` 不加 NOT NULL/默认值（空值语义=按时间）。

### 2.4 类型再生与共享类型

- `pnpm generate:types`（根脚本）再生 `apps/cms/src/payload-types.ts`（Product 接口增 linkUrl/sortOrder；注释随 admin.description 更新）。
- `packages/shared/src/index.ts` 手工增补两字段（§1.2）。`pnpm typecheck` 全 workspace 把关。
- 无 importMap 再生需求（未新增后台组件）。

---

## 3. 前台实现细节（apps/web）

### 3.1 /works 作品展示页（AC-002，SSG）

- 新文件 `src/pages/works/index.astro`，默认 prerender（不设 `prerender=false`）；数据 `await fetchPublishedWorks()`。
- BaseLayout：`title="作品 — 作品索引 | AICOGLAB"`（实现期可按原型微调）、description 作品口径、`canonical="https://aicoglab.com/works"`、`bodyClass="page-works"`。
- 页头沿用 `.page-head/.page-topline/.page-head-grid/.hero-readout` 版式（`WORKS // nn`、readout `WORKS/PAGES=SSG/LOCAL/UPDATED`），kicker `WORKS / 作品索引`。
- 卡片网格：新组件 `WorkCard.astro`（§3.2），网格 3 列（≤960 2 列、≤760 1 列，沿用 `.product-grid` 断点值，新类名 `.work-grid`）。
- 空态：`empty-panel`「还没有已发布作品」+ 说明（后台发布后重新构建可见）+ 动作「前往作品管理」（adminHref）/「回到首页」；插画复用 ink-mountain/circuit-grid。**SSG 无运行期加载态**（原型骨架仅演示设施，不实现）。
- SEO：title/description/canonical 如上；og:type website；不输出旧 /products canonical。

### 3.2 WorkCard.astro（/works 与首页 #works 共用）

- 语义 `article.work-card`；要素（对照 interaction-spec §2）：
  - 封面区：`coverUrl` 有值 → `<img loading="lazy" alt={coverAlt || name}>`；无值 → 占位组合（`/assets/ink-mountain.svg` + `/assets/circuit-grid.svg`，新类 `.work-cover-placeholder`，`role="img"` + aria-label「占位画（无封面）」）。不引远程图（夹具 coverUrl 均为空，保 E2E 同源断言）。
  - `W-{pad(index+1)}` 序号、`time[datetime]` 发布时间、作品名（副行首个标签）、简介（**CMS 实际 summary**，空则「作品简介即将补充。」）、标签 chips。
  - 底部注记「外部子站 · 新窗口」+ 动作链接 **「访问作品 ↗」**：`href={linkUrl}` `target="_blank"` `rel="noopener noreferrer"`。
- 防御：`linkUrl` 缺失/非法（历史脏数据）时渲染 `aria-disabled` 占位按钮而非死链（A-2：正常数据不触发；回填后navalism 必有值）。
- 样式：`style-07b-extra.css` 追加 `.work-card` 段，沿用 product-card 的边框/圆角/hover 语言与既有 token；暗色覆写按 `html[data-theme="dark"]` 既有模式追加。**不改不删**既有 `.product-*` 规则（source-contract 保留契约）。

### 3.3 /about 独立关于页（AC-005，SSR 推荐）

- 新文件 `src/pages/about.astro`，`export const prerender = false` + `Cache-Control: no-store`（与首页/博客一致）。
- 数据：`fetchSiteSettings()`（已有 snapshot/默认回退）→ `getChannelsForPlacement(settings,'about')` → `splitSocialChannels`；复用 `QrThumb`/`SocialLinkList`/`channelQrTitle`/`channelQrDescription`（现首页 #about 同款组件整段迁移）。
- 内容（迁移自首页 #about，文案按原型）：
  - 页头 `ABOUT // AICOGLAB`；
  - 理念引言 blockquote「科技能让你造出东西，人文精神能确保你的内核是稳定的。」（`.about-statement`，kicker 改 `ABOUT // AICOGLAB` 或保留 `03 // ABOUT` 由实现期按原型定，E2E 只断言引言文本）；
  - 站点简介 `.about-copy`：about-lead「左手人文，右手科技。」+ 两段（「记录**作品**构建、工程实践与设计思考」）+ 四条原则（本地优先/静态优先/不追踪/Payload 管理，原型 §3 口径）；
  - 关注渠道：QR 渠道 + 更多渠道；**未配置（两组均空）时整个渠道区块不渲染**；
  - **不含 NEWSLETTER**（全站订阅占位仅 /blog 侧栏一处）。
- BaseLayout：`canonical="https://aicoglab.com/about"`、title/description 关于口径。
- 导航高亮：SiteHeader `isActive('/about')` 命中（§3.5）。
- Nginx：SSR 正则 `^/(blog|posts|search|preview)(/|$)` → `^/(blog|posts|search|preview|about)(/|$)`（deploy/nginx/nginx.conf:143）。
- 首页：整段删除 `<section class="about" id="about">`（index.astro:292–345）及其数据准备（aboutChannels 等）；首页不再出现理念引言/订阅占位/渠道。

### 3.4 首页改版（AC-003/AC-005）

- Hero 主按钮：`查看产品 ↓ /products` → `查看作品 ↓ /works`（index.astro:75）。
- readout：`PRODUCTS` → `WORKS`，计数 = works.length（:79）。
- 作品区：`<section id="products">` → `<section id="works">`；kicker `01 // PRODUCTS` → `01 // WORKS`；h2「把想法，做成作品」保留；卡片改用 WorkCard 前 3 张（外链直达作品，AC-003 允许「/works 或作品链接」）；空态文案「还没有已发布作品」+「查看作品索引 →/works」。
- meta description「记录产品构建」→「记录作品构建」（:60）。
- `#writing` 区不动；ticker 不动（CR-001 方案 A 例外保留）。
- 页脚传参：`<SiteFooter works={works.map(w => ({ name: w.name, linkUrl: w.linkUrl }))} />`。

### 3.5 SiteHeader / SiteFooter（AC-003）

- SiteHeader navItems：`{ href:'/works', label:'作品', code:'02' }`、`{ href:'/about', label:'关于', code:'04' }`；删除 `isActive` 中 `if (href === '/#about') return false` 特判（通用 `pathname === href || startsWith(href + '/')` 即可正确高亮 /works 与 /about；`/blog/<slug>` 仍归「文章」）。桌面+移动同一 navItems 渲染，自动同步。
- SiteFooter：
  - Props 改为 `works?: { name: string; linkUrl?: string | null }[]`；**未传 props 时组件内 `await fetchPublishedWorks()` 自取**（Astro 组件 frontmatter 支持 async；SSR/SSG 均可），保证全站页脚作品列一致（原型口径）；首页//works 显式传参避免重复请求。
  - SITEMAP：`作品→/works`、`关于→/about`（替换 /products 与 /#about）。
  - 作品列：标题 `WORKS / 作品`；前 3 个作品名 → `href={linkUrl}` `target="_blank"` `rel="noopener noreferrer"`（文案「{name} ↗」）；无作品兜底「作品索引 ↗ →/works」；有作品时尾行「全部作品 ↗ →/works」。linkUrl 缺失的条目降级为 /works 内链（防御，同 §3.2）。
  - `.footer-note`/备案/版记**原样保留**（cross-page T-14b 契约）。

### 3.6 /blog 标签去重（AC-006）与 site.js

- `blog/index.astro`：删除右侧栏第一个 `.aside-block`（TAGS / 标签 + `.tag-cloud` + `data-blog-filter-link`，:180–195）；保留 STATUS（含「标签数量」统计行，数据仍由 tags 派生）与 NEWSLETTER；NEWSLETTER 文案「产品更新、构建日志」→「作品更新、构建日志」；meta description「产品构建」→「作品构建」（:43）。左侧 `.blog-filters` 与 `data-blog-status`/`data-blog-list` 不动。
- `site.js`：删除「侧栏标签点击筛选」段（:293–307，`[data-blog-filter-link]` 监听）；保留「博客列表按标签筛选」段（:267–291）。搜索空态文案 :73「文章列表与产品索引」→「文章列表与作品索引」。其余段不动。
- 无残留报错：删除段为独立 forEach，无跨段引用（已核实 `blogFilterBtns` 仅被删除段引用，主筛选段自闭合）。

### 3.7 旧路径重定向（AC-004）与部署

**Astro 侧（dev/E2E/node 运行时）**：
- `pages/products/index.astro` 与 `pages/products/[slug].astro` 整页替换为 stub：frontmatter `export const prerender = false` + `return Astro.redirect('/works', 301)`；`[slug].astro` **不需要 getStaticPaths**（SSR 路由任意 slug 命中）。模板不留任何旧渲染。
- 行为依据：`output:'static'` + node adapter 下按页 SSR 已是仓库现状（首页/博客同款）；SSR 页 `Astro.redirect` 返回真实 HTTP 301 + Location。E2E harness 经 `dist/server/entry.mjs` 服务（tests/helpers/serve.mjs:121），同样命中 stub。
- 不用 config `redirects` 的原因（Context7 官方文档核实，2026-12-31）：
  1. 动态路由重定向要求新旧路由**参数一致**（`/blog/[...slug]`→`/articles/[...slug]` 合法；`/products/[slug]`→`/works` 不合法）；
  2. 静态构建对 redirect 输出 meta-refresh HTML（无 HTTP 状态码），不利于 SEO 且与 AC「301」期望有差距；
  3. 来源：https://docs.astro.build/en/reference/configuration-reference/#redirects 、https://docs.astro.build/en/guides/routing/#configured-redirects （经 Context7 `/withastro/docs` 检索，访问 2026-12-31）。

**Nginx 侧（生产真 301，兜底任意 slug）**：在 HTTPS 主站 server 内（`location = /index.html` 之后）新增：
```nginx
# FEAT-006 AC-004：旧产品路径（含任意 slug）永久重定向到作品页
location ~ ^/products(/|$) {
  return 301 /works;
}
```
- 正则 location 优先于前缀 `location /`（try_files），与既有 `^/(blog|posts|search|preview|about)(/|$)` 无交集；`/products`、`/products/`、`/products/<任意 slug>`（含已删除/未知 slug）全部 301，不出现 404。
- 生产请求链：nginx 301 先于 node stub 命中；stub 作为非 nginx 环境（dev/E2E/直连 node）的等价保障。
- **已知限制**（如实记录）：若仅以纯静态文件服务 dist（无 nginx 也无 node），SSR stub 不存在于静态产物，/products 会 404——该托管形态不在本项目部署链路内（deploy 恒有 nginx + web 容器）。

**deploy.sh**：
- 健康检查 `wait_for "/products" "PRODUCTS" "产品静态页"` → `wait_for "/works" "WORKS" "作品静态页"`（:355）；建议顺带新增 `wait_for "/about" "ABOUT" "关于页"`（T-005，小改）。
- 快照日志「产品 SSG…」→「作品 SSG…」（:292）；快照生成 node 脚本查询 `/api/products` **不变**（集合 slug 未改）。
- `apps/web/src/data/content.snapshot.json`：结构/键名不变；部署时由 deploy.sh 重新生成（含新字段）。

### 3.8 SEO / canonical 汇总

| 页面 | title/description | canonical |
|---|---|---|
| /works | 作品口径 | https://aicoglab.com/works |
| /about | 关于口径 | https://aicoglab.com/about |
| /products* | 无页面（301） | 无输出；搜索引擎经 301 收敛到 /works |
| 首页 | description 改「作品构建」 | 现状不变 |

---

## 4. 后台文案与测试影响清单

### 4.1 后台「产品→作品」文案改动点（逐文件，已 grep 核实）

| 文件 | 改动 |
|---|---|
| `collections/Products.ts` | labels singular/plural、admin.description、tab「产品信息→作品信息」、name「产品名称→作品名称」、screenshots「产品截图→作品截图」（含 array labels.plural）、downloadUrl description 口径、头部注释；新增 linkUrl/sortOrder |
| `components/AdminDashboard.tsx` | :237「产品总数→作品总数」、:469「文章 / 产品→文章 / 作品」 |
| `components/SavedViewsBar.tsx` | :160 集合标签「产品→作品」、:770「不影响任何文章/产品→…作品」 |
| `components/version-history-utils.ts` | :369「产品名称→作品名称」、:379「产品截图→作品截图」、:429 getCollectionLabel「产品→作品」；PRODUCT_FIELDS **增补** `{key:'linkUrl',label:'作品链接'}`、`{key:'sortOrder',label:'排序'}`（版本差异可见新字段） |
| `components/MediaDeleteConfirm.tsx` | :74 screenshots「产品截图→作品截图」、:80 products「产品→作品」 |
| `payload.config.ts` | :172 aboutToPublishSelection「产品页为构建时生成→作品页为构建时生成」；相关注释 |
| `components/ListPageHeader.tsx` / `StatusTabs.tsx` / `VersionHistoryEntry.tsx` / `VersionDiffModal.tsx` | 仅注释同步（CTA「新建作品」由 labels.singular 自动派生，ListPageHeader.tsx:46-59 已核实，无逻辑改动） |
| `payload-types.ts` | generate:types 再生 |
| `app/(payload)/custom.scss` | 无功能改动（选择器基于 slug `--products`，不变）；注释可选同步 |

### 4.2 受影响 admin E2E（tests/e2e-admin/，逐文件）

| spec | 影响与更新 |
|---|---|
| `edit.spec.ts` | tab 断言「产品信息」→「作品信息」；UI 建数据补 linkUrl；**新增** linkUrl 必填/协议负面用例（空/ftp:// → `.field-error` + toast + tab 错误计数，修正后可保存）与 sortOrder 数字用例 |
| `list-header-toolbar.spec.ts` | `PRODUCTS_DESC` 常量改新 description；标题「产品」→「作品」、CTA「新建产品」→「新建作品」；建数据补 linkUrl |
| `dashboard.spec.ts` | :93 实体名「作品」、:206「作品总数」；统计口径不变 |
| `navigation.spec.ts` / `sidebar.spec.ts` | 实体名「产品」→「作品」（nav id `nav-products` 不变） |
| `bulk-publish.spec.ts` | 弹窗说明「产品页为构建时生成…」→「作品页…」、Toast「已成功更新 1 个产品」→「…作品」、批量条断言同步；API 建数据补 linkUrl |
| `saved-views.spec.ts` | 删除确认「不影响任何文章/产品」→「…作品」；集合标签断言；API 建数据补 linkUrl |
| `version-history.spec.ts` | 字段差异标签「产品名称/产品截图」→「作品名称/作品截图」；差异字段表增 linkUrl/sortOrder 行断言；API 建数据补 linkUrl |
| `media-references.spec.ts` | 引用位置标签「产品/产品截图」→「作品/作品截图」；API 建数据补 linkUrl |
| `list-status.spec.ts` | 空态/标签文案随 labels 变「作品」；API 建数据补 linkUrl（数据标题中的「产品」字样属测试数据名，可保留或顺手改，不作断言依据） |
| `identity.spec.ts` / `tokens.spec.ts` | 仅页面路径描述性文案（products/create 路径不变）；tokens 用产品新建页断言标准表单——新必填字段不影响其样式断言，建数据处补 linkUrl |
| `regression.spec.ts` / `visual-pages.spec.ts` / `a11y-viewport.spec.ts` | grep 未命中 products/产品 断言，预期不受影响；T-006 全量兜底 |
| `README.md`（tests/e2e-admin/） | 约定描述同步（产品→作品、新字段、linkUrl 必填建数据约定） |

> **关键横切**：`linkUrl` 必填后，一切 `POST /api/products`（含 `?draft=true`）与 UI 新建必须携带合法 linkUrl，否则 400/校验失败。上表所有建数据用例在 T-001 内统一补齐（建议夹具值 `https://example.invalid/<slug>`，保留域防误达）。

### 4.3 受影响前台 E2E 与夹具（tests/e2e/、tests/fixtures/、tests/helpers/）

| 文件 | 影响与更新 |
|---|---|
| `fixtures/cms/products.json` | 两条夹具补 `linkUrl`（https 合法值）与 `sortOrder`（设不同值以测排序，如 10/20）；**新增 1 条 `_status:"draft"` 夹具**（测「未发布不出现」；cms.ts 客户端过滤，stub 无需改） |
| `helpers/cms-stub.mjs` | 无需改（忽略 sort/where[_status]，返回全量夹具；排序/过滤由被测代码承担） |
| `harness.spec.ts` | 「产品详情页 200」用例改写为「/works 200 且渲染夹具作品（SSG）」；首页基线断言保留 |
| `cross-page.spec.ts` | `detailPath`/`/products` 相关：T-14b 页脚遍历改 `['/','/works','/blog','/404','/about']`；T-15 首页 `#products→#works`、`#about` 断言改「首页 count 0 + /about count 1」、/products 段改 /works 结构断言；T-16 跨页导航 `/products→/works`；T-22 同源遍历改 `/` 与 `/works`（外链不点击不产生请求，同源断言仍成立） |
| `theme.spec.ts` | :220–221 跨页 `/products` → `/works` |
| `home-ticker.spec.ts` | :153 `#products .section-head h2` → `#works …`（其余 ticker 断言不动） |
| `home-removal.spec.ts` | T-10 `#products`→`#works`、kicker `01 // WORKS`；T-11/T-12/T-13 的 `#about` 内容断言**迁往 /about**（引言/about-copy 三段/NEWSLETTER 断言改为「首页 count 0」+「/about 保留」；T-13 订阅卡断言改为 /blog 侧栏唯一性）；「记录产品构建」文本断言改「作品构建」 |
| `source-contract.spec.ts` | **T-14a SiteFooter 零 diff 守卫退役**（FEAT-001 历史守卫，与本期已确认页脚改动必然冲突；注释注明被 FEAT-006 取代）；其余 CSS 保留/死选择器断言**全部保留不动**（本期不删 CSS，`.about-*`/`.product-*`/`.section-head > p` 规则仍在） |
| 新增 `works.spec.ts` | AC-002（§6） |
| 新增 `about.spec.ts` | AC-005（§6） |
| 新增 `blog-dedup.spec.ts` | AC-006（§6） |
| 新增 `redirects.spec.ts` | AC-004（§6） |
| 新增 `site-copy.spec.ts` | AC-003 前台文案/导航/页脚/搜索空态（§6） |

---

## 5. 测试策略（按 AC）

工具：Playwright 1.66.1（前台 `tests/playwright.config.ts`，stub CMS + 构建 + entry.mjs，desktop 1440 / mobile 390 双 project；后台 `tests/playwright.admin.config.ts`，真实本地 CMS）。命令：`pnpm test`、`pnpm test:admin`、`pnpm typecheck`、`pnpm build`、`pnpm generate:types`。纪律：每任务只跑受影响 spec；全量仅 T-006 一次；改动源码后禁用 `E2E_SKIP_BUILD`、先杀残留 4399 进程（R-010 既有约定）。

| AC | 层级 | 用例要点 | 边界/负面 |
|---|---|---|---|
| AC-001 | admin E2E（集成） | 列表标题/CTA「新建作品」、编辑 tab「作品信息」、字段标签「作品名称/作品链接/排序/作品截图」、Dashboard「作品总数」、保存视图/版本历史/媒体引用/批量发布文案；linkUrl 必填+协议校验、sortOrder 数字；保存草稿→发布链路；navalism 回填（本地以 API 建带 downloadUrl 记录→迁移/或直接断言生产验收步骤） | 空 linkUrl、`ftp://`、`javascript:`、无协议、`https://` 无主机 → 行内错误+toast+内容保留；sortOrder 非数字由 number 字段拦截；旧字段仍可编辑保存 |
| AC-002 | 前台 E2E | /works 200；卡片数=已发布夹具数；排序（sortOrder 升序、同值/空按 publishedAt 倒序——夹具构造同值与空值）；草稿不出现；每卡「访问作品 ↗」href=linkUrl + target=_blank + rel=noopener noreferrer；名称/简介/标签/时间要素；title/canonical | **空态人工验证**：本地 dev 无已发布作品（或快照为空）时 /works 显示「还没有已发布作品」+动作（stub 恒返回夹具，SSG 空态无法在现有 harness 自动化，列入 T-002 报告与验收清单）；linkUrl 缺失防御占位（A-2） |
| AC-003 | 前台 E2E + admin E2E | 导航四项 href/文案、/works 与 /about 高亮（桌面+移动，aria-current）；Hero「查看作品」→/works、readout WORKS、#works 卡片外链可达；页脚 SITEMAP/WORKS 列/全部作品↗/作品名外链属性；搜索弹窗文案「文章列表与作品索引」；`/,/works,/about,/blog` 可见文本无「产品」（文章正文内容除外，原型 §6-7 口径）；后台文案见 AC-001 | 移动视口汉堡开合后导航一致；页脚无作品时兜底「作品索引 ↗」 |
| AC-004 | 前台 E2E | `request.get('/products', {maxRedirects:0})` 与 `/products/<夹具 slug>`、`/products/<未知 slug>` → 301 + Location `/works`；`page.goto` 跟随最终 URL=/works 且卡片渲染、无 404 | 未知/已删除 slug 同样 301（SSR stub 无 getStaticPaths 限制）；生产 nginx 301 列入验收清单人工步骤（curl -I） |
| AC-005 | 前台 E2E | /about 200：引言 blockquote、简介（作品构建）、渠道（夹具 wechat QR + github 链接）渲染；导航「关于」高亮；首页 `#about` count 0、无引言/订阅/渠道文本；全站订阅占位仅 /blog 一处（遍历 /、/about、/works、/blog 断言「订阅即将开放」按钮计数）；canonical | 渠道未配置不渲染：夹具 site-settings 临时置空场景以**第二夹具变体或单测式断言**成本高——采用人工验证步骤（后台关闭 about placement 后刷新 /about）+ 代码条件渲染断言（源码级或 A-3 实现期评估 stub 变体开关）；实现期优先尝试 `E2E_ABOUT_EMPTY=1` stub 变体（若改动 ≤10 行则自动化，否则人工，T-003 内定夺并记录） |
| AC-006 | 前台 E2E | /blog 无 `.tag-cloud`/`[data-blog-filter-link]`（count 0）；`.aside-label` 恰为 STATUS+NEWSLETTER 两个；左侧筛选点击→列表过滤+is-active+aria-pressed+计数行+sr-only 播报；0 pageerror | 筛选无结果提示不回归；「全部」恢复 |
| AC-007 | 全量 | T-006 一次 `pnpm test` + `pnpm test:admin` + typecheck + build；暗色（theme.spec 既有 + 新页暗色冒烟）与 1440/390 无横向溢出（新 spec 内断言 scrollWidth ≤ innerWidth）；文章详情/预览/搜索/404 不回归（cross-page/harness 既有） | CI push 后查一次 `gh run list --branch main --limit 3` 记录链接，不轮询 |

TDD 例外声明：历史 spec 的**改写**（home-removal/cross-page 等）属「断言迁移」，先改断言见红再实现；新增 spec 一律先红后绿。

---

## 6. 关键 ADR 与原型 §6 待定问题结论

### ADR-1 旧路径重定向：Nginx 301 + Astro SSR stub（否决 config redirects）
- 背景：AC-004 要求 /products 与 /products/<slug> 均到达 /works 不 404；原型 §6-1 留待定。
- 备选：A 仅 Astro config redirects；B 仅 Nginx；C 双保险（选定）。
- 决定依据：官方文档（Context7 核实，2026-12-31，链接见 §3.7）——动态参数须一致故 `/products/[slug]→/works` 不可配置；静态输出 meta-refresh 非真 301；仅 Nginx 则 dev/E2E 无重定向。C 在三种运行环境（nginx 生产/dev/E2E entry.mjs）行为一致且覆盖未知 slug。
- 后果：products 目录保留两个极小 stub 文件；纯静态托管 dist 的假想形态不覆盖（已声明限制）。

### ADR-2 /about 渲染：SSR（推荐，待确认 Q-D1）
- 现首页 #about 为 SSR 实时读 SiteSettings；SSG 会使渠道配置变更需重新构建（行为回退）。SSR 代价仅 nginx 正则 +about。/works 按 AC-002 明文 SSG 不受影响。

### ADR-3 排序：应用层比较器而非 REST sort
- 空值语义（空按时间倒序、排在有值者后）在 CMS 与 snapshot 两条数据路径必须一致；Postgres NULL 排序与快照数组排序无法用同一 REST 参数表达。比较器纯函数可单测式断言，limit=100 量级无性能问题。

### ADR-4 封面占位：复用现有 SVG 资产
- 原型 §6-3 建议「MiniSplit 式生成 SVG 或静态站内图」；选定后者（ink-mountain + circuit-grid 组合，生产 placeholder 同款），零新增资源、同源、暗色自适应（currentColor/token）。MiniSplit 继续用于需要的装饰位，不强制。

### ADR-5 snapshot 命名：键不改、函数改名
- 原型 §6-6：`content.snapshot.json.products` 键与 deploy.sh 生成逻辑保留（部署链路稳定）；消费侧 `fetchPublishedWorks` 作品口径命名。快照内记录随 API 自动含新字段。

### ADR-6 历史守卫退役：source-contract T-14a
- FEAT-001 的「SiteFooter 相对基线零 diff」是当时防误改的临时守卫；FEAT-006 页脚改动已经用户确认（AC-003），守卫退役（删除该 test 并注明取代关系），其余 CSS 静态契约保留。属测试契约更新，非暗改 AC。

### 原型 design-notes §6 逐项结论
1. 重定向机制 → ADR-1（Nginx 301 + SSR stub）。
2. navalism 简介 → **以 CMS 实际 summary 为准**，代码不硬编码（原型示例改写不采纳）。
3. 封面占位 → ADR-4（复用现有 SVG；coverUrl 有值用真实封面）。
4. 生产动效小缺陷（.post-item padding 过渡 / .btn-green 彩色投影）→ **不纳入本期**，记录为后续 UI 微调候选（避免扩大已确认范围；如 lead/用户要求纳入，另走 /bug 或范围变更）。
5. 搜索空态文案 → 「文章列表与作品索引」，site.js 修改 + site-copy.spec 断言。
6. snapshot 回退口径 → ADR-5。
7. 文章正文中的「产品」属内容非界面文案 → 采纳为 AC-003 走查口径（E2E 文本断言排除文章正文区域）。

---

## 7. 事实核实来源

- Astro redirects / 静态输出 / 动态参数规则：Context7 `/withastro/docs`（configuration-reference.mdx、routing.mdx、experimental-flags/redirect-page.mdx），对应 https://docs.astro.build/en/reference/configuration-reference/#redirects 与 https://docs.astro.build/en/guides/routing/#configured-redirects ，访问 2026-12-31。
- Payload NumberField 存在性：本地 `apps/cms/node_modules/payload/dist/fields/config/types.d.ts:379`（2026-12-31）。number→numeric 列映射以仓库迁移先例核实（`20261217_132620_site_settings_social.ts:20`）。
- 版本表/列前缀：`20261217_120000_product_download.ts`（products/_products_v、version_ 前缀）。
- 生产自动迁移：`deploy/README.md:161`（cms 容器启动执行 payload migrate）。
- E2E 服务链路：`tests/helpers/serve.mjs`（stub 3199 → 构建 → entry.mjs 4399）、`tests/playwright.config.ts`。
- 线上 navalism 数据：分析单已核实（`https://aicoglab.com/api/products`，2026-12-31，downloadUrl=https://navalism.aicoglab.com/）。
- 未核实项（不写为事实）：Astro 7.5.2 对 SSR stub `Astro.redirect` 的运行时状态码以现有首页/博客 SSR 模式类推 + A-4 实现期在 E2E 中直接断言 301 验证；number 字段 admin 细节以本地源码为准实现期复核。

## 8. 开放问题（需 lead/用户拍板，均附推荐）

- **Q-D1 /about 渲染方式**：推荐 SSR（ADR-2）；备选 SSG（需接受渠道变更延迟到构建）。随 plan 确认。
- **Q-D2 source-contract T-14a 退役**：推荐退役（ADR-6）。随 plan 确认。
- **Q-D3 渠道描述生产数据修正**：推荐随迁移 UPDATE（§2.3，自动、幂等）；备选上线后后台手工改（漏改则 /about 出现「产品更新」字样，AC-003 走查会命中）。
- **Q-D4 生产动效小缺陷**：推荐不纳入本期（§6-4）。
- **Q-D5 FEAT-005 状态口径提示**（非阻塞，仅告知 lead）：STATUS 记「暂停在 T-006、T-007～T-010 未完成」，但仓库已存在 T-007 产物（VersionHistoryEntry 注册、version-history.spec.ts）。本期仅同步其文案，不改其行为、不代领 FEAT-005 任务状态；请 lead 在 FEAT-005 恢复时核对其真实进度。

## 9. 上线 / 回滚注意

1. **部署顺序**：合并 main → CI（typecheck/build/compose 校验）→ 服务器 `deploy/deploy.sh`：cms 容器启动自动 `payload migrate`（加列+回填+渠道文案）→ 生成快照 → web 构建（/works SSG 消费新字段）→ nginx restart 加载 301 与 about SSR 规则。
2. **迁移前备份**：生产执行前建议 `pg_dump`（deploy/README 既有运维口径）；回填只写新列，不改旧列，风险低。
3. **旧链接兼容**：外部收录/分享的 /products* 经 nginx 301 收敛 /works；无需保留旧详情页内容（Q-002 已确认无详情页）。
4. **回滚**：代码回滚到上一提交 + 重新部署即可（旧代码不消费新列，新列留存无害）；如需彻底回退 schema 执行 migrate down（删列、回填丢失、渠道文案反向替换）——仅在灾难场景使用。nginx 回滚随文件 bind mount + restart。
5. **验收人工步骤汇总**（供 lead 编制 uat-checklist）：生产 curl -I /products 与 /products/navalism 断言 301→/works；/works 空态（本地无发布作品场景）；/about 渠道未配置态；navalism 卡片简介=CMS 实际 summary；暗色与 375/1440 走查；后台新建作品校验错误态。
6. **安全**：外链统一 rel=noopener noreferrer；linkUrl 协议白名单拒绝 javascript:/ftp: 等；快照/迁移不含密钥；不触碰 .env。