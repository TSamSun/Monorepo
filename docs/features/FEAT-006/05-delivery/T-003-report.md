# T-003 交付报告：站点外壳改版（导航/页脚/首页）+ 独立 `/about` 页

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-003（规模 L，依赖 T-002 已完成）
- 覆盖 AC：**AC-003（前台部分）、AC-005**
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2/§3.2/§3.4/§3.5/§4 T-003/§5、`03-design/details.md` §3.3/§3.4/§3.5/§3.7/§4.3/§5/§6（ADR-2/6）/§8（Q-D1/Q-D2）、`02-prototype/{flow,interaction-spec,design-notes}.md`（§0 全局外壳、§1 首页、§3 /about）、`00-intake/intake-sheet.md` AC-003/AC-005

---

## 1. 实现摘要

### 1.1 `apps/web/src/components/SiteHeader.astro`
- `navItems` 改为 `首页 /`、`作品 /works`（02）、`文章 /blog`（03）、`关于 /about`（04）；桌面与移动共用同一 `navItems`。
- 删除 `isActive` 中 `/#about` 特判，通用 `pathname === href || startsWith(href + '/')` 高亮 `/works`、`/about`（`/blog/<slug>` 仍归「文章」）。
- 移动导航链接补齐 `aria-current="page"`（interaction-spec §0：桌面 + 移动当前页 `is-active` + `aria-current`）。

### 1.2 `apps/web/src/components/SiteFooter.astro`
- props 改为 `works?: { name: string; linkUrl?: string | null }[]`；**未传 props 时组件内 `await fetchPublishedWorks()` 自取**（全站页脚作品列一致）；首页 `/works` 显式传参避免重复请求。
- SITEMAP：`作品 → /works`、`关于 → /about`（替换 `/products` 与 `/#about`）；「后台」原样保留。
- 作品列标题 `WORKS / 作品`：前 3 个作品名 → `href={linkUrl}` `target="_blank"` `rel="noopener noreferrer"`（文案 `{name} ↗`）；`linkUrl` 缺失/非法时降级 `/works` 内链（`{name} →`）；无作品兜底「作品索引 ↗ →/works」；有作品时尾行「全部作品 ↗ →/works」。
- `.footer-note` / 备案 / 版记原样保留（cross-page T-14b 契约）。
- **旧 props 兼容处理（最小改动）**：`pages/products/index.astro` 页脚传参由 `products` 改为 `works`（`{ name, linkUrl }`），其页面渲染/文案逻辑未动（T-005 才替换为 301 stub）；`pages/works/index.astro` 同步改为 `works` 传参。`pages/products/[slug].astro` 原本 `<SiteFooter />` 未传 props，改由组件自取作品数据，无需改动。

### 1.3 `apps/web/src/pages/index.astro`
- Hero 主按钮「查看作品 ↓」→ `/works`；readout `PRODUCTS` → `WORKS`（计数 = `works.length`）。
- `#products` → `<section class="section works" id="works">`、kicker `01 // WORKS`、h2 不变；卡片改用 `WorkCard` 前 3 张（外链直达作品，AC-003 允许 `/works` 或作品链接）；空态文案「还没有已发布作品」+ 说明 +「查看作品索引 →/works」。
- **整段移除 `#about` 区块**（原 `about-statement` / `about-copy` / `about-newsletter` / 渠道渲染）及不再使用的导入/数据准备（`MiniSplit`、`QrThumb`、`SocialLinkList`、`fetchSiteSettings`、`social` 助手、`aboutChannels`）；`fetchPublishedProducts` → `fetchPublishedWorks`。
- meta description「记录产品构建」→「记录作品构建」；`#writing` 与 ticker 未动；页脚 `<SiteFooter works={workLinks} />`。

### 1.4 新页面 `apps/web/src/pages/about.astro`（SSR）
- `export const prerender = false` + `Cache-Control: no-store`；`fetchSiteSettings()` → `getChannelsForPlacement(settings, 'about')` → `splitSocialChannels`，复用 `QrThumb`/`SocialLinkList`/`channelQrTitle`/`channelQrDescription`。
- 页头 `ABOUT // AICOGLAB` + `ABOUT / 关于`；理念引言 `.about-statement blockquote`（「科技能让你造出东西，人文精神能确保你的内核是稳定的。」）；站点简介 `.about-copy`（about-lead「左手人文，右手科技。」+ 两段含「记录作品构建…」+ 四条原则：本地优先 / 静态优先 / 不追踪 / Payload 管理）。
- 关注渠道 `.about-channels`：QR 渠道 + 更多渠道；**两组均空时整个渠道区块不渲染**；**不含 NEWSLETTER/订阅占位**。
- BaseLayout：`title="关于 — 左手人文，右手科技 | AICOGLAB"`、description 关于/作品口径、`canonical="https://aicoglab.com/about"`、`bodyClass="page-about"`；导航「关于」高亮。

### 1.5 文案与配置
- `components/ArticleView.astro`：作者框「记录产品构建」→「记录作品构建」；作者框「关于」链接 `/#about` → `/about`（首页 `#about` 已移除，避免死锚点）。
- `lib/social.ts`：默认渠道描述两处「产品更新」→「作品更新」。
- `public/assets/site.js`：搜索空态「文章列表与产品索引」→「文章列表与作品索引」（仅此一处；筛选联动段留 T-004）。
- `deploy/nginx/nginx.conf`：SSR 正则 `^/(blog|posts|search|preview)(/|$)` → `^/(blog|posts|search|preview|about)(/|$)`（注释同步）；未加 `/products` 301（T-005）。
- `pages/blog/index.astro` meta/订阅文案：未改（T-004 范围）。

### 1.6 样式 `apps/web/src/styles/style-07b-extra.css`
- 末尾追加 `/about` 页样式段：`.about-page .about-body`、`.about-cols`、`.about-page .about-statement`、`.quote-from`、`.about-principles`、`.about-channels`、`html[data-theme="dark"] .about-channels` 及 ≤960/≤760 响应式；沿用既有 token、暗色覆写模式与既有 `.about-statement`/`.about-copy`/`.about-lead`/`.about-social-*` 规则。**未删既有 CSS**。

---

## 2. 变更文件清单

| 类型 | 文件 |
|---|---|
| 修改 | `apps/web/src/components/SiteHeader.astro` |
| 修改 | `apps/web/src/components/SiteFooter.astro` |
| 修改 | `apps/web/src/pages/index.astro` |
| 新增 | `apps/web/src/pages/about.astro` |
| 修改 | `apps/web/src/components/ArticleView.astro` |
| 修改 | `apps/web/src/lib/social.ts` |
| 修改 | `apps/web/public/assets/site.js` |
| 修改 | `apps/web/src/pages/works/index.astro`（页脚 `works` 传参） |
| 修改 | `apps/web/src/pages/products/index.astro`（页脚调用最小适配，仅传参） |
| 修改 | `apps/web/src/styles/style-07b-extra.css`（追加 about 页样式段） |
| 修改 | `deploy/nginx/nginx.conf`（SSR 正则加 `about`） |
| 新增（测试） | `tests/e2e/site-copy.spec.ts`（AC-003 前台，7 用例 × 双 project） |
| 新增（测试） | `tests/e2e/about.spec.ts`（AC-005，8 用例 × 双 project，含 `E2E_ABOUT_EMPTY=1` 专用用例） |
| 修改（测试迁移） | `tests/e2e/home-removal.spec.ts`（T-10 `#products→#works`/`01 // WORKS`；T-11/T-12 迁往 `/about`；T-13 订阅卡改 `/blog` 侧栏唯一；「记录产品构建」→「作品构建」） |
| 修改（测试迁移） | `tests/e2e/cross-page.spec.ts`（T-14b 页脚遍历 `['/','/works','/blog','/404','/about']`；T-15 首页 `#works`/`#about` count 0 + `/about` count 1 + `/works` 卡片结构；T-16 `/products→/works`；T-22 同源遍历 `/` 与 `/works`） |
| 修改（测试迁移） | `tests/e2e/theme.spec.ts`（T-04 跨页 `/products→/works`） |
| 修改（测试迁移） | `tests/e2e/harness.spec.ts`（产品详情页用例改写为 `/works 200 且渲染夹具作品`） |
| 修改（测试迁移） | `tests/e2e/home-ticker.spec.ts`（`#products→#works`；reduced-motion 卡片过渡采样 `.product-card→.work-card`） |
| 修改（测试契约） | `tests/e2e/source-contract.spec.ts`（T-14a「SiteFooter 相对基线零 diff」守卫退役并注释被 FEAT-006 取代；其余 CSS 静态契约保留） |
| 修改（测试基建） | `tests/helpers/cms-stub.mjs`（`E2E_ABOUT_EMPTY=1` 时 `site-settings` 返回空 `socialChannels`，约 3 行，用于渠道未配置自动化） |
| 新增 | `docs/features/FEAT-006/05-delivery/T-003-report.md`（本报告） |

未改动：`.opencode/**`、`.github/**`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`、`apps/cms/**`、`packages/shared/**`、`deploy/deploy.sh`、`pages/blog/**`、`pages/products/[slug].astro`、`SiteFooter` 版记/备案。未新增 npm 依赖/端点/权限模型；未暂存既有无关改动（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005` 等）与 `.output`/`.pgdata`/`.env`/`content.snapshot.json`。

---

## 3. TDD 红 → 绿与自查证据

### 3.1 红（实现前，上一轮已先写/先改测试并运行；据实重述）
命令：
```
pnpm exec playwright test --config tests/playwright.config.ts about.spec.ts site-copy.spec.ts home-removal.spec.ts cross-page.spec.ts --project=desktop --reporter=line
```
结果：**21 failed / 4 passed / 2 skipped（2.4m）**，失败原因符合预期：
- `/about` 尚不存在 → 404（about.spec 7 条全败）；
- 导航仍为「产品 /#about」：site-copy 导航/高亮/Hero/页脚/搜索空态/无「产品」文案各断言失败（首页文本含 `02产品`、`01 // PRODUCTS`、`共查看产品索引`、footer `PRODUCTS / 产品` 等）；
- home-removal T-10/T-11/T-12/T-13：`#products` 仍存在、首页仍有 `#about`、简介仍为「记录产品构建」、首页仍渲染订阅卡；
- cross-page T-14b/T-15/T-16 失败（旧 `/products` 遍历目标、`#about` 存在、导航 `/works` 链接不存在）；
- 通过：4 条与旧 IA 无关的既有用例；2 skipped 为 `E2E_ABOUT_EMPTY=1` 专用用例（普通运行跳过）。

### 3.2 绿（实现后；本轮基于已提交 `bc6c04c` 全部复跑）
| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.config.ts about.spec.ts site-copy.spec.ts home-removal.spec.ts cross-page.spec.ts theme.spec.ts harness.spec.ts home-ticker.spec.ts source-contract.spec.ts works.spec.ts --reporter=line --workers=2` | **121 passed / 3 skipped（1.8m）**（desktop + mobile 双 project；3 skipped = 2 条 `E2E_ABOUT_EMPTY=1` 专用用例 + 1 条既有视口条件 skip；无失败） |
| `$env:E2E_ABOUT_EMPTY='1'; pnpm exec playwright test --config tests/playwright.config.ts about.spec.ts -g "渠道未配置" --reporter=line --workers=1` | **2 passed（22.6s）**（desktop + mobile：`.about-channels`/`.qr-thumb`/`social-link` count 0，引言与简介仍渲染） |
| `pnpm typecheck` | **通过（exit 0）**：`@site/web` 0 errors / 0 warnings / 5 hints（均为既有：site.js×4、products/[slug].astro×1）；`packages/shared`、`@site/cms` Done |
| `pnpm build` | **成功（exit 0）**：`@site/web` + `@site/cms`；web `prerendering static routes` 含 `/404.html`、`/products/index.html`、`/works/index.html`；`/about` 为 SSR 未预渲染（符合 ADR-2）；Next 构建成功 |

> 上一轮实现期间还记录到：`home-removal/cross-page` 等迭代绿测 119 passed / 2 failed（`harness.spec.ts` 新用例误断言首卡为夹具 `products[0]`=inknote，实际排序后首卡为 `codepath`，属测试断言错误），修正后 `harness.spec.ts` 10 passed；本轮已并入最终 121 passed 结果。

测试覆盖要点：
- `site-copy.spec.ts`：导航四项 href/编号/文案（桌面 + 移动，且无 `/products`、`/#about`）；`/works`、`/about` 当前项 `is-active` + `aria-current=page`（桌面 + 移动，移动端展开面板可见）；`/blog/<slug>` 归属「文章」；首页 Hero「查看作品 → `/works`」、readout 含 `WORKS` 不含 `PRODUCTS`、`#products` count 0、`#works` kicker `01 // WORKS`、前 3 张 `WorkCard` 名称与 `a.work-link` 的 href/target/rel；首页 meta description 含「作品构建」不含「产品」；页脚 SITEMAP 作品/关于、`WORKS / 作品` 列前 3 外链（href/target/rel/↗）与「全部作品 ↗ →/works」、页脚无「产品/PRODUCTS」；搜索弹窗 `.search-soon` 含「文章列表与作品索引」不含「产品」；`/`、`/works`、`/about`、`/blog` 可见文案不含「产品」（排除文章正文/摘要与 T-004 前的 `/blog` `.aside-sub`）。
- `about.spec.ts`：`/about` 200、`main#main.about-page`、`body.page-about`、title/description/canonical；`ABOUT // AICOGLAB`；引言、简介 `.about-lead` + 两段（作品构建、不含产品）+ 四条原则；渠道 wechat 二维码 `src`、accountName/description、GitHub 外链 target/rel、无多余空占位；导航「关于」桌面 + 移动高亮；首页 `#about`/`.about-newsletter`/`.about-social`/`.about-channels` count 0 且无引言/订阅/渠道文字；全站订阅按钮与 `.aside-sub` 仅 `/blog` 一处（0/0/0/1）；`/about` 无 pageerror 且无横向溢出；`E2E_ABOUT_EMPTY=1` 专用用例断言渠道区块不渲染。
- `home-removal.spec.ts`（迁移）：T-10 `#works` 说明段移除 + kicker `01 // WORKS` + h2 + 底线样式；T-11 `/about .about-statement` 引言与 `.about-by` 移除 + 首页无 `#about`/无引言；T-12 `/about .about-copy` 三段（作品构建）+ 无 `dl.about-facts`；T-13 首页无订阅卡、`/blog .aside-sub` 订阅区 label/h3/说明/禁用按钮与 4 子元素。
- `cross-page.spec.ts`（迁移）：T-14b 遍历 `['/','/works','/blog','/404','/about']` `.footer-note` 原文与 `<br>` 结构；T-15 首页 `#works`、`#about` count 0、`/about` 结构与 `.about-channels`、`/works` 卡片数 = 已发布夹具数；T-16 `/works ↔ /blog` 跨页导航主题偏好；T-22 `/` 与 `/works` 请求同源。
- `theme.spec.ts`：T-04 跨页目标 `/works`；其余主题用例未受影响。
- `home-ticker.spec.ts`：`#works .section-head h2`；reduced-motion 卡片采样 `.work-card`（`.product-card` 已不在首页）。
- `source-contract.spec.ts`：T-14a 退役（注释注明被 FEAT-006 AC-003 取代，Q-D2/ADR-6）；其余 CSS 死选择器/共享规则/暗色分组规则断言保留并全绿。

---

## 4. 偏差、范围与未覆盖项

- **偏差 1（旧页脚 props 兼容方式）**：`SiteFooter` 按 details 改收 `works`，未保留旧 `products` props；改为在 `pages/products/index.astro` 做最小调用适配（`{ name, linkUrl }` → `works`，页面渲染与文案逻辑未改），`pages/works/index.astro` 同步改传 `linkUrl`；`pages/products/[slug].astro` 原未传 props，走组件自取。T-005 替换 products 页时可直接移除 `products/index.astro` 的适配。
- **偏差 2（ArticleView 链接）**：除「作品构建」文案外，作者框 `<a href="/#about">` 同步改为 `/about`（首页 `#about` 已删除，否则为死锚点；属 AC-005 一致性修正）。
- **偏差 3（`/about` kicker 文案）**：理念/简介区 kicker 采用原型口径 `MANIFEST / 理念`、`SITE / 站点简介`（details §3.3 允许实现期按原型定，E2E 只断言引言文本）；页头 topline 为 `ABOUT // AICOGLAB`。
- **偏差 4（移动导航 `aria-current`）**：原移动导航只有 `is-active`；按 interaction-spec §0 补 `aria-current="page"`（桌面/移动一致）。
- **偏差 5（首页 `#works` 区块 class）**：`section class="section products"` → `section class="section works"`（无既有 CSS 依赖 `.products` 类；`#products` id 已按 details 移除）。
- **偏差 6（`fetchPublishedProducts` 别名保留）**：`pages/products/index.astro`、`pages/products/[slug].astro` 仍使用旧别名（T-005 才替换该两页）；首页已改用 `fetchPublishedWorks`，别名待 T-005 清理。
- **是否超出方案范围**：**无**（仅按 T-003 范围；未做 T-004 的 `/blog` 侧栏去重与筛选联动清理，未做 T-005 的 `/products*` 301 与 `deploy.sh`，未做 T-006 全量回归）。
- **未覆盖 / 人工验证步骤**：
  1. **`/blog` 残留「产品」口径（T-004）**：侧栏 NEWSLETTER 仍为「产品更新、构建日志…」、meta description 仍含「产品构建」（按任务约束未改）。`site-copy.spec.ts` 的可见文案断言排除 `.aside-sub`（并排除 `.post-item p` 文章摘要/正文，按原型 design-notes §6-7 口径）；T-004 完成后应移除该排除并复核。
  2. **nginx 配置语法**：本机未执行 `nginx -t`/compose 校验；改动为既有 `location ~` 正则追加 `about` 并同步注释，已按现有写法复核；`compose config` 校验随 CI（若 CI 计费恢复）。生产需验证 `/about` 经 nginx 命中 SSR（UAT/部署检查清单）；`/products` 301 仍为 T-005。
  3. **页脚无作品兜底**：夹具恒有作品，`作品索引 ↗ →/works` 兜底仅源码级可见，未自动化；人工步骤：清空 CMS/snapshot 作品后构建任一页，确认页脚作品列显示「作品索引 ↗」且无「全部作品」。
  4. **首页 `#works` 空态**：夹具恒有作品，首页空态（「还没有已发布作品」+「查看作品索引 →/works」）未自动化；人工步骤：本地无已发布作品（`CMS_INTERNAL_URL` 指向不可达/无发布作品）时 `pnpm dev` 访问 `/` 确认空态。
  5. **暗色模式与双视口走查**：`/about` 与首页 `#works` 暗色覆写按既有模式追加；自动化已覆盖双视口无横向溢出、主题用例回归；暗色视觉走查留 T-006/UAT。
  6. **未运行全量回归**：按测试纪律只跑受影响前台 spec（双 project）与 `typecheck`/`build`；全量 `pnpm test`/`pnpm test:admin` 留 T-006 一次。
  7. **后台 admin E2E 未跑**：本任务未改 `apps/cms/**`，无需要同步的 admin 用例。

---

## 5. 提交、推送与 CI

- 代码/测试/nginx 提交：`bc6c04c`（`feat(FEAT-006): revamp site shell nav/footer/home with standalone /about page [T-003]`，20 文件）。
- 报告提交：`docs(FEAT-006): add T-003 delivery report [T-003]`（本文件所在提交，短哈希见 `git log`；已推送 `main`）。
- 推送状态：**已推送 `main`**（代码提交 `git push origin main` 输出 `20cfcac..bc6c04c  main -> main`；报告提交同样推送；`main...origin/main` 同步）。
- CI 状态（推送后单次 `gh run list --branch main --limit 3` 查询，**未轮询**）：
  - `CI` run `52935464330`：`completed / failure`（3s）→ https://github.com/TSamSun/Monorepo/actions/runs/52935464330
  - `Build & Deploy` run `52935464302`：`completed / failure`（4s）→ https://github.com/TSamSun/Monorepo/actions/runs/52935464302
  - 失败原因：`gh run view 52935464330` 注解显示 `Typecheck & Build` 与 `Admin E2E (Playwright)` 两个 job 均 **未启动**：`The job was not started because recent account payments have failed or your spending limit needs to be increased.`（GitHub Actions 计费/额度阻塞，与 STATUS 既有记录一致；**非本次代码/测试失败**）。本地已真实执行并通过 `pnpm typecheck`、`pnpm build`、受影响 E2E 121 passed 与 `E2E_ABOUT_EMPTY=1` 2 passed。待 GitHub 计费恢复后由 lead 复核 CI。

---

## 6. 已知限制与后续建议

- `prerender=false` 的 `/about` 依赖生产 nginx SSR 正则（本任务已加 `about`）；若部署未重启 nginx 或使用旧配置会 404，部署时确认 `nginx -t` 与 reload（deploy 脚本 bind mount + restart 既有流程）。
- T-004 需清理 `/blog` 侧栏 NEWSLETTER「产品更新」与 meta description「产品构建」，并在完成后去除 `site-copy.spec.ts` 中对 `.aside-sub` 的走查排除（T-004 范围）。
- T-005 替换 `pages/products/*` 为 301 stub 时，可清理 `fetchPublishedProducts` 别名与 `fetchProductForBuild`，并移除 `products/index.astro` 的页脚调用适配。
- 建议 T-006 全量回归时：纳入 `about.spec.ts`、`site-copy.spec.ts`（含 `E2E_ABOUT_EMPTY=1` 独立运行说明）、`works.spec.ts`；补 `/about` 暗色冒烟与人工走查空态/页脚兜底/生产 `/about` 路由。
