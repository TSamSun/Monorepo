# T-006 交付报告：收尾回归与工程门槛（全量一次）

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-006（规模 M，依赖 T-001～T-005 已完成）
- 覆盖 AC：**AC-007（回归与工程门槛）**，并汇总 AC-001～AC-007 的最终验证状态与人工验收步骤
- 日期：2026-12-31
- 依据：`03-design/plan.md` §4 T-006/§5、`03-design/details.md` §5 AC-007/§9、`00-intake/intake-sheet.md` AC-001～AC-007、`05-delivery/T-001-report.md`～`T-005-report.md`

---

## 1. 任务摘要

1. **全量回归（各一次）**：`pnpm test`（前台双 project）与 `pnpm test:admin`（后台真实 CMS，`admin-setup` + `admin-desktop` + `admin-laptop`）各执行一次。
2. **工程门槛**：`pnpm typecheck`、`pnpm build` 真实运行通过。
3. **暗色与双视口复核**：既有 `theme.spec.ts`（主题切换/暗色/首帧）与 `works.spec.ts`/`about.spec.ts`/`blog-dedup.spec.ts` 的 1440/390 无横向溢出断言在全量中通过；为新增页面 `/works`、`/about` 各补一条暗色冒烟用例（暗色 `--bg` token、卡片/引言可读、无横向溢出、无 pageerror），见 §2.3。
4. **收尾整理**：汇总 AC-001～AC-007 验证状态与人工验收步骤（§5），供 lead 编制 `06-acceptance/uat-checklist.md`。

---

## 2. 变更与测试

### 2.1 变更文件清单

| 类型 | 文件 | 说明 |
|---|---|---|
| 修改（测试） | `tests/e2e/works.spec.ts` | 新增 AC-007 暗色冒烟用例：`/works` 暗色下 body `--bg` 为 `rgb(14, 20, 18)`、作品卡可见且非亮色白底、当前视口无横向溢出、0 pageerror |
| 修改（测试） | `tests/e2e/about.spec.ts` | 新增 AC-007 暗色冒烟用例：`/about` 暗色下 body `--bg`、引言文本非亮色深墨、渠道区块顶边随暗色 `--line`、四条原则渲染、当前视口无横向溢出、0 pageerror |
| 新增 | `docs/features/FEAT-006/05-delivery/T-006-report.md` | 本报告 |

- 未改动生产代码/样式/配置（全量回归未发现需要修复的真实失败）；未改 `.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`；未暂存无关工作区文件（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005|007|008` 等）。
- `apps/cms/next-env.d.ts` 被 Next 构建/开发重写，已 `git restore` 未提交。
- 未新增 npm 依赖、端点或数据模型变更；未改变已确认 AC/方案范围。

### 2.2 全量前台（`pnpm test`，一次）

命令：`pnpm test`（`tests/playwright.config.ts`；desktop 1440×900 + mobile 390×844 双 project；`serve.mjs`：stub CMS 3199 → astro build → entry.mjs 4399）
日志：`tests/.output/t006-front-full.log`

| 项 | 结果 |
|---|---|
| 合计 | **143 passed / 0 failed / 3 skipped（2.3m）** |
| skipped 明细 | 2 条 `E2E_ABOUT_EMPTY=1` 专用用例（渠道未配置，需独立运行，见 §5）+ 1 条既有桌面视口条件 skip（T-06，见 T-003 报告） |
| 覆盖 spec | about、blog-dedup、cross-page、harness、home-removal、home-ticker、redirects、site-copy、source-contract、theme、works（11 个 spec × 双 project，含本任务新增 2 个暗色冒烟用例 × 双 project = 4 条） |
| 失败 / flake | 无（本次全量前台 0 失败、0 flake） |
| 测试前状态 | 4399 端口空闲（无残留 `serve.mjs`），构建产物为最新源码 |

### 2.3 暗色与双视口

- 既有覆盖（全量中通过）：
  - `theme.spec.ts`：亮/暗切换、存储持久化、跨页 `/works` 保持暗色（T-04）、首帧无闪变（T-20）、对比度（T-18）等 × 双 project；
  - `works.spec.ts`：`/works` 加载 0 pageerror / 0 console.error、1440/390 无横向溢出（`scrollWidth <= innerWidth`）+ 本任务新增暗色冒烟；
  - `about.spec.ts`：`/about` 0 pageerror、1440/390 无横向溢出 + 本任务新增暗色冒烟；
  - `blog-dedup.spec.ts`：`/blog` 1440/390 无横向溢出；`site-copy.spec.ts`：首页/导航/页脚双视口断言。
- 新增暗色冒烟用例：先以 `--grep "暗色主题下"` 定向运行（`tests/.output/t006-dark-smoke.log`）**4 passed（31.1s）**，随全量再次通过；为「回归锁」性质用例（被测暗色样式已由 T-002/T-003 实现，新增用例直接绿，非红→绿 TDD；未发现样式缺陷）。

### 2.4 全量后台（`pnpm test:admin`，一次）

命令：`pnpm test:admin`（`tests/playwright.admin.config.ts`；`admin-setup` + `admin-desktop` 1440×900 + `admin-laptop` 1280×800；workers=1；真实 Payload CMS + 嵌入式 PostgreSQL）
日志：`tests/.output/t006-admin-full.log`

| 项 | 结果 |
|---|---|
| 合计 | **154 passed / 5 failed（17.7m）**（含 `admin-setup`；`admin-desktop` + `admin-laptop` 双视口；exit 1） |
| 失败明细 | ① `dashboard.spec.ts:336` desktop；② `media-workbench.spec.ts:356` desktop；③ `navigation.spec.ts:102` desktop；④ `dashboard.spec.ts:336` laptop；⑤ `navigation.spec.ts:102` laptop |
| RSC flake（T-001 已知） | ①③④⑤ 为 `dashboard.spec.ts:336`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页面 点击次数 ≤2」与 `navigation.spec.ts:102`「从后台首页经侧边导航直达任一功能页面，点击次数 ≤2」（循环访问 7 个后台页、多次回 `/admin`）：断言在 `expect(page.locator('.dash-view' / '.template-default')).toBeVisible({ timeout: 60_000 })` 超时；页面落入 Next 错误边界（`error-context.md`：`heading "This page couldn't load" / Reload`），浏览器控制台 `Uncaught TypeError: chunk.reason.enqueueModel is not a function`、`Cannot assign to read only property 'i18n' of object '#<Object>'`；**与 T-001 记录的同一 RSC 瞬时错误一致**（非文案/linkUrl/sortOrder 断言差异） |

**失败定性（重跑证据）**：定向复跑 `media-workbench.spec.ts dashboard.spec.ts navigation.spec.ts --grep "搜索无结果|快捷入口 1 击直达|从后台首页经侧边导航" --workers=1`（`tests/.output/t006-admin-flake-rerun.log`，5.7m）→ **3 passed / 4 failed**：
- `media-workbench.spec.ts:356`（AC-001 媒体库搜索无结果空态）：全量中仅 desktop 失败（快照显示搜索 `Enter` 后列表仍为 3 条、未进入空态、无浏览器报错；laptop 当时通过）；复跑 **desktop + laptop 均通过（2/2）** → 判定为既有无关节目的时序 flake（`fill`+`Enter` 在 Next dev 慢编译/hydration 前后偶发未生效），**与 FEAT-006 改动无关**（该 spec 与 media 工作台代码本期未改动），未修改该 spec。
- `dashboard.spec.ts:336`、`navigation.spec.ts:102`：全量 desktop+laptop 均失败；复跑两 project **仍全部失败（4/4）**，日志再次出现 `[browser] Uncaught TypeError: chunk.reason.enqueueModel is not a function` / `Cannot assign to read only property 'i18n' of object`，错误上下文同为 Next 错误边界页 → 判定为**复现的既有 Next 16.3.3 dev 模式 RSC 瞬时异常**（T-001 已做 validate 二分排除与基线/历史日志对照；本次全量前未改任何 `apps/cms` 源码）。未在 T-006 内改框架/弱化断言/加自动刷新掩盖；**按 STATUS 口径建议 lead 另立 `/bug` 排查**（候选方向：Next dev RSC prefetch/chunk 复用、`admin` 路由反复客户端导航；或评估 admin-e2e 改用生产构建/`next start`）。失败截图/trace 位于 `tests/.output/admin-test-results/`（gitignored）。

> 本次后台全量除上述 5 项外全部通过（含 AC-001/AC-003 后台文案、linkUrl 校验、迁移后字段、版本历史、保存视图、媒体引用、批量发布、tokens、identity、visual-pages、a11y-viewport、regression 等 154 条，双视口）。

### 2.5 工程门槛（真实运行）

| 命令 | 结果 | 关键输出 | 日志 |
|---|---|---|---|
| `pnpm typecheck` | **通过（exit 0）** | 全 workspace Done；`apps/web` astro check `0 errors / 0 warnings / 4 hints`（均为既有 `site.js` 弃用/未使用提示）；`packages/shared`、`@site/cms` 通过 | `tests/.output/t006-typecheck.log` |
| `pnpm build` | **成功（exit 0）** | `@site/web` astro build 成功（静态预渲染 `/404.html`、`/works/index.html`）；`@site/cms` next build `Compiled successfully` + TypeScript + 静态页生成完成 | `tests/.output/t006-build.log` |

---

## 3. TDD 说明

- T-006 为收尾回归/工程门槛任务，无新增功能实现；回归中未发现需要修复的真实失败。
- 新增 2 条暗色冒烟测试为 AC-007 的回归锁（既有样式行为已实现），先定向运行双 project 通过，再随全量通过；不涉及功能代码红→绿。如实记录，不伪造红测。

---

## 4. 偏差与范围

- **与方案/任务的偏差**：无（按 plan T-006 / details §5 AC-007 执行全量各一次、typecheck/build、暗色/双视口、CI 单次查询与报告）。
- **新增测试**：`works.spec.ts` / `about.spec.ts` 各加 1 条暗色冒烟（任务允许「低成本补一条检查」）。
- **是否超出方案范围**：**无**。
- 未改动 FEAT-005 / FEAT-007 相关文件；未改 `.github/`。

---

## 5. AC-001～AC-007 最终验证状态与人工验收步骤（供 `06-acceptance/uat-checklist.md`）

### 5.1 自动化验证状态汇总

| AC | 自动化覆盖（本次全量/各任务） | 状态 |
|---|---|---|
| AC-001 作品后台 | admin E2E：`edit.spec.ts`（作品信息 tab、作品名称/作品链接/排序/作品截图字段、linkUrl 必填 + http/https 协议负面用例、sortOrder、API 校验、旧字段保留）、`list-header-toolbar`/`dashboard`/`navigation`/`sidebar`/`bulk-publish`/`saved-views`/`list-status`/`media-references`/`version-history` 文案与 linkUrl 建数据；迁移 up/down + navalism 回填在 T-001 嵌入式 PG 干净库实测通过 | 自动化通过；生产回填与真实 navalism 见人工步骤 |
| AC-002 `/works` | `works.spec.ts` × 双 project（200/SSG、页头、canonical/title/description/og:type、卡片数、草稿不出现、排序、卡片要素、外链三属性、无溢出/报错、暗色冒烟）；空态无法在夹具恒返回的 harness 自动化 | 自动化通过（空态列人工步骤） |
| AC-003 全站作品文案与导航 | admin 侧见 AC-001；前台：`site-copy.spec.ts`（导航四项、Hero「查看作品」、readout WORKS、`#works` 卡片外链、页脚 SITEMAP/WORKS 列/全部作品↗/外链属性、搜索空态文案、可见文本无「产品」）、`about.spec.ts`、`home-removal.spec.ts`、`home-ticker.spec.ts`、`cross-page.spec.ts`、`theme.spec.ts` | 自动化通过 |
| AC-004 旧路径兼容 | `redirects.spec.ts` × 双 project（`/products`、`/products/`、`/products/<已知 slug>`、`/products/navalism`、`/products/<未知 slug>` 均 301→`/works`；页面跟随最终 `/works` 无 404）；nginx 规则静态复核（T-005）；生产 nginx 实测列人工步骤 | 自动化通过（生产 curl 列人工步骤） |
| AC-005 独立 `/about` | `about.spec.ts`（200/SSR、title/description/canonical、引言、简介三条/四条原则、渠道 QR+链接、导航「关于」高亮桌面+移动、首页无 `#about`、订阅占位仅 `/blog` 一处、无溢出/报错、暗色冒烟）；`E2E_ABOUT_EMPTY=1` 独立运行覆盖渠道未配置不渲染（T-003 报告 2 passed；本次全量 skip） | 自动化通过；渠道未配置态已自动化（单独 flag），生产/本地手工复核可选 |
| AC-006 博客标签去重 | `blog-dedup.spec.ts` × 双 project（无 `.tag-cloud`/`[data-blog-filter-link]`、aside 仅 STATUS+NEWSLETTER、左侧筛选/高亮/计数/sr-only、0 pageerror、无溢出）；`site-copy.spec.ts` `/blog` 文案 | 自动化通过 |
| AC-007 回归与工程门槛 | 本次：`pnpm test` **143 passed / 0 failed / 3 skipped**、`pnpm typecheck` exit 0、`pnpm build` exit 0、暗色与 1440/390 无横向溢出覆盖新页面（含本任务新增 2 条暗色冒烟）、文章/博客详情/预览/搜索/404 由 `cross-page`/`harness` 覆盖；`pnpm test:admin` **154 passed / 5 failed**（4 项为复现的既有 Next dev RSC flake、1 项为无关节目的单次时序 flake 复跑 2/2 通过，详见 §2.4） | **自动化门槛通过（前台 0 失败、typecheck/build 通过）；后台全量残留 2 个 RSC flake 用例（重复复现，非 FEAT-006 引入），不掩盖，交 lead 决策是否另立 `/bug`** |

### 5.2 人工验收步骤（建议写入 uat-checklist）

1. **`/works` 空态**：本地 `pnpm dev`（或 CMS 不可达且 `content.snapshot.json` 的 `products` 为空数组的构建）访问 `/works`，应显示「还没有已发布作品」空态面板 + 动作「前往作品管理」/「回到首页」，无控制台错误、1440/390 无横向溢出。
2. **navalism 真实卡片**：线上（或本地连真实 CMS）访问 `/works`，确认：
   - navalism 卡片存在，简介为 CMS 实际 `summary`（代码未硬编码）；
   - 「访问作品 ↗」`href=https://navalism.aicoglab.com/`、`target="_blank"`、`rel` 含 `noopener noreferrer`；
   - 点击/open 新窗口到达子站；`/works` title/canonical 为作品口径。
3. **`/about` 渠道未配置态**：后台 SiteSettings `about` placement 关闭/清空全部渠道后刷新 `/about`：整个关注渠道区块不渲染（无二维码/无更多渠道/无空占位），引言与站点简介仍渲染；恢复配置后渠道恢复显示（SSR 实时）。
4. **暗色与双视口走查**：在 `/`、`/works`、`/about`、`/blog` 切换暗色，确认文字/卡片/边框对比可读；在 1440 与 390（或 375）宽度无横向滚动；移动端汉堡菜单中「作品」「关于」高亮与 `aria-current`。
5. **生产 `curl -I` 301**（部署后执行）：
   - `curl -I https://aicoglab.com/products` → `301`，`Location: /works`；
   - `curl -I https://aicoglab.com/products/navalism` → `301`，`Location: /works`；
   - `curl -I https://aicoglab.com/products/unknown-slug` → `301`，`Location: /works`；
   - `curl -I https://aicoglab.com/api/products` → 正常（200，不受 nginx 规则影响）。
6. **部署健康检查**：`deploy/deploy.sh` 探测 `/works`（期望 `WORKS`）与 `/about`（期望 `ABOUT`）通过；部署日志显示作品快照生成；服务器 `nginx -t` 通过；后台 `products` 集合 navalism `linkUrl` 已回填为 `https://navalism.aicoglab.com/`、渠道描述已由「产品更新」变为「作品更新」。
7. **后台文案与校验走查**：`/admin` Dashboard「作品总数」；products 列表「新建作品」；编辑页 tab「作品信息」、字段「作品名称/作品链接/排序/作品截图」；留空或填 `ftp://x` 保存触发中文校验错误且输入保留；修正后可保存/发布；旧字段（downloadUrl 等）仍可见可保存。
8. **CI 结果复核**（GitHub Actions 计费/额度恢复后）：确认本次 FEAT-006 合并后的 `CI`（typecheck/build/compose 校验）与 `admin-e2e`（若启用）通过；`deploy/nginx/nginx.conf` 的 `compose config` 校验通过。

---

## 6. 遗留、风险与已知限制

- **CI 计费阻塞**：既有 push 的 Actions run 因 GitHub Free 账户计费/额度失败（job 未启动，非代码失败）；本次推送后单次 `gh run list` 见 §7，计费恢复后需复核 CI 与 `admin-e2e`。
- **admin RSC flake（既有，本次复现）**：`dashboard.spec.ts:336`、`navigation.spec.ts:102` 的 Next dev RSC 瞬时错误（错误边界 + `enqueueModel` / `read only property 'i18n'`）在 T-001 通过 validate 二分与历史日志定性为框架/运行环境既有 flake（非本期改动引入）；本次全量 desktop+laptop 均失败、定向复跑仍 4/4 失败（§2.4）→ **持续复现，建议 lead 另立 `/bug`**（方向：Next 16.3.3 dev RSC prefetch/chunk 复用、`admin` 路由反复客户端导航，或 admin E2E 评估切换生产构建）。
- **media-workbench 时序 flake（既有、与本期无关）**：`media-workbench.spec.ts:356` 全量中 desktop 单次失败（搜索 Enter 后未进空态），复跑 desktop+laptop 均通过；未改该 spec，如实记录。
- **纯静态托管限制（ADR-1 R-3）**：仅以纯静态文件服务 `dist`（无 nginx 也无 node）时 `/products*` 的 SSR stub 不在静态产物内会 404；本项目部署链路恒有 nginx + web 容器，不覆盖该假想形态。
- **`/works` 为 SSG**：后台发布/修改作品后需重新构建才可见（与旧产品页一致，R-6）。
- **空态与生产 nginx 301 无法本地自动化**：分别在 §5.2 人工步骤 1/2 与 5/6 覆盖。
- **`E2E_ABOUT_EMPTY=1` 用例在全量中 skip**：需单独运行验证渠道未配置态（T-003 已跑 2 passed）。
- **既有未纳入本期**：生产动效小缺陷（`.post-item` padding 过渡、`.btn-green` 彩色投影）按 Q-D4 不纳入；`.tag-cloud*` 等死样式按 plan §3.2 保留不删。
- **FEAT-005 暂停**：本期未改动 FEAT-005 任务/文档（Q-008）。

---

## 7. 提交、推送与 CI

- 测试提交：`03b8b38`（`test(FEAT-006): add dark theme smoke checks for /works and /about [T-006]`，2 文件：`tests/e2e/about.spec.ts`、`tests/e2e/works.spec.ts`，+75 行）。
- 报告提交：`docs(FEAT-006): add T-006 delivery report [T-006]`（本文件所在提交，短哈希见 `git log`）。
- 推送状态：**已推送 `main`**（`eb6a987..03b8b38  main -> main`；报告提交同样推送）。未 force push、未切分支、未建 PR。
- CI 状态（`03b8b38` 推送后**单次** `gh run list --branch main --limit 3`，**未轮询**）：
  - `completed / success` `Progress Dashboard` run `52942511596`（commit `docs(FEAT-007,FEAT-008): close out acceptance records and progress board`，2026-12-31T09:48:15Z）→ https://github.com/TSamSun/Monorepo/actions/runs/52942511596
  - `completed / failure` Dependabot `npm_and_yarn in /. for fast-xml-parser` run `52941056742`（动态）
  - `completed / failure` Dependabot `npm_and_yarn in /. for @smithy/config-resolver` run `52941055308`（动态）
  - 本次 `03b8b38` 的 `CI` / `admin-e2e` run 在单次查询时**尚未出现在列表**（列表最新为 FEAT-007/008 收尾提交与 Dependabot run）；GitHub Actions 计费/额度阻塞是否已恢复需在后续查询确认。本地已真实执行完整全量前台 + 后台 + `typecheck` + `build`（结果见 §2）；**待 GitHub 计费恢复后由 lead 复核本次及 FEAT-006 相关 CI / `admin-e2e` 结果**（含 `compose config` 校验）。
