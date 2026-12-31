# FEAT-006 状态

- 功能标题：主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重
- 类型：功能（前台信息架构改版 + 后台作品管理字段/文案调整）
- 创建日期：2026-12-31
- 当前阶段：已完成（用户 2026-12-31 验收通过「全部通过」；收尾完成）
- 当前建议命令：无（如需后续变更/缺陷修复可用 `/bug FEAT-006 <描述>`）

## 阶段与确认

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 / 方式 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 0 需求受理 | `/intake` | lead | approved | 用户 / 2026-12-31 / 输入框卡片确认（两轮共 8 题） | `00-intake/intake-sheet.md` | Q-001 沿用 products 改造；Q-002 列表直达子站；Q-003 独立 `/about` 页；Q-004 删右侧标签块；Q-005 合并为一个 FEAT-006；Q-006 需要 UI 原型；Q-007 认可 AC-001～AC-007；Q-008 先做 FEAT-006（FEAT-005 暂停在 T-006） |
| 1 原型（按需） | `/proto` | prototype-designer | approved | 用户 / 2026-12-31 / 对话确认（「原型通过」） | `prototypes/FEAT-006/{index.html,styles.css,data.js,app.js,views-site.js,views-admin.js}`、`02-prototype/{flow.md,interaction-spec.md,design-notes.md}`、`02-prototype/unslop/{chart.md,visits/2026-12-31-1510-feat-006-prototype.md}`、`02-prototype/screenshots/`（5 张） | 首轮产出被截断，续派同一会话补齐；覆盖 AC-001～AC-006（AC-007 说明）；unslop 检测 17→0 findings（lead 复跑确认 filesScanned 6、0 findings）；Playwright 实测 0 pageerror/0 console.error、1440/375 无横向溢出、关键交互（AC-002 排序/外链属性、AC-003 导航/文案、AC-004 重定向、AC-005 渠道/无 #about、AC-006 无标签云、AC-001 校验错误）通过；lead 抽查原型路由（#/works、#/about、#/blog、导航高亮、无「产品」文案）正常；用户已确认原型通过 |
| 2 开发方案 | `/design` | architect | approved | 用户 / 2026-12-31 / 输入框卡片确认（「通过，按方案执行」） | `03-design/plan.md`（131 行）、`details.md`（325 行） | 首轮汇报已落盘但文件缺失，lead 校验后续派同会话写出；核心：零新依赖、沿用 products + 新增 linkUrl（必填 http/https 校验）与 sortOrder、Nginx 301 + Astro SSR stub（/products* → /works）、/works SSG、/about SSR、一处手写 SQL 迁移（加列 + download_url 回填 link_url + 渠道描述「产品更新→作品更新」）、任务 T-001～T-006 覆盖 AC-001～AC-007；用户确认 Q-D1 `/about` SSR、Q-D2 T-14a 守卫退役、Q-D3 渠道描述随迁移 UPDATE、Q-D4 动效小缺陷不纳入本期 |
| 3 开发与测试 | `/build` | fullstack-dev | done | — | 代码/测试、`05-delivery/T-001`～`T-006-report.md`、main 提交与 CI | 无用户门禁；T-001～T-006 全部完成并推送；前台全量 `pnpm test` 143 passed/0 failed/3 skipped；后台全量 `pnpm test:admin` 154 passed/5 failed（4 条为已知 Next dev RSC flake 持续复现、1 条 media-workbench 时序 flake 复跑 2/2 通过）；`typecheck`/`build` exit 0；暗色与 1440/390 双视口通过；CI 仍受 GitHub 计费阻塞待恢复后复核 |
| 4 用户验收与收尾 | `/accept` | lead + 用户 | approved | 用户 / 2026-12-31 / 对话确认（「全部通过」） | `06-acceptance/uat-checklist.md`（UAT-001～UAT-015，覆盖 AC-001～AC-007）、`06-acceptance/signoff.md` | 2026-12-31 用户执行验收并回复「全部通过」；签收单由 lead 按用户明确回复与指示代录（注明）；收尾：本 STATUS、`progress/progress-data.json` + 看板生成、`FEAT-003 roadmap` P2-6 回填、收尾文档提交 |

状态取值：`pending`（未开始）、`awaiting_user`（待用户确认）、`approved`（用户确认通过）、`changes_requested`（需返工）、`waived`（用户明确豁免或按需跳过，需备注原因）。

## 任务

| 任务 | 状态 | 报告 | 覆盖 AC | 提交 | 推送 | CI | 备注 |
|---|---|---|---|---|---|---|---|
| T-001 后台作品管理：linkUrl/sortOrder 字段 + 迁移回填 + 全量「作品」文案 | done | `05-delivery/T-001-report.md` | AC-001、AC-003（后台部分） | `30cc969`（代码/测试/迁移）、`b28285b`（报告）、`e569ca3`（回填） | 已推送 `main` | push 后单次 `gh run list` 查询时本次 run 尚未出现（列表最新为历史 GitHub 计费/额度失败 run，非代码失败）；待 T-006/可查询时复核 | 新增 `linkUrl`（必填 + http/https validate；空值在 validate 返回必填文案）+ `sortOrder`（number 可空）；labels/tab/字段/5 组件 + payload.config 文案改「作品」；手写迁移 `20261231_120000_feat006_works.ts`（4 列 + download_url 回填 link_url/version_link_url + 渠道描述「产品更新→作品更新」；down 删列+反向替换），嵌入式 PG 干净库实测 up/down/回填通过；`generate:types` 与 shared 类型已更新；`pnpm typecheck`、`pnpm build` 通过；受影响 admin specs：edit 6 passed、bulk-publish+saved-views+list-status 12 passed、version-history 5 passed、media-references 4 passed、identity+tokens 8 passed；batch A 20 passed / 2 failed（dashboard:336、navigation:102 为 Next dev RSC 瞬时错误：复跑多次、去掉 validate 仍失败、历史 T-007 日志同类，定性为既有 flake，留 T-006 复跑）；偏差：草稿保存（`?draft=true`）默认跳过服务端校验（versions.drafts 未改），非草稿/发布才 400；`sortOrder:'abc'` 被 parseFloat→空不 400；未跑全量（留 T-006） |
| T-002 /works 作品展示页（SSG + 排序 + 外链 + 空态 + SEO） | done | `05-delivery/T-002-report.md` | AC-002 | `99c553c`（代码/测试/夹具）、`be94381`（报告）、`9979dcb`/`20cfcac`（回填） | 已推送 `main` | CI run `52932920213` / `52932920215` failure（任务未启动，GitHub 计费/额度阻塞，非代码失败）；链接见报告 | 新增 `WorkCard.astro` + `works/index.astro`（SSG、排序比较器 `compareWorks`：sortOrder 升序→空按 publishedAt 降序→slug；`fetchPublishedWorks` + `fetchPublishedProducts` 兼容别名，`fetchProductForBuild` 保留待 T-005 清理）；样式追加 `.work-card` 段；夹具补 linkUrl/sortOrder + 2 条空排序 + 1 条草稿；新增 `works.spec.ts`（6 用例×双 project）；红 5 failed/1 passed → 绿 `works+harness` 22 passed、`cross-page -g T-15` 2 passed；`typecheck` 0 errors、`build` 通过（`/works/index.html` SSG 预渲染）；空态已静态构建核验（CMS 不可达无快照）并列人工步骤；偏差：cross-page T-15 计数最小适配（`/products→/works` 断言迁移留 T-005） |
| T-003 站点外壳改版：导航/页脚/首页 + 独立 /about 页 | done | `05-delivery/T-003-report.md` | AC-003（前台）、AC-005 | `bc6c04c`（代码/测试/nginx）、`dd59409`（报告） | 已推送 `main` | CI run `52935464330` / `52935464302` failure（job 未启动，GitHub 计费阻塞，非代码失败）；报告 run `52936155244` 查询时 queued | 新增 `about.astro`（SSR、渠道未配置不渲染、无 NEWSLETTER）；`SiteHeader` 导航 作品→/works、关于→/about + 移动 aria-current；`SiteFooter` props 改 `works` + 未传自取 + WORKS 列外链；首页 Hero/readout/#works/移除 #about/WorkCard；`ArticleView`/`social.ts`/`site.js` 搜索空态文案；nginx SSR 正则加 `about`；source-contract T-14a 退役（Q-D2）；新增 `about.spec.ts`、`site-copy.spec.ts` 并迁移 home-removal/cross-page/theme/harness/home-ticker；红 21 failed/4 passed/2 skipped → 绿 121 passed/3 skipped + `E2E_ABOUT_EMPTY=1` 2 passed；`typecheck` exit 0、`build` 成功；偏差：`/blog` meta/订阅文案留 T-004、`fetchPublishedProducts` 别名保留待 T-005、nginx 语法未本机校验（随 CI compose）；人工步骤：页脚无作品兜底/首页空态/`/about` 暗色走查/生产 `/about` 路由 |
| T-004 /blog 标签去重 | done | `05-delivery/T-004-report.md` | AC-006 | `2d33d9c`（代码/测试）、`bfcdfe3`（报告）、`b7bedc9`（回填） | 已推送 `main` | CI run `52937245016` / `52937244885` failure（job 未启动，GitHub 计费阻塞，非代码失败） | 删除右侧 `TAGS / 标签` 云块（保留 STATUS + NEWSLETTER）；`site.js` 删除 `[data-blog-filter-link]` 段、保留主筛选；NEWSLETTER「作品更新」+ blog meta「作品构建」；新增 `blog-dedup.spec.ts`（5 用例×双 project）并去掉 `site-copy.spec` `.aside-sub` 排除；红 3 failed/9 passed → 绿 blog-dedup+site-copy 24 passed、cross-page/theme/works 57 passed/1 skipped、about/home-removal/harness/home-ticker/source-contract 50 passed/2 skipped；`typecheck` exit 0、`build` exit 0；`.tag-cloud*` CSS 成死样式未删（plan §3.2）；未做 T-005/T-006 |
| T-005 旧路径重定向 + 部署对齐 | done | `05-delivery/T-005-report.md` | AC-004 | `8f92432`（代码/配置/测试）、`1c6e77c`（报告） | 已推送 `main` | push 后单次查询时本次 run 尚未出现（列表最新为 T-004 相关 run，计费阻塞失败） | `/products`、`/products/[slug]` 改 SSR 301 stub（`Astro.redirect('/works', 301)`）；删除无消费方 `fetchProductForBuild`/`fetchPublishedProducts` 别名；nginx 新增 `location ~ ^/products(/|$) { return 301 /works; }`；`deploy.sh` 健康检查改 `/works`(WORKS) + 新增 `/about`(ABOUT)、快照日志改作品；新增 `redirects.spec.ts`（4 用例×双 project）；红 3 failed/1 passed → 绿 8 passed；回归 11 spec 139 passed/3 skipped；`typecheck` exit 0、`build` 成功（预渲染仅 `/404.html`、`/works/index.html`）；nginx/deploy 书面复核；人工步骤：生产 curl -I `/products`/`/products/navalism` 301 与 `/api/products` 不受影响 |
| T-006 收尾回归与工程门槛（全量一次） | done | `05-delivery/T-006-report.md` | AC-007 | `03b8b38`（测试：/works、/about 暗色冒烟）、`714756b`（报告） | 已推送 `main` | push 后单次查询时本次 run 尚未出现（列表最新：Progress Dashboard run `52942511596` success + Dependabot failure） | `pnpm test` 143 passed/0 failed/3 skipped；`pnpm test:admin` 154 passed/5 failed（`dashboard.spec.ts:336`、`navigation.spec.ts:102` × desktop+laptop = 4 条已知 Next dev RSC flake，复跑 4/4 仍失败；`media-workbench.spec.ts:356` desktop 单次时序 flake，复跑 2/2 通过）；`typecheck`/`build` exit 0；新增 `/works`、`/about` 暗色冒烟；AC-001～AC-007 验证汇总与人工验收步骤见报告 §5；建议 lead 决策是否另立 `/bug` 排查 RSC flake |

## 待确认问题（已确认，无阻塞）

- 待用户决定：后台全量 4 条既有 Next dev RSC flake（`dashboard.spec.ts:336`、`navigation.spec.ts:102` × desktop+laptop，复跑 4/4 仍失败，非 FEAT-006 文案/校验断言，历史 T-007 日志同类）是否另立 `/bug` 排查（候选：Next dev RSC prefetch/chunk、admin 路由反复客户端导航、admin-e2e 改用生产构建）。
- Q-D1 `/about` 渲染方式：**已确认 SSR**（2026-12-31 输入框卡片；需 nginx SSR 正则加 `about`）。
- Q-D2 `source-contract.spec.ts` T-14a「SiteFooter 零 diff」历史守卫：**已确认退役**（其余 CSS 契约保留）。
- Q-D3 渠道描述「产品更新」生产数据：**已确认随迁移 UPDATE 为「作品更新」**。
- Q-D4 生产既有动效小缺陷（`.post-item` padding 过渡、`.btn-green` 彩色投影）：**已确认不纳入本期**。
- Q-D5（仅告知，非阻塞）：FEAT-005 T-007 已有产物（`05-delivery/T-007-report.md`、`VersionHistoryEntry` 等，回填区 pending），已在 FEAT-005 STATUS 标记待核对；待恢复 FEAT-005 时处理。

## 当前风险 / 阻塞

- R-1 已处理：T-001 内统一补齐建 products 数据的 linkUrl；后续新写 admin E2E 建作品数据需带合法 `linkUrl`。
- R-2 待 T-003 处理：`source-contract.spec.ts` T-14a「SiteFooter 零 diff」历史守卫退役（Q-D2 已确认）。
- R-7 待 T-003 处理：`/about` SSR 需 nginx 正则加 `about`，漏改则生产 404。
- RSC flake：`dashboard.spec.ts:336`、`navigation.spec.ts:102` 在 desktop 项目复现 Next dev RSC 瞬时错误（validate 二分排除与本期改动无关；历史 T-007 日志同类），留 T-006 全量/CI 复跑确认，若持续复现另立 `/bug`。
- 草稿保存（`?draft=true`）默认跳过服务端校验（`versions.drafts.validate` 未开启，按方案未改）；发布/非草稿才触发 linkUrl 校验。旧草稿若无 downloadUrl 则 linkUrl 为空，下次编辑/发布触发必填（预期治理行为）。
- CI：GitHub Actions 计费/额度阻塞仍在（历史 run 启动即失败）；本次 push 的 run 单次查询时尚未出现，待 T-006/可查询时复核。
- FEAT-005 暂停（用户 Q-008 先做 FEAT-006）；T-007 已有产物（`ace8fe8` 已推送）待恢复时核对。
- 生产既有动效小缺陷不纳入本期（Q-D4 已确认）。

## 收尾记录（验收通过后填写）

- 验收结论：**通过**（用户 2026-12-31 对话回复「全部通过」；签收单 `06-acceptance/signoff.md` 由 lead 按用户明确回复与指示代录）。
- 交付摘要：FEAT-006 主站展示改版完成——①AC-001 后台作品管理（沿用 `products` 集合改「作品」口径，新增 `linkUrl` 必填 http/https 校验与 `sortOrder`，手写迁移 `20261231_120000_feat006_works.ts` 加列 + `download_url` 回填 `link_url`/版本表 + 渠道描述「产品更新→作品更新」，全量后台「作品」文案，受影响 admin E2E 同步）；②AC-002 `/works` 作品展示页（SSG、排序比较器、外链新窗口 `rel=noopener noreferrer`、空态、SEO）；③AC-003 全站「作品」口径与导航/页脚/首页 `#works`（Hero「查看作品」、readout `WORKS`、移除 `#about`）；④AC-004 旧 `/products`、`/products/<slug>` 301 → `/works`（Nginx + Astro SSR stub）与 `deploy.sh` 对齐（健康检查 `/works`、`/about`）；⑤AC-005 独立 `/about` 页（SSR、简介/理念引言/关注渠道、渠道未配置不渲染、无 NEWSLETTER）；⑥AC-006 `/blog` 删除右侧标签云（保留左侧筛选、STATUS、NEWSLETTER）；⑦AC-007 回归与工程门槛（`pnpm test` 143 passed/0 failed/3 skipped；`pnpm test:admin` 154 passed/5 failed；`pnpm typecheck`、`pnpm build` exit 0；暗色与 1440/390 双视口通过）。
- 关键提交：`30cc969`（T-001）、`99c553c`（T-002）、`bc6c04c`（T-003）、`2d33d9c`（T-004）、`8f92432`（T-005）、`03b8b38`（T-006）；报告 `05-delivery/T-001-report.md`～`T-006-report.md`。
- 遗留事项 / 后续建议：① GitHub Actions 计费/额度阻塞已恢复（`714756b` 的 CI run `52942684573` success、Build & Deploy run `52942684651` success）；线上复核通过：`https://aicoglab.com/works` 200（含 navalism 卡片、外链 `https://navalism.aicoglab.com/` + `rel="noopener noreferrer"`）、`/about` 200（含引言与关注渠道）、`/products`、`/products/navalism`、`/products/unknown-slug` 均跳转 `/works/`、`/api/products` 200；`/blog` 无 `tag-cloud` 且无「产品更新」文案；生产迁移回填按 UAT-003 可与后台记录核对；② 后台全量 admin E2E 残留 4 条既有 Next dev RSC flake（`dashboard.spec.ts:336`、`navigation.spec.ts:102` × desktop+laptop，非本期断言/校验失败，复跑仍复现），是否另立 `/bug` 待定；1 条 `media-workbench.spec.ts:356` 时序 flake 复跑通过；③ `/works` 为 SSG，线上发布/修改作品后需重新构建；④ 生产既有动效小缺陷与 `.tag-cloud*` 死样式按方案不纳入；⑤ FEAT-005 暂停待续（T-007 已有产物待核对，T-008～T-010 未做）；⑥ `progress/progress-data.json` 已新增 M3-29 并移除已完成的 P2-6 立项待办、新增 CI 恢复后复核待办，看板已生成。
- 收尾提交：`f0cd4b2`（`docs(FEAT-006): close out acceptance records, delivery docs and progress board [FEAT-006]`，26 文件：FEAT-006 文档/原型/看板 + FEAT-003 roadmap P2-6 回填）已推送 `main`。

## 事件日志

- 2026-12-31：用户在内置浏览器对线上 aicoglab.com 提出三条批注（作品 vs 产品、博客标签重复、首页 `#about` 内容与标题不联动）；lead 核实仓库代码与线上数据（`products` 集合、navalism 记录、`/blog` 两处标签、首页 `#about` 结构）并与用户讨论；用户输入框卡片确认 Q-001 沿用 products 改造、Q-002 列表直达子站、Q-003 独立 /about 页、Q-004 删右侧标签块。创建 FEAT-006 工作区与 `00-intake/intake-sheet.md`（AC-001～AC-007 草稿），阶段 0 = awaiting_user，等待 Q-005～Q-008 确认。
- 2026-12-31：用户输入框卡片确认 Q-005 合并为一个 FEAT-006、Q-006 需要 UI 原型、Q-007 认可 AC-001～AC-007、Q-008 先做 FEAT-006（FEAT-005 暂停在 T-006，T-007～T-010 待续）。阶段 0 需求受理 = approved（确认人：用户，方式：输入框卡片确认）；更新 intake-sheet「用户确认结果」与 STATUS。建议 `/proto FEAT-006`。
- 2026-12-31：用户执行 `/proto FEAT-006`；lead 校验阶段 0 = approved 且需要原型，派发 prototype-designer（会话 ses_d35275b36ffePc8Vfv1TQxf6lE）制作可点击 HTML 原型与 `02-prototype/` 文档，阶段 1 = in_progress。
- 2026-12-31：prototype-designer 首轮返回未完成（已产出 6 个原型文件与 `unslop/chart.md`，缺检测器收尾/浏览器实测/flow·interaction-spec·design-notes/visit 记录）；lead 校验后同会话续派补齐。
- 2026-12-31：prototype-designer 续跑完成：产出 `prototypes/FEAT-006/`（6 文件）与 `02-prototype/`（flow.md、interaction-spec.md、design-notes.md、unslop/chart.md、unslop/visits/2026-12-31-1510-feat-006-prototype.md、screenshots 5 张）；unslop 检测首轮 17 → 终轮 0（lead 复跑确认 filesScanned 6、findings 0）；Playwright 实测 0 pageerror/0 console.error、1440/375 无溢出、AC-001～AC-006 关键交互通过；lead 抽查原型路由与导航高亮正常。阶段 1 = awaiting_user；待确认问题（非阻塞，方案阶段定夺）：重定向机制（Astro redirects vs Nginx）、navalism 简介以 CMS 实际 summary 为准、封面占位策略、生产既有动效小缺陷是否顺带优化。建议确认通过后 `/design FEAT-006`。
- 2026-12-31：用户回复「原型通过」。阶段 1 原型 = approved（确认人：用户，方式：对话确认）。更新 STATUS；建议 `/design FEAT-006`。
- 2026-12-31：用户执行 `/design FEAT-006`；lead 校验需求确认与原型均已 approved，派发 architect（加载 tech-design）产出 `03-design/plan.md` 与 `details.md`，阶段 2 = in_progress。
- 2026-12-31：architect 首轮汇报已落盘但 lead 校验发现 `03-design/` 缺失（写入失败）；同会话续派后实际写出 `03-design/plan.md`（131 行）与 `details.md`（325 行）。lead 校验：plan 含技术栈/选型、功能改动影响、任务拆分 T-001～T-006（AC-001～AC-007 全覆盖、依赖无环）、风险；details 含接口/数据模型/迁移回滚/测试策略/ADR/上线回滚。同步任务表到 STATUS；阶段 2 = awaiting_user，待用户确认核心方案与 Q-D1～Q-D4。
- 2026-12-31：用户输入框卡片确认：「通过，按方案执行」；Q-D1 `/about` SSR、Q-D2 T-14a 守卫退役、Q-D3 渠道描述随迁移 UPDATE、Q-D4 动效小缺陷不纳入本期。阶段 2 开发方案 = approved（确认人：用户，方式：输入框卡片确认）。建议 `/build FEAT-006 T-001`。
- 2026-12-31：用户执行 `/build FEAT-006 T-001`；lead 校验阶段 2 = approved，派发 fullstack-dev（加载 tdd-implementation）实施 T-001（后台作品管理：linkUrl/sortOrder 字段、迁移回填、全量「作品」文案、受影响 admin E2E），T-001 状态 doing。
- 2026-12-31：T-001 经三轮续跑完成交付：提交 `30cc969`（代码/测试/迁移，26 文件）、`b28285b`（报告）、`e569ca3`（回填）已推送 main；`05-delivery/T-001-report.md` 已校验（红→绿证据、迁移 up/down/回填实测、typecheck/build、偏差与 RSC 定性、CI 状态）。T-001 = done；RSC flake（dashboard:336、navigation:102）留 T-006 复跑确认。下一任务 T-002。
- 2026-12-31：用户执行 `/build FEAT-006 T-002`；lead 校验依赖 T-001 done，派发 fullstack-dev（加载 tdd-implementation）实施 T-002（`/works` 作品展示页：SSG + 排序比较器 + 外链 + 空态 + SEO + 夹具/works.spec），T-002 状态 doing。
- 2026-12-31：T-002 完成交付：提交 `99c553c`（代码/测试/夹具）、`be94381`（报告）、`9979dcb`/`20cfcac`（回填）已推送 main；`05-delivery/T-002-report.md` 已校验。T-002 = done；CI run `52932920213`/`52932920215` 因 GitHub 计费阻塞失败（非代码失败）。下一任务 T-003。
- 2026-12-31：用户执行 `/build FEAT-006 T-003`；lead 校验依赖 T-002 done，派发 fullstack-dev（加载 tdd-implementation）实施 T-003（导航/页脚/首页改版 + 独立 /about 页、nginx about SSR、about/site-copy spec 与受影响前台测试更新），T-003 状态 doing。
- 2026-12-31：T-003 首轮子代理无文字汇报但已提交并推送代码 `bc6c04c`；lead 核查后同会话续派补齐验证与报告：提交 `dd59409`（报告）已推送；`05-delivery/T-003-report.md` 已校验（红→绿、121 passed/3 skipped、E2E_ABOUT_EMPTY=1 2 passed、typecheck/build 通过、CI 计费阻塞、偏差与人工步骤）。T-003 = done。下一任务 T-004。
- 2026-12-31：用户执行 `/build FEAT-006 T-004`；lead 校验依赖 T-003 done，派发 fullstack-dev（加载 tdd-implementation）实施 T-004（/blog 标签去重 + site.js 清理 + blog-dedup.spec + site-copy 排除项清理），T-004 状态 doing。
- 2026-12-31：T-004 完成交付：提交 `2d33d9c`（代码/测试）、`bfcdfe3`（报告）、`b7bedc9`（回填）已推送 main；`05-delivery/T-004-report.md` 已校验（红→绿 24 passed、回归 57+50 passed、typecheck/build 通过、CI 计费阻塞）。T-004 = done。下一任务 T-005。
- 2026-12-31：用户执行 `/build FEAT-006 T-005`；lead 校验依赖 T-002/T-003 done，派发 fullstack-dev（加载 tdd-implementation）实施 T-005（`/products` 与 `/products/[slug]` 改 301 stub、nginx `/products*` 301、`deploy.sh` 对齐、清理无消费方 cms 函数、`redirects.spec` 与受影响前台测试），T-005 状态 doing。
- 2026-12-31：T-005 完成交付：提交 `8f92432`（代码/配置/测试）、`1c6e77c`（报告）已推送 main；`05-delivery/T-005-report.md` 已校验（红→绿、回归 139 passed/3 skipped、typecheck/build、nginx 复核、人工步骤）。T-005 = done。下一任务 T-006（收尾全量回归 + CI 回填）。
- 2026-12-31：用户执行 `/build FEAT-006 T-006`；lead 校验依赖全部 done，派发 fullstack-dev（加载 tdd-implementation）执行收尾全量回归（`pnpm test` + `pnpm test:admin` 各一次、typecheck/build、暗色/双视口复核、CI 单次回填、汇总人工验收步骤），T-006 状态 doing。
- 2026-12-31：T-006 完成交付：提交 `03b8b38`（测试：/works、/about 暗色冒烟）、`714756b`（报告）已推送 main；`05-delivery/T-006-report.md` 已校验。前台全量 143 passed/0 failed/3 skipped；后台全量 154 passed/5 failed（4 条已知 RSC flake 持续复现 + 1 条 media-workbench 时序 flake 复跑 2/2 通过）；typecheck/build exit 0。阶段 3 = done；建议 `/accept FEAT-006`（RSC flake 是否另立 `/bug` 待用户决定）。
- 2026-12-31：用户执行 `/accept FEAT-006`；lead 校验 T-001～T-006 均已提交推送、CI 阻塞已记录；撰写 `06-acceptance/uat-checklist.md`（UAT-001～UAT-015，覆盖 AC-001～AC-007，含运行方式/冒烟建议/已知限制）与 `06-acceptance/signoff.md`（未预填结论）；阶段 4 = awaiting_user，等待用户亲自执行验收并回复通过/不通过。
- 2026-12-31：用户回复「全部通过」。阶段 4 用户验收 = approved（确认人：用户，方式：对话确认）；lead 按用户明确回复代录 `06-acceptance/signoff.md`（注明），写收尾记录；更新 `progress/progress-data.json`（新增 M3-29 done、更新 nextSteps）并运行 `pnpm progress:generate`/`pnpm progress:check`；回填 `FEAT-003/05-delivery/roadmap.md` P2-6 已完成记录；启动 fullstack-dev 做纯文档收尾提交推送。
- 2026-12-31：收尾纯文档提交 `f0cd4b2` 已推送 main（26 文件：FEAT-006 文档/原型/看板 + FEAT-003 roadmap）。CI 恢复：`714756b` 的 CI run `52942684573` success、Build & Deploy run `52942684651` success。lead 线上复核（内置浏览器 fetch）：`/works` 200（含 navalism 卡片、外链 `https://navalism.aicoglab.com/` + `rel="noopener noreferrer"`）、`/about` 200（含引言与关注渠道）、`/products`、`/products/navalism`、`/products/unknown-slug` 均跳转 `/works/`、`/api/products` 200；`/blog` 无 `tag-cloud` 且无「产品更新」。FEAT-006 收尾完成。
