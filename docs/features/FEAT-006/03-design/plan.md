# FEAT-006 开发方案（plan.md · 核心）

- 功能：主站展示改版——作品展示页（产品→作品）、独立关于页、博客标签去重（AC-001～AC-007）
- 阶段：2 开发方案（architect）· 日期：2026-12-31
- 输入基线：`00-intake/intake-sheet.md`（Q-001～Q-008 已确认、AC-001～AC-007 已认可）、`02-prototype/`（已确认原型）、`prototypes/FEAT-006/`、仓库现有代码（只读核实）
- 用户只需确认本文件的核心：**技术栈/选型、功能改动点与模块影响、任务拆分与开发计划、主要风险**。接口/数据模型/测试策略等细节见 `details.md`（留档，不逐项确认）。
- 事实核实：Astro redirects 行为经 Context7 官方文档核实（来源链接见 details §7，访问 2026-12-31）；Payload number 字段以本地安装源码核实（`apps/cms/node_modules/payload/dist/fields/config/types.d.ts:379`，2026-12-31）；其余以仓库代码为准（路径见 details）。

---

## 1. 方案概述

**一句话目标**：把「产品」口径整体改为「作品」（后台沿用 `products` 集合 + 新增作品链接/排序字段），前台新建 SSG `/works` 作品展示页与独立 `/about` 页，删除 `/blog` 重复标签云，旧路径 `/products*` 全部重定向到 `/works`，并守住 AC-007 工程门槛。

**推荐做法（4 条）**：
1. **最大化复用**：不新增任何 npm 依赖/服务/视觉 token。后台只改 `Products.ts` 字段与 labels + 既有组件文案；前台复用 07B 样式、`ink-mountain.svg`/`circuit-grid.svg` 占位画、`SiteSettings about` 渠道组件（QrThumb/SocialLinkList）与快照回退机制。
2. **旧路径双保险重定向**：生产 Nginx `return 301 /works`（覆盖任意 slug，真 301 利于 SEO）+ Astro 侧保留两个 `prerender=false` 重定向 stub 页（本地 dev / E2E / node 运行时同样 301）。不用 Astro config `redirects`（动态参数规则不允许 `/products/[slug]`→`/works`，且静态输出为 meta-refresh 而非真 301，详见 details ADR-1）。
3. **一处手写 SQL 迁移**：`products`/`_products_v` 增加 `link_url`、`sort_order` 两列，并把现有 `download_url` 回填为 `link_url`（navalism 自动补齐）；顺带把站点设置渠道描述中的「产品更新」更新为「作品更新」（AC-003 可见文案）。沿用仓库手写迁移惯例（`20261217_120000_product_download.ts` 同款），生产由 cms 容器启动时 `payload migrate` 自动执行（`deploy/README.md:161`）。
4. **垂直切片 + 测试同步**：6 个任务各自独立可验证（后台作品管理→/works 页→站点外壳与 /about→博客去重→重定向与部署→收尾回归）；「产品→作品」改名波及大量既有 E2E 断言与 API 建数据（linkUrl 变必填），**每个任务内同步更新受影响测试**，收尾一次全量。

**范围纪律**：本次只做 FEAT-006。FEAT-005 暂停在 T-006（T-007～T-010 待续，Q-008 已确认），本期不推进其任务；仓库已存在的版本历史等 FEAT-005 代码仅同步「作品」文案，不改其行为。生产既有动效小缺陷（`.post-item` padding 过渡、`.btn-green` 彩色投影）**不纳入本期**（原型 design-notes §6-4，避免扩大已确认范围）。

---

## 2. 技术栈与选型

**总体沿用现有**（pnpm 10.12.4 workspace / TS 5.7.3 / Node 22.23.4；`apps/web` = Astro 7.5.2 + @astrojs/node 11.2.1，`output:'static'` + 按页 `prerender=false` 混合渲染；`apps/cms` = Payload 3.93 + Next 16.3.3 + PostgreSQL）。**不新增任何 npm 依赖、不新增服务**。

| 决策点 | 选型 | 理由 / 替代方案 |
|---|---|---|
| 旧路径重定向（AC-004） | **Nginx 301（生产）+ Astro SSR stub 页（dev/E2E/node）** | Nginx `location ~ ^/products(/|$) { return 301 /works; }` 覆盖任意 slug 含已删除 slug，真 301；stub 页 `Astro.redirect('/works', 301)` 保证本地与 E2E（entry.mjs）同行为。替代「仅 Astro config redirects」被否：官方文档明确动态路由重定向要求新旧路由参数一致（`/products/[slug]`→`/works` 不合法），且静态构建输出 meta-refresh HTML 非真 301（Context7 核实，details ADR-1） |
| 作品链接字段 | `linkUrl`：text、**必填**、自定义 validate 仅接受 http/https 合法 URL（`new URL` 解析 + 协议白名单），非 localized | 沿用现有 text URL 字段惯例（coverUrl/downloadUrl 同款）；Payload 无内置 url 字段类型，自定义 validate 最简 |
| 排序字段 | `sortOrder`：number、可空、无默认值；**前台内存排序**：`(sortOrder ?? +∞)` 升序，相同/空按 `publishedAt` 倒序 | 不依赖数据库 NULL 排序行为，CMS 实时数据与 snapshot 回退数据走同一比较器，结果确定可测；替代「REST sort=sortOrder,-publishedAt」对空值语义依赖 Postgres 默认 NULLS LAST，回退快照无法复用 |
| `/works` 渲染 | **SSG**（AC-002 明文），`fetchPublishedWorks`（由 `fetchPublishedProducts` 改名）+ snapshot 回退 | 与旧产品页一致；发布后需重新构建（后台批量发布文案同步说明） |
| `/about` 渲染 | **SSR（`prerender=false`）+ snapshot 回退**（推荐） | 渠道来自 SiteSettings，现首页 `#about` 即 SSR 实时读取；保持「后台改渠道即时可见」行为不回归。代价：Nginx SSR 正则加一个 `about`。替代 SSG 需重新构建才生效（行为回退），不推荐 |
| 封面占位 | 复用现有 `/assets/ink-mountain.svg` + `/assets/circuit-grid.svg` 组合占位（生产 `pr-art-placeholder` 同款语言），`coverUrl` 有值则用真实封面 | 零新增资源、离线同源（E2E 同源断言不破坏）；替代「新增生成式 SVG 组件」无必要 |
| snapshot 回退口径 | `content.snapshot.json` 的 `products` 键与 deploy.sh 生成逻辑**不改名**；仅消费函数改作品口径命名 | 部署脚本/快照结构稳定，改名无收益（details ADR-5） |
| navalism 简介 | **以 CMS 实际 `summary` 为准**，代码不硬编码简介 | 原型示例改写仅为演示（design-notes §6-2） |
| 搜索空态文案 | `site.js`「文章列表与产品索引」→「文章列表与作品索引」 | AC-003 明文 |
| 生产动效小缺陷 | **不纳入本期**，记录为后续 UI 微调候选 | 避免扩大已确认范围（design-notes §6-4） |

---

## 3. 功能改动点与模块影响

### 3.1 后台 / 数据（`apps/cms`、`packages/shared`）
- **改** `collections/Products.ts`：labels「产品→作品」、admin.description、tab「作品信息」、字段标签「作品名称/作品截图」；**新增** `linkUrl`（必填 http/https 校验）与 `sortOrder`（number 可空）；旧字段全部保留（downloadUrl 等描述改为「旧字段保留，前台作品页不消费」口径）；access/hooks/versions/drafts 不变。
- **改** 文案组件：`AdminDashboard.tsx`（作品总数、文章/作品）、`SavedViewsBar.tsx`（集合标签、删除视图提示）、`version-history-utils.ts`（字段标签 + 集合标签 + 差异字段表**增补 linkUrl/sortOrder**）、`MediaDeleteConfirm.tsx`（引用位置标签）、`payload.config.ts`（i18n 批量发布说明「作品页为构建时生成」）；`ListPageHeader.tsx`/`StatusTabs.tsx` 等仅注释同步（CTA「新建作品」由 labels 自动派生，无逻辑改动）。
- **新增** 迁移 `migrations/20261231_120000_feat006_works.ts` + `index.ts` 注册：加列、回填 `link_url ← download_url`（含版本表）、渠道描述「产品更新→作品更新」；down 删列（回填不可逆，已注明）。
- **再生** `payload-types.ts`（`pnpm generate:types`）；**改** `packages/shared/src/index.ts`：`ProductSummary` 增 `linkUrl`/`sortOrder`（类型名保留，与集合 slug 一致，避免无谓改名）。
- 无新增端点、无 importMap 变更（无新后台组件）、无权限模型变更。

### 3.2 前台（`apps/web`）
- **新增** `pages/works/index.astro`（SSG 列表 + 空态 + SEO/canonical）、`pages/about.astro`（SSR：简介 + 理念引言 + about 渠道，未配置不渲染）、`components/WorkCard.astro`（/works 与首页共用作品卡）。
- **改** `pages/products/index.astro`、`pages/products/[slug].astro`：整页替换为 `prerender=false` + `Astro.redirect('/works', 301)` stub（删除原列表/详情渲染）。
- **改** `pages/index.astro`：Hero「查看作品」→/works、readout `WORKS`、`#products`→`#works`（WorkCard 前 3 张）、**移除 `#about` 区块**、meta 描述「作品构建」。
- **改** `components/SiteHeader.astro`（导航 作品→/works、关于→/about，高亮修复）、`components/SiteFooter.astro`（SITEMAP/WORKS 列、作品名外链、全部作品↗；未传 props 时自取作品数据，保持全站页脚一致）、`pages/blog/index.astro`（**删右侧 TAGS 标签云块**，保留 STATUS+NEWSLETTER；meta/订阅文案改作品）、`components/ArticleView.astro`（作者框「作品构建」）、`lib/social.ts`（默认渠道描述文案）、`lib/cms.ts`（`fetchPublishedWorks` + 排序比较器；删 `fetchProductForBuild`）、`public/assets/site.js`（删 `data-blog-filter-link` 段、搜索空态文案）。
- **样式**：`style-07b-extra.css` 追加 work-card/about 页组件级段（沿用既有 token 与暗色覆写模式）；**不删除**既有 product/about CSS（source-contract 静态契约保留，死样式清理不在本期）。

### 3.3 部署 / 配置 / 测试 / 文档
- **改** `deploy/nginx/nginx.conf`：新增 `/products*` 301；SSR 正则加 `about`。
- **改** `deploy/deploy.sh`：健康检查 `/products`→`/works`（期望串 WORKS）、快照日志文案；快照生成查询本身不变。
- **测试**：前台新增 works/about/blog-dedup/redirects/site-copy 等 spec；更新 harness/cross-page/theme/home-ticker/home-removal/source-contract（SiteFooter 零 diff 历史守卫退役，见 R-2）与夹具 products.json（补 linkUrl/sortOrder + 1 条草稿）。后台更新 edit/list-header-toolbar/dashboard/navigation/sidebar/bulk-publish/saved-views/version-history/media-references/list-status 等受影响断言，**所有 API/UI 创建 products 的用例补 linkUrl 必填值**。
- **文档**：`docs/features/FEAT-006/**`；`FEAT-003 roadmap P2-6` 状态回填与 `progress/` 由 lead 收尾处理。

---

## 4. 任务拆分与开发计划

> 每任务先写失败测试再实现（TDD），只跑受影响 spec + `pnpm typecheck`/`pnpm build`；全量回归仅 T-006 一次。规模 S/M/L；状态均 `todo`。依赖为真实技术/顺序依赖，无环。与 FEAT-005 的关系：本期不推进 FEAT-005 任何任务（Q-008）。

| ID | 标题 | 规模 | 覆盖 AC | 依赖 | 范围（模块/文件边界） |
|---|---|---|---|---|---|
| T-001 | 后台作品管理：linkUrl/sortOrder 字段 + 迁移回填 + 全量「作品」文案 | L | AC-001、AC-003（后台部分） | — | Products.ts、迁移+index、payload-types 再生、shared 类型、5 个文案组件、payload.config i18n、受影响 admin E2E |
| T-002 | /works 作品展示页（SSG + 排序 + 外链 + 空态 + SEO） | M | AC-002 | T-001 | works/index.astro、WorkCard.astro、lib/cms.ts、夹具、works.spec、样式追加 |
| T-003 | 站点外壳改版：导航/页脚/首页 + 独立 /about 页 | L | AC-003（前台）、AC-005 | T-002 | SiteHeader/SiteFooter/index.astro/about.astro/ArticleView/social.ts/site.js 搜索文案、nginx about SSR、home-removal 改写、cross-page/theme/harness/home-ticker 更新、about/site-copy spec |
| T-004 | /blog 标签去重 | S | AC-006 | T-003（顺序，site.js/blog 页同文件避免冲突） | blog/index.astro 侧栏、site.js 筛选联动段清理、blog-dedup.spec |
| T-005 | 旧路径重定向 + 部署对齐 | M | AC-004 | T-002、T-003（顺序，nginx.conf 同文件） | products 两个 stub 页、nginx 301、deploy.sh、redirects.spec |
| T-006 | 收尾回归与工程门槛（全量一次） | M | AC-007 | T-001～T-005 | 全量前台+后台 E2E、typecheck/build、暗色/双视口复核、CI 回填、交付报告 |

**各任务实现要点 / 测试与 DoD / 验证方式**（细节见 details §4/§5）：

- **T-001**：先写 admin E2E 红测（作品文案、linkUrl 必填/协议校验、sortOrder、navalism 回填断言）；字段+迁移+文案实现；`generate:types`；**同步修复所有因 linkUrl 必填而失败的既有建数据用例**。DoD：edit/list-header-toolbar/dashboard/navigation/sidebar/bulk-publish/saved-views/version-history/media-references/list-status 受影响 spec 全绿；迁移 up/down 本地可执行；typecheck/build 通过。验证：`pnpm exec playwright test --config tests/playwright.admin.config.ts <受影响 specs>`。
- **T-002**：works.spec 先行（排序升序/同值按时间倒序、草稿不出现、外链三属性、卡片要素、canonical/title、空态人工步骤）；`fetchPublishedWorks` 比较器对 CMS 与 snapshot 同构。DoD：works.spec + harness 相关更新绿；SSG 构建产物含 /works；typecheck/build。验证：`pnpm exec playwright test --config tests/playwright.config.ts works.spec.ts harness.spec.ts`。
- **T-003**：site-copy/about spec 先行（导航高亮桌面+移动、Hero/readout/#works、页脚外链、首页无 #about、/about 引言/渠道/未配置不渲染、全站订阅占位仅 /blog 一处、前台可见文案无「产品」、搜索空态文案）；home-removal 历史断言迁往 /about。DoD：新旧受影响前台 spec 全绿；nginx 配置本地语法校验（compose config 校验随 CI）；typecheck/build。
- **T-004**：blog-dedup.spec 先行（无 .tag-cloud/[data-blog-filter-link]、aside-label 恰为 STATUS+NEWSLETTER、左侧筛选/高亮/计数可用、0 pageerror）。DoD：spec 绿 + cross-page 博客断言不回归。
- **T-005**：redirects.spec 先行（/products、/products/<已知 slug>、/products/<未知 slug> 均 301→/works，无 404）；stub 页 + nginx + deploy.sh。DoD：E2E（entry.mjs 运行时）301 断言绿；deploy.sh 健康检查路径更新；nginx 规则书面复核（生产验证列入验收清单）。
- **T-006**：全量 `pnpm test` + `pnpm test:admin` 各一次、`pnpm typecheck`、`pnpm build`；暗色与 1440/390 双视口无横向溢出复核；push 后查一次 CI 记录链接；空态等人工验证步骤汇总入报告与验收清单。DoD：全绿、报告+CI 状态回填。

### AC → 任务覆盖矩阵

| AC | 覆盖任务 | 说明 |
|---|---|---|
| AC-001 作品后台 | T-001 | 字段/校验/迁移回填/文案/发布链路 |
| AC-002 /works 页 | T-002 | SSG/排序/空态/外链/SEO |
| AC-003 全站作品文案与导航 | T-001（后台）、T-003（前台） | 含搜索空态；文章正文内容中的「产品」属内容不受约束（原型 §6-7 口径） |
| AC-004 旧路径兼容 | T-005 | 301→/works，任意 slug |
| AC-005 独立 /about | T-003 | 含首页移除 #about、订阅占位全站唯一 |
| AC-006 博客标签去重 | T-004 | 保留左侧筛选交互 |
| AC-007 回归与工程门槛 | T-006（+各任务 DoD） | 全量 E2E/typecheck/build/暗色/双视口 |

> 每条 P0 AC 均被覆盖；无孤儿任务；依赖无环（T-002→T-001；T-003→T-002；T-004→T-003；T-005→T-002/T-003；T-006→全部）。

---

## 5. 主要风险与应对

| # | 风险/假设 | 应对 | 需决策 |
|---|---|---|---|
| R-1 | `linkUrl` 必填会使**所有**既有 admin E2E 的 API/UI 建 products 数据失败（edit/version-history/saved-views/list-status/bulk-publish/media-references 等） | T-001 内一次性同步补齐 linkUrl；details §5 给出逐文件清单 | — |
| R-2 | `source-contract.spec.ts` T-14a「SiteFooter 相对 FEAT-001 基线零 diff」历史守卫与本期已确认的页脚改动**必然冲突** | 退役该条断言（保留其余 CSS 静态契约），在 spec 注释注明被 FEAT-006 取代 | 随方案确认（推荐退役） |
| R-3 | 重定向行为分环境：纯静态托管 dist（无 nginx/node）时 stub 不生效 | 生产 nginx 301 兜底任意 slug；dev/E2E 走 SSR stub 真 301；限制如实写入 details ADR-1 与验收清单 | — |
| R-4 | 生产 DB 迁移与回填：旧草稿若无 downloadUrl 则 linkUrl 为空，下次保存触发必填校验 | 属预期行为（必填即治理）；迁移 up 幂等、down 删列（回填不可逆）；部署前备份提示写入 details §6 | — |
| R-5 | FEAT-005 暂停（T-007～T-010 待续）且 CI 曾受 GitHub 计费阻塞 | 本期不推进 FEAT-005；版本历史等既有代码只改文案不改行为；CI push 后查一次记录链接，不轮询 | — |
| R-6 | /works SSG：发布作品需重新构建才可见 | 与旧产品页口径一致；后台批量发布说明与空态文案明示；验收按此口径 | — |
| R-7 | /about 选 SSR 需 nginx 正则加 about，漏改则生产 404 | T-003 同任务内改 nginx + 本地复核；部署健康检查建议加 /about（T-005 顺带，见 details） | 推荐 SSR，随方案确认 |
| R-8 | 前台历史 E2E（home-removal/cross-page/harness/theme/home-ticker）大量断言基于旧 IA | 按「断言意图保留、位置迁移」原则改写（#about 断言迁 /about、/products 迁 /works），不做整文件删除 | — |

**待用户/lead 拍板（均已给推荐，详见 details §8）**：
1. /about 渲染方式：**推荐 SSR**（渠道即时可见，行为不回归）；备选 SSG。
2. source-contract T-14a SiteFooter 零 diff 历史守卫：**推荐退役**。
3. 渠道描述「产品更新」生产数据修正：**推荐随迁移 UPDATE**（备选：后台手工改）。
4. 生产动效小缺陷：**推荐不纳入本期**。

**阻塞项**：无（需求/原型均已 approved）。

---

## 6. 一致性声明

未改已确认范围（AC-001～AC-007 原样承接）；沿用 products 集合（Q-001）、列表直达子站（Q-002）、独立 /about（Q-003）、删右侧标签块（Q-004）、单 FEAT 交付（Q-005）、先做 FEAT-006（Q-008）。未暗改 AC；与原型待决问题（design-notes §6）的结论全部写入 details §7/§8 并在上文标注推荐项。