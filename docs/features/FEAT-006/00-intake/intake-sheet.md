# FEAT-006 需求分析单

- 日期：2026-12-31
- 提出人：用户（基于内置浏览器对线上 aicoglab.com 的走查批注）
- 类型：功能（主站前台信息架构改版 + 后台作品管理字段/文案调整）
- 来源：2026-12-31 用户在线上页面的三条批注与讨论；`FEAT-003/05-delivery/roadmap.md` P2-6 作品管理模块改版（2026-12-30 登记）；`FEAT-004` T-001 已取消（主站作品呈现改由本功能承接）

## 需求复述

用户对线上主站（aicoglab.com）提出三处调整，经 2026-12-31 讨论与输入框卡片确认方向：

1. **作品展示（原「产品」）**：navalism 是纳瓦尔研究的知识静态站（独立子站，`navalism.aicoglab.com`），把它作为「产品」不合适，应作为「作品」；页面应作为作品展示页，展示后用户可点击链接进入子站点。
   - 已确认方向（Q-001 沿用 products 改造）：后台沿用 `products` 集合改造为「作品」管理（改标签/文案，新增作品链接与排序等字段；旧产品字段保留不删；navalism 数据不动、补作品链接）。
   - 已确认方向（Q-002 列表直达子站）：前台新建 `/works` 作品展示页，卡片直接「访问作品 ↗」跳转作品链接（新窗口），不设作品详情页。
2. **博客标签重复**：`/blog` 左侧「按标签筛选」与右侧栏「TAGS / 标签」是同一批标签，重复。已确认方向（Q-004）：保留左侧带计数筛选条，删除右侧标签块。
3. **首页 `#about` 区块**：模块内容与上面的标题不联动，且都在首页下，不合适。已确认方向（Q-003）：新建独立 `/about` 页面承载关于内容，导航「关于」指向 `/about`；首页不再承载原 `#about` 大区块。

## 现状（依据仓库代码与线上数据核实，2026-12-31）

### 1. 作品 / 产品

- **后台集合**：`apps/cms/src/collections/Products.ts`，集合 slug `products`、标签「产品」；字段 `name`（产品名称，localized）、`slug`、`summary`、`description`（richText）、`coverUrl`/`coverAlt`、`tags`、`features[]`、`screenshots[]`、`videoUrl`、`pricingRef`、`downloadUrl`/`downloadLabel`、`publishedAt`、`seo` 组、`_status`；启用 drafts、versions（maxPerDoc 20）、`enableQueryPresets`（FEAT-005 T-005），列表注册 `SavedViewsBar`/`StatusTabs`/`ListPageHeader`，编辑页注册 `VersionHistoryEntry`（FEAT-005 T-007）。
- **后台其他「产品」文案**：`AdminDashboard.tsx`（「产品总数」、文章 / 产品）、`SavedViewsBar.tsx`、`version-history-utils.ts`、`MediaDeleteConfirm.tsx`、`ListPageHeader.tsx`、`payload.config.ts`（i18n 批量发布文案）、`payload-types.ts` 等。
- **线上数据**（2026-12-31 通过 `https://aicoglab.com/api/products` 核实）：仅 1 条已发布记录 `navalism`，`downloadUrl=https://navalism.aicoglab.com/`，`tags=["研究学习"]`，`pricingRef=免费 / 无需登录`，`publishedAt=2026-12-31T02:48:42.284Z`。
- **前台**：`apps/web/src/pages/products/index.astro`（SSG 列表）与 `apps/web/src/pages/products/[slug].astro`（SSG 详情）；`apps/web/src/lib/cms.ts` 的 `fetchPublishedProducts` / `fetchProductForBuild`（CMS 不可达回退 `apps/web/src/data/content.snapshot.json` 的 `products`）；首页 `apps/web/src/pages/index.astro`：Hero 按钮「查看产品」→ `/products`（第 75 行）、readout `PRODUCTS`（第 79 行）、`#products` 区块（第 204–245 行，前 3 张卡片 → `/products/[slug]`）、页脚 `SiteFooter products={productLinks}`；`apps/web/src/components/SiteHeader.astro` 导航 `{ href: '/products', label: '产品', code: '02' }`；`apps/web/src/components/SiteFooter.astro` SITEMAP「产品」、`PRODUCTS / 产品` 作品列（`/products/[slug]`、`/products`）；`apps/web/public/assets/site.js` 搜索空态文案「文章列表与产品索引」。
- **既有登记**：`FEAT-003/05-delivery/roadmap.md` §3 P2-6「作品管理模块改版（Products → 子域名作品展示）」（2026-12-30 用户登记，未立项；口径：新建 `/works`、链接允许外部、旧产品字段保留）；`FEAT-004/STATUS.md` T-001「主站 Products 外链字段与作品呈现」已 cancelled（用户 2026-12-30 指示改由别处实现）。

### 2. 博客标签

- `apps/web/src/pages/blog/index.astro`：列表上方 `.blog-filters`（`data-blog-filter`，全部 + 39 个标签带计数，点击筛选、高亮；第 135–144 行）；右侧栏第一块 `TAGS / 标签` 的 `.tag-cloud`（`data-blog-filter-link`，同一批 39 个标签，点击同样筛选；第 180–195 行）；`apps/web/public/assets/site.js` 第 268–300 行两处筛选逻辑互相联动。
- 右侧栏另有 `STATUS / 状态` 与 `NEWSLETTER / 每月一封`（订阅占位，按钮 disabled）。
- 线上核实（2026-12-31）：左侧筛选与右侧标签云均为同一批 39 个标签（「全部 07」+ 39 个标签）。

### 3. 首页 `#about` 与「关于」

- 导航：`apps/web/src/components/SiteHeader.astro` `{ href: '/#about', label: '关于' }`，`isActive('/#about')` 恒返回 false（子页面无法高亮、点击会跳回首页）。
- 首页 `apps/web/src/pages/index.astro` `#about` 区块（第 292–345 行）混合 4 类内容：`03 // ABOUT` + 理念引言（「科技能让你造出东西…」）、`about-copy`（「左手人文，右手科技」+ 站点简介）、`about-newsletter`（NEWSLETTER 占位，与 `/blog` 侧栏重复）、`about-social`（SiteSettings `about` placement 的公众号二维码与更多渠道）。
- 无 `/about` 页面；现有路由：`/`、`/products`、`/products/[slug]`、`/blog`、`/blog/[slug]`、`/blog/preview/[slug]`、`/404`、`/healthz`；`SiteFooter.astro` SITEMAP「关于」也指向 `/#about`。

## 影响面

- **前端（`apps/web`）**：
  - 新增 `/works` 列表页（`pages/works/index.astro`）与 `/about` 页（`pages/about.astro`）；`pages/products/` 移除/重定向；`pages/index.astro`（Hero/readout/作品区/移除 `#about`）、`pages/blog/index.astro`（侧栏去重）、`components/SiteHeader.astro`、`components/SiteFooter.astro`、`lib/cms.ts`（作品查询/排序/type 命名）、`public/assets/site.js`（筛选逻辑清理/空态文案）、`styles/*`（新页面与改版样式）、`data/content.snapshot.json` 消费口径。
  - 旧路径重定向（`/products`、`/products/[slug]` → `/works`）：Astro 静态 `redirects` 配置或 Nginx 规则，方案阶段确定机制。
- **后端/数据（`apps/cms`）**：
  - `collections/Products.ts`：labels/字段标签文案改为「作品」；新增 `linkUrl`（作品链接，必填 http/https 校验）与排序字段（`sortOrder`，数字）；旧产品字段保留不删。
  - 后台组件文案：`AdminDashboard.tsx`、`SavedViewsBar.tsx`、`version-history-utils.ts`、`MediaDeleteConfirm.tsx`、`ListPageHeader.tsx`、`payload.config.ts`（i18n 批量发布文案）等「产品」→「作品」。
  - `payload-types.ts` 再生；**数据库迁移**：新增作品链接/排序字段，并把现有 navalism 的 `downloadUrl` 回填为作品链接（方案阶段给出迁移与回滚）。
  - Dashboard 统计、保存视图、版本历史等既有能力对 `products` 集合继续有效。
- **测试**：`tests/e2e/`（新增/更新 `/works`、`/about`、`/blog` 标签去重、导航/页脚、旧路径重定向；`source-contract.spec.ts` 等源码断言可能涉及）；`tests/e2e-admin/`（products 列表/编辑文案、`dashboard`、`saved-views`、`version-history`、`media-references` 等受影响用例同步更新）；`pnpm typecheck`、`pnpm build`。
- **部署/配置**：若旧路径重定向走 Nginx，则涉及 `deploy/nginx/nginx.conf`。
- **文档/进度**：`docs/features/FEAT-006/**`、`progress/progress-data.json`、`FEAT-003/05-delivery/roadmap.md` P2-6 状态回填（由本功能承接）。

## 根因

- **作品/产品建模错位**：早期按「软件产品」建模（定价/下载/功能列表），实际唯一内容是 navalism 知识静态子站（展示 + 外链），模型与展示语义不匹配。
- **博客标签重复**：`blog/index.astro` 从同一 `tags` 数据派生，既渲染左侧 `.blog-filters` 又渲染右侧 `.tag-cloud`，两处均绑定筛选（`site.js`），历史叠加导致重复入口。
- **关于区块错位**：`#about` 以首页锚点承载「关于」，却堆叠了理念引言、站点简介、订阅占位、关注渠道 4 类不同归属的内容，标题与内容未一一对应，且无法在子页面高亮或独立访问。

## 验收标准（草稿）

- **AC-001 作品后台**：后台 `products` 集合以「作品」口径管理——集合/列表/编辑页标签与文案显示「作品」（如「新建作品」「作品信息」「作品名称」「作品截图」等，含 Dashboard 计数等受影响文案）；新增「作品链接」字段（必填，仅接受 http/https 合法 URL，允许子域名与外部链接）与「排序」字段（数字，值小优先）；旧产品字段保留不删；现有 navalism 数据保留并补齐作品链接（取现 `downloadUrl` 值 `https://navalism.aicoglab.com/`）；新增/编辑/校验/发布可用。
- **AC-002 `/works` 作品展示页**：新增 `/works` 页面（SSG，无作品时有空态）；按排序值升序（相同/空按发布时间倒序）展示全部已发布作品；每张卡片展示作品名、简介、封面（无封面用占位）、标签与「访问作品 ↗」链接；链接 `href` = 作品链接、`target="_blank"`、`rel="noopener noreferrer"`；未发布作品不出现；页面 title/description/canonical 与 SEO 口径为作品。
- **AC-003 全站「作品」文案与导航**：主导航（桌面 + 移动）「作品」→ `/works` 且在 `/works` 下高亮；首页 Hero「查看作品」→ `/works`、readout `WORKS`、作品区（`#works`）卡片可到达作品（`/works` 或作品链接）；页脚 SITEMAP「作品」→ `/works`、「关于」→ `/about`，作品列标题 `WORKS / 作品`，作品名指向作品链接（外链新窗口），「全部作品 ↗」→ `/works`；全站可见文案不再出现「产品」口径（含前台搜索空态与后台文案）。
- **AC-004 旧路径兼容**：`/products` 与 `/products/<slug>` 均重定向到 `/works`（301/302 或页面跳转均可，最终到达 `/works`，不出现 404）。
- **AC-005 独立 `/about` 页**：新增 `/about` 页面，包含站点简介、理念引言（原 `#about` 引言）与关注渠道（沿用 SiteSettings `about` placement 的公众号二维码与更多渠道，未配置时对应区块不渲染）；导航（桌面 + 移动）「关于」→ `/about` 且在该页高亮；首页移除原 `#about` 区块（首页不再出现理念引言/订阅占位/渠道）；NEWSLETTER 订阅占位全站只保留 `/blog` 侧栏一处；页面 title/description/canonical 正常。
- **AC-006 博客标签去重**：`/blog` 右侧栏移除 `TAGS / 标签` 标签云块；保留左侧「按标签筛选」筛选条（全部 + 各标签计数）及点击筛选与高亮交互；右侧保留 `STATUS / 状态` 与 `NEWSLETTER / 每月一封`；页面不再出现第二个标签入口；`site.js` 无残留报错。
- **AC-007 回归与工程门槛**：`pnpm typecheck`、`pnpm build`、`pnpm test` 通过；新增/更新前台 E2E 覆盖 `/works`、`/about`、`/blog` 标签去重、导航/页脚与旧路径重定向；受影响的 `tests/e2e-admin/` 用例同步更新并通过；暗色模式与既有双视口无横向溢出；文章/博客详情/预览/搜索等不回归。

## 是否需要原型

- 结论：**需要**（用户 Q-006 确认）。
- 范围：轻量可点击 UI 原型（加载 `unslop-anything` 技能自检）：`/works` 作品展示页（卡片 + 访问作品外链）、`/about` 独立页、首页（Hero/作品区，移除 `#about`）、`/blog` 侧栏去重、导航/页脚「作品」「关于」入口；覆盖 AC-001～AC-006 的界面与交互，确认后进入 `/design`。

## 待确认问题

- Q-001 作品后台数据方案：沿用 `products` 改造（推荐） / 新建 `works` 集合 —— **已确认：沿用 products 改造**（2026-12-31 输入框卡片，讨论阶段）
- Q-002 前台作品页形态：列表直达子站（推荐） / 列表 + 详情页 —— **已确认：列表直达子站**（2026-12-31 输入框卡片）
- Q-003 首页「关于」处理：独立 `/about` 页（推荐） / 保留首页锚点重组成 / 导航去掉「关于」 —— **已确认：独立 /about 页**（2026-12-31 输入框卡片）
- Q-004 博客标签去重：删右侧标签块（推荐） / 删左侧筛选条 —— **已确认：删右侧标签块**（2026-12-31 输入框卡片）
- Q-005 范围组织：合并为一个 FEAT-006 一起交付（推荐） / 拆分为两个功能 —— **已确认：合并为一个 FEAT-006**（2026-12-31 输入框卡片）
- Q-006 是否需要原型：需要轻量可点击 UI 原型（推荐） / 不需要（直接 /design） —— **已确认：需要 UI 原型**
- Q-007 验收标准 AC-001～AC-007 是否认可：认可（推荐） / 需调整 —— **已确认：认可 AC-001～AC-007**
- Q-008 处理顺序：先做 FEAT-006（推荐） / 先完成 FEAT-005 T-007～T-010 再做 FEAT-006 —— **已确认：先做 FEAT-006**（FEAT-005 暂停在 T-006，T-007～T-010 待续）

## 用户确认结果（2026-12-31，输入框卡片确认）

- 确认方式：输入框卡片确认（讨论 4 题 + 门禁 4 题，共两轮）
- 提交时间：2026-12-31
- Q-001：沿用 products 改造（推荐）
- Q-002：列表直达子站（推荐）
- Q-003：独立 /about 页（推荐）
- Q-004：删右侧标签块（推荐）
- Q-005：合并为一个 FEAT-006（推荐）
- Q-006：需要 UI 原型（推荐）
- Q-007：认可 AC-001～AC-007（推荐）
- Q-008：先做 FEAT-006（推荐）；FEAT-005 暂停在 T-006，T-007～T-010 待续
- 结论：**需求确认通过**；范围 = FEAT-006（作品展示页、独立关于页、博客标签去重）；是否需要原型 = 是；下一步 `/proto FEAT-006`。
