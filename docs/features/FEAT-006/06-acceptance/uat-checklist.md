# FEAT-006 验收清单（UAT Checklist）

- 功能：FEAT-006 · 主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重
- 日期：2026-12-31
- 基线版本：`main` 分支提交 `714756b`（T-001～T-006 全部完成并推送；代码最新变更 `03b8b38`，报告 `714756b`）
- 自动化证据：`pnpm test` 前台全量 143 passed / 0 failed / 3 skipped；`pnpm test:admin` 后台全量 154 passed / 5 failed（4 条为既有 Next dev RSC flake：`dashboard.spec.ts:336`、`navigation.spec.ts:102` × desktop/laptop，定向复跑仍复现；1 条 `media-workbench.spec.ts:356` 时序 flake 复跑 2/2 通过）；`pnpm typecheck`、`pnpm build` exit 0；各任务证据见 `05-delivery/T-001-report.md`～`T-006-report.md`
- 验收说明：本清单由 lead 起草；**所有「实际结果 / 结论 / 备注」列留空，由你本人填写**（通过 / 不通过 / 阻塞），lead 不代填、不代签。
- 范围口径：AC-001～AC-007 以 `00-intake/intake-sheet.md` 与已确认原型/方案为准；文章正文/摘要中的「产品」字样属内容，不在 AC-003「界面文案」范围（原型 design-notes §6-7）。

## 运行方式（任选其一）

1. **本地运行（推荐）**：
   - 仓库根目录执行 `pnpm dev`（自动启动嵌入式 PostgreSQL + CMS `http://localhost:3000` + Web `http://localhost:4321`）
   - 前台：<http://localhost:4321>；后台：<http://localhost:3000/admin>（首次访问会引导创建管理员）
   - 本地为开发模式：`NODE_ENV !== production` 时 Payload 自动同步 schema（无需手工迁移）；`/works` 在 `astro dev` 下实时读取 CMS；本地库为 `.pgdata/`，与后台 E2E 专用 `tests/.output/pgdata` 互不影响
2. **线上核对（可选，需新版已部署；CI 受 GitHub 计费阻塞，部署状态以实际为准）**：
   - 前台 <https://aicoglab.com>；后台 <https://aicoglab.com/admin>（用你的生产管理员账号登录；请避免改动真实内容，或改后恢复原值）
   - 部署后请先确认线上为最新版本（硬刷新一次）

> 所有「实际结果 / 结论 / 备注」由你本人填写；lead 不代填。

## 验收项（AC → UAT 对照）

| UAT | 覆盖 AC | 前置条件 | 操作步骤 | 预期结果 | 实际结果 | 结论 | 备注 |
|---|---|---|---|---|---|---|---|
| UAT-001 | AC-001 | 已登录后台 | 1) 打开 `/admin` 查看 Dashboard 统计卡<br>2) 进入「内容 → 作品」列表（路径 `/admin/collections/products`）<br>3) 点「新建作品」查看编辑页 tabs 与字段<br>4) 查看旧字段（定价/下载/视频/详细介绍/截图等）是否仍在 | Dashboard 显示「作品总数」「文章 / 作品」；列表标题/文案为「作品」、主按钮「新建作品」；编辑页 tabs 为「作品信息 / 发布 / SEO」，字段标签「作品名称」「作品链接」「排序」「作品截图」；`作品链接` 标必填、`排序` 为数字输入；旧字段保留可编辑并有「旧字段（保留）：前台作品页不消费」说明 |  |  |  |
| UAT-002 | AC-001 | 后台作品新建/编辑页 | 1) 只填作品名称与 slug，作品链接留空 → 保存/发布<br>2) 作品链接依次填 `ftp://x`、`javascript:alert(1)`、`navalism.aicoglab.com`、`https://` → 保存<br>3) 填入合法链接（如 `https://navalism.aicoglab.com/`），排序填 `10` → 保存草稿 → 重新打开确认回显 → 发布 | 留空/非法链接被拒绝：字段下方出现中文错误（必填文案或「作品链接需以 http:// 或 https:// 开头，且为合法 URL…」），已填内容保留；合法 https 链接 + 排序保存/发布成功且回显正确 |  |  |  |
| UAT-003 | AC-001 | 新版已部署到线上；生产迁移已执行（cms 容器启动自动执行）；线上后台 | 1) 打开线上后台作品列表查看 navalism 记录<br>2) 查看「作品链接」<br>3) 打开 设置 → 站点设置（SiteSettings）→ 社交渠道，查看公众号渠道描述 | navalism 保留且「作品链接」已回填为 `https://navalism.aicoglab.com/`（来自原 downloadUrl）；渠道描述中原「产品更新」已变为「作品更新」；旧字段未丢失 |  |  |  |
| UAT-004 | AC-002 | 本地或线上至少 2 条已发布作品（可后台新建：A 排序=1，B 排序=2 或留空），另建 1 条草稿作品 | 1) 访问 `/works`<br>2) 检查卡片顺序<br>3) 检查卡片内容（封面/序号/时间/名称/标签/简介）<br>4) 点「访问作品 ↗」<br>5) 查看页面 title / address<br>6) 检查草稿作品是否出现 | `/works` 正常（200）；已发布作品按「排序」值升序（值小在前；排序留空/相同按发布时间倒序），草稿不出现；卡片含封面（无封面用占位画）、`W-01…` 序号、时间、作品名与首个标签、简介（CMS 实际 `summary`，空则「作品简介即将补充。」）、标签；「访问作品 ↗」指向作品链接、新窗口打开且带 `rel="noopener noreferrer"`；title/description/canonical 为作品口径（canonical `https://aicoglab.com/works`） |  |  |  |
| UAT-005 | AC-002 | 本地库无已发布作品（请勿影响线上；可用干净本地库或临时取消发布本地作品） | 1) 本地 `pnpm dev`，确保本地无已发布作品<br>2) 访问 `http://localhost:4321/works` | 显示空态面板「还没有已发布作品」+ 说明 + 动作「前往作品管理」「回到首页」+ 占位插画；页头 `WORKS // 00`；无 404/控制台报错。发布作品后（本地即时；生产 SSG 需重新构建）卡片出现 |  |  |  |
| UAT-006 | AC-002、AC-003 | 新版已部署到线上 | 1) 访问 `https://aicoglab.com/works`<br>2) 找到 navalism 卡片<br>3) 检查简介、标签与「访问作品 ↗」<br>4) 点击按钮 | navalism 卡片显示 CMS 实际 summary 与标签「研究学习」；「访问作品 ↗」`href=https://navalism.aicoglab.com/`、新窗口打开；点击到达 navalism 子站正常；未配置封面时显示占位画 |  |  |  |
| UAT-007 | AC-003 | 可访问 `/`、`/works`、`/about`、`/blog`；桌面 1440 与移动 375–390 | 1) 检查顶部导航（桌面 + 移动菜单）：首页 / 作品 / 文章 / 关于<br>2) 依次进入 `/works`、`/about` 观察当前项高亮<br>3) 首页 Hero 按钮与 readout<br>4) 首页 `#works` 作品区卡片<br>5) 页脚 SITEMAP 与 `WORKS / 作品` 列<br>6) 点击站内搜索按钮查看空态提示<br>7) 浏览 `/`、`/works`、`/about`、`/blog` 可见界面文字（不含文章正文/摘要） | 导航「作品→/works」「关于→/about」，当前页高亮（桌面+移动，`aria-current`）；首页主按钮「查看作品 ↓」→ `/works`、readout `WORKS`、`#works` 卡片可到达作品；页脚 SITEMAP 与 `WORKS / 作品` 列正确（作品名外链新窗口、「全部作品 ↗」→ `/works`）；搜索空态文案为「文章列表与作品索引」；前台可见界面文案不再出现「产品」 |  |  |  |
| UAT-008 | AC-004 | 本地 `pnpm dev` 或线上已部署 | 1) 浏览器访问 `/products`<br>2) 访问 `/products/navalism` 与 `/products/unknown-slug`<br>3) 命令行确认状态码（本地 `curl.exe -I http://localhost:4321/products`；线上 `curl.exe -I https://aicoglab.com/products` 等）<br>4) 线上确认 `/api/products` 200 | `/products`、`/products/`、`/products/<slug>`（含未知 slug）均 301（本地 SSR stub / 生产 Nginx）并跳转 `/works`，最终页 `/works` 卡片正常、无 404；`Location` 为 `/works`；`/api/products` 不受影响（200） |  |  |  |
| UAT-009 | AC-005 | 可访问 `/`、`/about`、`/works`、`/blog` | 1) 点导航「关于」或访问 `/about`<br>2) 检查页面内容（引言/简介/关注渠道）<br>3) 回首页检查原 `#about` 内容是否已移除<br>4) 遍历 `/`、`/about`、`/works`、`/blog` 查看订阅占位出现位置<br>5) 查看 `/about` 地址、标题与导航高亮 | `/about` 200：含理念引言「科技能让你造出东西，人文精神能确保你的内核是稳定的。」、站点简介（「左手人文，右手科技」「记录作品构建…」+ 四条原则）、关注渠道（SiteSettings `about` placement 的公众号二维码与更多渠道链接）；导航「关于」高亮（桌面+移动）；首页不再出现 `#about` 区块；订阅占位全站仅 `/blog` 侧栏一处；canonical `https://aicoglab.com/about` |  |  |  |
| UAT-010 | AC-005 | 已登录后台（本地优先；线上请谨慎并恢复原值） | 1) 后台 设置 → 站点设置 → 社交渠道：关闭或清空 `about` placement 全部渠道<br>2) 保存后刷新 `/about`<br>3) 恢复配置并刷新 `/about` | 渠道未配置时 `/about` 整个「关注渠道」区块不渲染（无二维码/无更多渠道/无空占位），引言与站点简介仍正常；恢复配置后刷新即恢复（SSR 实时） |  |  |  |
| UAT-011 | AC-006 | 可访问 `/blog`（本地或线上） | 1) 打开 `/blog` 查看右侧栏<br>2) 查看左侧「按标签筛选」<br>3) 点几个标签与「全部」观察列表/高亮/计数<br>4) 查看 NEWSLETTER 文案<br>5) 确认无第二个标签筛选入口 | 右侧栏仅 `STATUS / 状态` 与 `NEWSLETTER / 每月一封`，无 `TAGS / 标签` 标签云；左侧「按标签筛选」为唯一标签入口（全部 + 各标签计数），点击可过滤并更新高亮/计数/sr-only 播报，点「全部」恢复；NEWSLETTER 文案为「作品更新、构建日志…」；控制台无报错 |  |  |  |
| UAT-012 | AC-007 | 浏览器（桌面 1440、移动 375–390 视口模拟） | 1) 在 `/`、`/works`、`/about`、`/blog` 切换亮色/暗色主题<br>2) 在 1440 与 375–390 宽度检查横向滚动<br>3) 移动宽度打开汉堡菜单，检查「作品」「关于」高亮与跳转 | 亮/暗切换后页面正常可读；1440 与 375–390 无横向滚动；移动菜单可开合且当前项高亮/`aria-current` 正确 |  |  |  |
| UAT-013 | AC-007 | 本地 `pnpm dev` 或线上 | 1) `/blog` 打开一篇文章详情、返回列表<br>2) 访问不存在路径查看 404<br>3) 查看首页「最近写下」<br>4) 刷新各页检查控制台 | 文章列表/详情正常、返回列表可用；404 页面正常；首页「最近写下」正常；无页面报错 |  |  |  |
| UAT-014 | AC-007 | 仓库依赖已安装；本地（可选，开发者） | 1) 查看 `05-delivery/T-006-report.md` §2 全量结果<br>2) （可选）运行 `pnpm typecheck`、`pnpm build`、`pnpm test`<br>3) （可选）运行 `pnpm test:admin`（耗时较长） | 报告记录 `pnpm test` 143 passed / 0 failed / 3 skipped、`typecheck`/`build` exit 0；`pnpm test:admin` 154 passed / 5 failed（4 条既有 Next dev RSC flake + 1 条时序 flake 复跑 2/2 通过）；本地复跑与报告一致或记录差异 |  |  |  |
| UAT-015 | AC-004、AC-005、AC-007 | 新版已部署（`deploy/deploy.sh` 或 GitHub Actions 恢复后） | 1) 部署日志确认：cms 容器自动迁移成功、快照生成作品口径、健康检查 `/works`（WORKS）与 `/about`（ABOUT）通过<br>2) 服务器 `nginx -t` 通过<br>3) `curl.exe -I https://aicoglab.com/products` 与 `/products/navalism` → 301 `Location: /works`；`/api/products` 200<br>4) 线上 `/works`、`/about`、`/blog` 走查（同 UAT-006/009/011）<br>5) GitHub 计费/额度恢复后查看本次合并后的 `CI` 与 `admin-e2e` 结果 | 迁移成功并按 UAT-003 完成回填；健康检查与 `nginx -t` 通过；`/products*` 301→`/works`、`/api/products` 正常；线上页面符合预期；CI（`verify`/compose 校验与 `admin-e2e`）通过或如实记录阻塞 |  |  |  |

## 冒烟 / 探索性检查建议

- 浏览器控制台：在 `/`、`/works`、`/about`、`/blog`、`/admin` 抽查无红色报错。
- 外链属性：DevTools 查看「访问作品 ↗」与页脚作品链接均有 `target="_blank"`、`rel="noopener noreferrer"`。
- 移动导航键盘操作：Tab 可到达菜单、Esc 可关闭（如实现）；焦点可见。
- 主题首屏不闪变（既有 `theme.spec` 已覆盖，可人工刷新确认）。
- 站内搜索按钮（即将上线提示）与页脚备案信息未回归。

## 已知限制 / 备注（非阻塞，供验收参考）

- **后台全量 admin E2E 残留 4 条既有 Next dev RSC flake**：`dashboard.spec.ts:336`、`navigation.spec.ts:102` × desktop/laptop（Next dev 错误边界 + `enqueueModel` / `read only property 'i18n'`；历史 T-007 日志同类，T-001 已做 validate 二分排除与本期校验改动无关），T-006 复跑仍 4/4 复现；另 1 条 `media-workbench.spec.ts:356` 时序 flake 复跑 2/2 通过。是否另立 `/bug` 排查由你决定。
- **CI（GitHub Actions）计费/额度阻塞**：历史 run 多在启动阶段失败（job 未启动，非代码失败）；如验收时已恢复，请按 UAT-015 复核。
- **`/works` 为 SSG**：线上后台发布/修改作品后需重新构建才可见（与旧产品页一致）；本地 `pnpm dev` 实时可见。
- **旧产品详情页已取消**：`/products/*` 全部 301 到 `/works`（无独立作品详情页，Q-002 已确认）。
- **纯静态托管 dist（无 nginx 也无 node）**：`/products*` 的 SSR stub 不在静态产物内会 404；本项目部署链路恒有 nginx + web 容器，不覆盖该假想形态。
- **未纳入本期**：生产既有动效小缺陷（`.post-item` padding 过渡、`.btn-green` 彩色投影，Q-D4 已确认不纳入）；`.tag-cloud*` 等死样式按方案保留不删；`E2E_ABOUT_EMPTY=1` 渠道未配置自动化用例在全量中 skip（T-003 已单独跑 2 passed）。
- **FEAT-005 暂停**：本期未推进 FEAT-005 任务（Q-008）；后台版本历史等既有代码仅同步文案。
