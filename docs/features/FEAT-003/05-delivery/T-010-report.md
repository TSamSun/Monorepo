# T-010 交付报告：侧边导航按原型重做（CR-001）

- 功能：FEAT-003 / 变更修复 CR-001 问题 1（用户验收意见「左侧菜单栏与原型差别很大」）
- 任务：T-010「侧边导航按原型重做」
- 日期：2026-12-30
- 覆盖 AC：**AC-011**（新增）；回归 **AC-002**（导航分组与 ≤2 击直达）、**AC-008**（双视口无溢出/对比度/键盘焦点可见）
- 用户确认：CR-001 Q-004「侧栏本期不显示计数徽标」（已按此实现）

## 1. 实现摘要

### 1.1 扩展点与 DOM 结构

- 新增品牌块组件 `apps/cms/src/components/SidebarBrand.tsx`（`'use client'`，与 `DashboardNav` 同模式），经 `payload.config.ts` 的 `admin.components.beforeNav` 注册。
  - 选择 `beforeNav` 的原因：Payload 3.93 `DefaultNav` 将 `beforeNav` 渲染在 `<aside class="nav">` → `<div class="nav__scroll">` 内、`<nav class="nav__wrap">` 之前，正好是首版原型 `.sidebar > .brand` 的位置；不替换默认 Nav，保留权限过滤、NavGroup 折叠、`nav-toggler`/响应式与 `nav__controls`。
  - 结构：`.sidebar-brand > .brand > (.brand__mark「AC」 + .brand__text > (.brand__name「AICOGLAB」 + .brand__sub「内容管理后台」))`；复用既有 `.brand*` 样式，无外部图片。
- `DashboardNav.tsx` 仅在「仪表盘」链接上增加 `id="nav-dashboard"`（供 CSS 伪元素图标绑定），分组结构、`aria-current` 逻辑与 `/admin` 链接不变。
- 其余 5 个分组（内容/素材/配置/系统）仍由 Payload `groupNavItems` 按 collections 顺序生成；实体链接 id 为 Payload 原生 `#nav-<slug>` / `#nav-global-<slug>`。
- `importMap.js` 由 `pnpm generate:importmap` 重新生成（新增 `SidebarBrand`），未手改。

### 1.2 `custom.scss` 覆盖（新增「侧边导航原型化」段，约 214 行）

视觉基线：`prototypes/FEAT-003/styles.css` 111–170 与 `app.js shell()`；仅覆盖外观，不触碰 `.card` 背景/圆角（`tokens.spec.ts` 断言保持通过）。

- 布局：② 变量覆盖层新增 `--nav-width: var(--sidebar-w)`（272px，替代 Payload 默认 275px）；`.template-default .nav` 白底 `--surface` + 右侧 1px `--gray-200` 分隔线；`.nav__scroll` 去除默认 padding；`.nav__wrap` padding `12px 12px 24px`。
- 品牌块：`.sidebar-brand` padding `16px 16px 12px`、底部 1px `--gray-100` 分隔线；`.brand__mark` 36×36 / 8px 圆角 / `--brand-600 → --brand-800` 渐变；`.brand__name` 16px 700 `--gray-900`；`.brand__sub` 12px `--gray-600`。
- 分组：`.nav-group` margin-bottom 16px；分组标签（`.nav-group__label` / `.dashboard-nav__label`）12px / 600 / `letter-spacing: .08em` / padding `4px 12px`；Native 分组折叠按钮保留（`ChevronIcon` 12px，居中）。
- 导航项：`.nav__link` 14px / 500 / `--gray-700`，padding `8px 12px`、margin `1px 4px`、圆角 8px、gap 12px；悬浮 `--gray-100` 底 + `--gray-900` 字；激活态（`.nav__link:has(.nav__link-indicator)` 与 `div.nav__link`）`--brand-50` 底 + `--brand-800` 600 字重 + `box-shadow: inset 3px 0 0 var(--brand-700)`，原 `.nav__link-indicator` 隐藏；`:focus-visible` 使用 `--accessibility-outline`（`2px solid var(--brand-600)`，`outline-offset: -2px`）。
- 图标：`.nav__link::before` 18×18，`background-color: currentColor` + `mask-image` 内联 SVG data URI（`data:image/svg+xml,%3Csvg…`，离线无外链），按实体 id 绑定：`#nav-dashboard`（仪表盘）、`#nav-posts`（文章/doc）、`#nav-products`（产品/box）、`#nav-media`（媒体库/image）、`#nav-ai-providers`（AI 供应商/wand）、`#nav-stock-providers`（图库供应商/library）、`#nav-global-site-settings`（站点设置/settings）、`#nav-users`（用户管理/users），图形取自首版原型 `P.icon` 的 ICONS。
- 计数徽标：本期不渲染 `.nav__count`（Q-004，无额外请求、无假数据）。
- 底部 `nav__controls`（设置菜单/退出登录）：顶部 1px 分隔线、圆角 hover、保持 Payload 默认可访问性（`a:focus-visible` outline 保留、`aria-label` 不变）。
- 响应式：≤768px 为 `.nav__header` 关闭按钮在 `.nav__scroll` 顶部留 padding（保留移动端关闭行为）；≤480px `--nav-width: 84vw`（对齐原型 `min(300px, 84vw)` 思路）；保留 Payload 默认 ≤1440px 折叠/展开（`nav--nav-open`、`inert`、`button.nav-toggler`）。

### 1.3 与原型对比度的偏差（有意）

- 原型分组标签用 `--gray-500`（#6b7c77，白底对比约 4.4:1），低于 WCAG 4.5:1 且 `tokens.spec.ts` 断言 `.nav-group__toggle` 颜色为 `--theme-elevation-500`（#566863，5.91:1）。实现沿用 `--theme-elevation-500`，视觉上与原型接近且满足 AC-008 对比度与既有测试。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/SidebarBrand.tsx` | 新增：侧栏顶部品牌块（beforeNav） |
| `apps/cms/src/components/DashboardNav.tsx` | 为「仪表盘」链接增加 `id="nav-dashboard"`（图标绑定） |
| `apps/cms/src/payload.config.ts` | `admin.components.beforeNav: ['/components/SidebarBrand#SidebarBrand']` |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 重新生成（新增 SidebarBrand） |
| `apps/cms/src/app/(payload)/custom.scss` | `--nav-width` 覆盖 + 「侧边导航原型化」样式段（214 行） |
| `tests/e2e-admin/sidebar.spec.ts` | 新增：AC-011 侧边导航原型化 E2E（4 用例 × 双视口项目） |
| `tests/e2e-admin/README.md` | 新增 sidebar.spec 说明与 T-010 侧栏 DOM/样式约定 |

未改其他 `apps/` 文件、`.opencode/`、`.github/`、`AGENTS.md`、分析/方案/原型/CR/STATUS 文档；未新增 npm 依赖。

## 3. TDD 红→绿证据

- **红**（实现前，`tests/e2e-admin/sidebar.spec.ts`，`--project admin-desktop`）：
  - 结果：`4 failed / 1 passed`（`admin-setup` 种子通过）。
  - 失败原因（符合预期）：`#nav-dashboard` 等图标/导航项断言失败、品牌块 `.sidebar-brand` 不存在、分组标签样式不符、导航项焦点无 outline/box-shadow。
- **绿**（实现后，同一命令）：
  - 结果：`5 passed (1.8m)`（`admin-setup` + 4 个 sidebar 用例）。
  - 覆盖点：272px 白底/分隔线、品牌块（AC 渐变方块 36px/8px 圆角 + AICOGLAB 16px 700 + 内容管理后台 12px + 16px padding + 底部 1px 分隔线 + 位于分组之前 + 无 img）、5 分组标签顺序与 12px/600/0.08em/padding/16px 组间距、8 个导航项 18px data-URI mask 图标 + 文案 + 8px 12px padding + 8px 圆角 + 14px 字号、激活态（`--brand-50` 底、`--brand-700` 3px inset、`--brand-800` 600，当前页 `div.nav__link#nav-posts` 同样生效）、悬浮态（`--gray-100`/`--gray-900`）、无 `.nav__count`、分组折叠/展开、Tab 焦点可达导航项且 outline/box-shadow 可见。

## 4. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| 红测：`pnpm exec playwright test --config tests/playwright.admin.config.ts sidebar.spec.ts --project admin-desktop`（实现前） | 4 failed / 1 passed（预期红） |
| 绿测：同上（实现后） | 5 passed（1.8m） |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts navigation.spec.ts tokens.spec.ts --project admin-desktop` | 首跑 1 failed（`navigation` 直达用例，Next dev 瞬时 RSC 错误 `Cannot assign to read only property 'importMap'`）/ 10 passed；复跑 `navigation.spec.ts --project admin-desktop` 7 passed（3.5m）；`tokens.spec.ts` 通过 |
| 全量：`pnpm test:admin`（双项目 + setup，87 用例，一次） | **84 passed / 3 failed（36.7m）**；3 个失败均发生在用例内 `page.goto('/admin')` 后出现 Next dev 错误页「This page couldn't load」（`.dash-view`/`.template-default` 不可见），浏览器错误为 `Cannot assign to read only property 'payload'/'importMap'/'i18n'`、`chunk.reason.enqueueModel is not a function`（React Flight/Turbopack dev RSC 水合错误）：`dashboard.spec.ts` 快捷入口+侧边导航用例（desktop/laptop）、`navigation.spec.ts` 直达用例（laptop） |
| 复跑验证（上条失败用例） | `dashboard` 快捷入口用例 desktop 单跑通过（3.3m）；`navigation` 直达用例 desktop 通过、laptop 通过；`dashboard` 用例 `--repeat-each=2` 仍见 `payload` RSC 错误（1 passed / 2 failed）。**基线对照**：临时移除 `beforeNav`（禁用本任务 SidebarBrand）后同用例 `--repeat-each=2` 仍出现同样的 `Cannot assign to read only property 'payload'` 错误并 1/2 失败 → 判定为 Next dev 环境既有瞬时水合 flaky（T-006/T-007 报告亦记录过 Next dev 瞬时异常），非 T-010 引入；恢复 `beforeNav` 后重新 typecheck/build |
| `pnpm typecheck` | 通过（`apps/web` 0 errors；`apps/cms` 单独复跑 `next typegen && tsc --noEmit` 通过） |
| `pnpm build` | 通过（web + cms，Next 16.3.3 编译/TS/静态生成成功） |
| `pnpm test`（前台） | 82 passed / 2 skipped（1.4m），与基线一致 |
| 用例/文档一致性 | `sidebar.spec.ts` 4 用例在 `admin-desktop` 与 `admin-laptop` 均通过（含于上表全量结果） |

自查后 `apps/cms/next-env.d.ts` 被 next dev 改写的噪声已 `git restore`，未提交。

## 5. 偏差与范围

- 偏差：
  1. 分组标签颜色使用 `--theme-elevation-500`（#566863）而非原型 `--gray-500`（#6b7c77），原因见 §1.3（对比度 ≥4.5:1 + 既有 `tokens.spec.ts` 断言）。
  2. `SidebarBrand` 采用 `'use client'`（与 `DashboardNav` 一致），便于在 `beforeNav` 扩展点稳定渲染且不携带 `serverProps`。
  3. ≤480px `--nav-width: 84vw`（原型为 `min(300px, 84vw)`，侧栏桌面/测试视口为 272px）。
  4. 原型 `.sidebar__foot` 文案（「改版原型 v1…」）不进入生产；底部保留 Payload `nav__controls`（退出登录）并 token 化。
- 超范围：无（未涉及 T-011 头像/Locale、T-012 列表头部/工具栏；未改权限/数据模型/接口）。

## 6. 提交、推送与 CI

- 代码+测试提交：`2bbf650` `feat(FEAT-003): restyle admin sidebar to match prototype [T-010]`（7 files, +589）
- 推送：`git push origin main` 首次因网络 `Connection was reset` 失败，重试成功：`07fa9b8..2bbf650 main -> main`（`HEAD` 与 `origin/main` 均 `2bbf6506fd52639e4befd5232788c6e0c2b9d079`）
- CI（推送后一次 `gh run list --branch main --limit 3` 查询时）：`2bbf650` 的 CI run 尚未列出；上一提交 `07fa9b8` 的 `CI` run `52662424392` 状态 `in_progress`（https://github.com/TSamSun/Monorepo/actions/runs/52662424392），`Build & Deploy` run `52662424357` success。待查看：https://github.com/TSamSun/Monorepo/actions（以 `2bbf650` 对应 run 的 `verify` + `admin-e2e` 结论为准）
- 报告提交：`docs(FEAT-003): add T-010 delivery report [T-010]`（见下方推送记录；如推送后查询到 run 状态会在此补充）

## 7. 已知限制与后续建议

- 本机全量 `pnpm test:admin` 受 Next dev（Turbopack + React Flight）在多次 `page.goto('/admin')` 时的瞬时 RSC 水合错误影响（禁用本任务改动后仍可复现），导致 3 个导航/仪表盘用例偶发失败；目标用例与相关回归复跑通过，最终以 CI（Linux，全新构建）`admin-e2e` 为准。若 CI 复现同样错误，建议回 `/build` 统一评估（例如 dev 模式下测试重试或 `next dev` 配置调整，需 lead 决策，不属 T-010 范围）。
- 暗色模式保持可用（侧栏固定白底 + 深色文字 token），未专项设计与验收。
- 侧边栏未显示计数徽标（Q-004）；如后续需要真实计数，可复用 `/api/dashboard-stats` 在 `DashboardNav`/侧栏组件中增加（需另立任务）。
- 后续 T-011（默认头像 + 仅中文单语言/隐藏 Locale）与 T-012（列表头部/工具栏）继续按 CR-001 执行；T-011 顶栏头像改动与本侧栏无 DOM 冲突。
