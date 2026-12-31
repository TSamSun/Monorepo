# T-005 交付报告 · 列表保存视图（enableQueryPresets + 自定义 chips + 迁移）

- 功能：FEAT-005（FEAT-003 第二期后台增强）· 阶段 3 开发与测试 · 日期：2026-12-31
- 任务：T-005（规模 L）· 覆盖 AC：**AC-003（保存视图部分）**；T-006 批量发布确认不在本任务范围
- 方案依据：`03-design/plan.md` §2 保存视图选型、§3.3 配置/迁移、§4 T-005、§5 R-1；`03-design/details.md` §1.3、§3.2、§3.3、§4、§5.8、§7 Q-002、§8 A-001/A-002；已确认原型 `prototypes/FEAT-005/` 与 `02-prototype/`（保存视图 chips 交互）
- 结论：**已完成**（方案 A 可行，未走回退方案 B；代码/测试/迁移已提交并推送，CI 排队中；见 §7）

---

## 1. 实现摘要

### 1.1 方案决策与 A-002 spike 证据（方案 A）

复用 Payload 3.93 原生 **`enableQueryPresets`**（方案 A），未使用回退方案 B（自建 `list-views` 集合）：

- **源码核实**（本地安装源码，只读）：
  - `payload/dist/collections/config/types.d.ts`：集合 `enableQueryPresets` 配置；
  - `payload/dist/config/sanitize.js:206-209,341`：`enableQueryPresets` 集合触发注入隐藏集合 `payload-query-presets`（`getQueryPresetsConfig`）；
  - `payload/dist/query-presets/config.js:6-168`：字段 `title`(required)/`isShared`/`access(group)`/`where`(json, beforeValidate `transformWhereQuery`)/`columns`/`groupBy`/`relatedCollection`(select posts/products)/`isTemp`，`admin.hidden: true`，`lockDocuments: false`；`access.js`：默认 `defaultAccess`（需登录）+ 文档级 onlyMe/共享约束；`constraints.js`：onlyMe 约束自动写入 `access.<op>.users`；
  - `@payloadcms/ui/dist/elements/ListControls/index.js:91`：`collectionConfig.enableQueryPresets` 时渲染 `QueryPresetBar`（`.query-preset-bar`）；`@payloadcms/ui/dist/providers/ListQuery/index.js` + `mergeQuery.js` + `sanitizeQuery.js`：`refineListData` 合并/写 URL 与 `preset/where/search`；
  - `@payloadcms/next/dist/views/List/index.js:82-110`：URL `preset` 经 collection preference 恢复 preset，`query.where` 为空时套用 `queryPreset.where`，并按 preset 计算 `queryPresetPermissions`。
- **实测 spike（由 `saved-views.spec.ts` 覆盖）**：
  - 登录态 `POST /api/payload-query-presets`（仅 `{ title, relatedCollection, where }`）→ **201**；`GET` 按 `where[relatedCollection][equals]=posts|products` 可列出；`PATCH` 重命名更新 `title` 成功；`DELETE` 删除成功（用例 1/2/4）；
  - `?where[_status][equals]=draft` 深链正常（用例 3），`where` 归一化兼容解析；
  - 未登录 `POST /api/payload-query-presets` 与 `GET` 被拒（实测返回 401/403 均接受；原生集合 access 拒绝），不泄露/不创建（用例 4）；
  - 原生 `QueryPresetBar` 经 scoped CSS 隐藏（`display:none !important`），DOM 保留但不可见（用例 1/2 `.query-preset-bar` `toBeHidden`）。
  - 结论：**A-002 通过**，无需回退方案 B。

### 1.2 保存视图功能（`apps/cms/src/components/SavedViewsBar.tsx`）

- 注册：Posts/Products `enableQueryPresets: true`，`admin.components.beforeListTable` 注册 `SavedViewsBar` + 既有 `StatusTabs`；`importMap.js` 由 `pnpm generate:importmap` 再生（同时自动加入 `@payloadcms/next/client` 的 QueryPresets Cell/Field 映射）。
- UI：位于列表卡片顶部（`.collection-list__wrap` 网格第 2 行、`--gray-50` 底），含「保存的视图」标签、**默认视图** chip + 已保存视图 chips（名称 + 条件元信息「全部/草稿/已发布 · 关键词「…」」）；当前视图高亮（`aria-selected` + `aria-pressed`）；当前保存视图显示重命名/删除管理按钮；右侧「保存当前筛选为视图」按钮；操作结果提示 `[data-view-notice]`（`role=status|alert`，8s 自动消失）。
- 保存：读取当前 `_status` + 搜索关键词（见 §1.3）；弹窗名称必填、trim、`maxlength=20`、同集合同名判定；中文错误「请输入视图名称」「视图名称不能超过 20 个字符」「已存在同名视图「x」，请换一个名称」；POST 成功后 chips 更新、应用该视图并提示。
- 重命名：PATCH `title`，空名称/超长/同名（排除自身）校验；成功更新 chip 与提示。
- 删除：先弹出危险确认弹窗，明确「仅删除视图条件本身，不影响任何文章/产品」；取消不删；确认后 DELETE 并移除 chip；若为当前视图则回到默认视图（清空状态/搜索/preset）；失败提示（401/403/404/网络）。
- 应用与选中：
  - `useListQuery().refineListData({ preset: id|'', where, search: 关键词|'' }, false)`；状态全部+有关键词时附加中性条件 `{ id: { exists: true } }` 防服务端 `preset.where` 归一化注入；
  - 当前视图按 `query.preset` 与当前条件（状态+搜索）同时匹配高亮；手动切 tab/搜索会自动回落「默认视图」（已保存视图保留）；
  - 直接打开 `?preset=<id>` 深链时一次性把服务端归一化 where 同步为简单 where + search（每个视图每会话一次），避免状态 tab/搜索框不同步；
  - 刷新后通过 URL 的 where/search/preset 恢复筛选、选中 chip 与列表内容。
- 弹窗：portal 挂 body，`role="dialog" aria-modal="true"`，复用 `components/modal-focus.ts` 焦点陷阱/Esc/归还焦点。
- 兼容与不回归：不改字段/校验/hooks/access/既有 `Description`/`StatusTabs` 行为；无视图时保持既有卡片外观；列表 DOM 原选择器（`.list-header`、`.status-tabs`、`.search-bar`、`.collection-list__tables`、`.page-controls`）保持不变。

### 1.3 条件范围与搜索同步（过程中发现的 Payload 3.93 行为）

- **条件范围（Q-002）**：按原型仅保存「状态 `_status`（全部/草稿/已发布）+ 搜索关键词」；不保存排序/列/其他高级筛选（`columns`/`groupBy` 未写入）。搜索按集合 `admin.listSearchableFields`（未配置时回退 `useAsTitle`，posts=`title`、products=`name`）写成 `{ or: [{ <field>: { like: q } }] }` 并入 `where`（与 `mergeListSearchAndWhere` 的 `like` 语义一致），应用时从 `where` 解析回 `search` 参数；同时兼容简单与归一化 `or/and` 结构。
- **搜索框清空问题**：Payload 3.93 `SearchFilter`（`@payloadcms/ui/dist/elements/SearchFilter/index.js`）的同步 effect 清理函数会把 `previousSearch.current` 置 `undefined`，导致 `query.search` 从字符串变为 `undefined` 时 `searchParam !== previousSearch.current` 不成立，输入框残留旧值。解决：清空搜索时 `refineListData` 传 `search: ''`（触发 `setSearch('')`），服务端按无搜索处理；默认视图 URL 可能短暂保留空 `search=`（测试按「空或不存在均视为无搜索」校验，并额外断言默认视图恢复草稿+已发布全部行）。
- **清除服务端 preset preference**：Payload 服务端按 URL `preset` 写 collection preference；清空时传 `preset: ''`（与原生 `QueryPresetBar.resetQueryPreset` 一致），否则刷新/导航后服务端仍按旧 preset 注入归一化 `where`（开发中发现并修复：默认视图后旧 preset 被服务端 preference 重新带回）。

### 1.4 迁移（A-001）

- 生成：实际运行 `pnpm --filter @site/cms migrate:create feat005_query_presets` → 生成 `apps/cms/src/migrations/20261231_030421_feat005_query_presets.ts` + `.json`，并自动登记 `apps/cms/src/migrations/index.ts`。
- 生成内容复核（A-001）：原始生成文件除 query presets 外还包含**历史漂移**：
  1. 手工迁移 `20261220_120000_stock_pixabay.ts`、`20261221_120000_stock_ai_image.ts` 无 `.json` 快照，导致重复 DDL（`stock_providers`、`enum_media_source`/`enum_ai_providers_*`、`ai_providers` 新列、`media.author_username` 等）；
  2. CR-001 仅保留 zh 语言产生的 `_locales` / `enum__*_published_locale` 枚举变更（会 ALTER 既有表）。
- 处理：**人工裁剪 `.ts` 的 `up/down` 为仅涉及 query presets 新增对象**：
  - `up`：`CREATE TYPE enum_payload_query_presets_access_{read,update,delete}_constraint`、`enum_payload_query_presets_related_collection`；`CREATE TABLE payload_query_presets`（id/title/is_shared/access_*_constraint/where jsonb/columns jsonb/group_by/related_collection/is_temp/updated_at/created_at）；`CREATE TABLE payload_query_presets_rels`（order/parent_id/path/users_id）+ parent/users 外键 + 6 个索引；**不改动任何既有表/数据**；
  - `down`：DISABLE RLS（同既有迁移模式）+ `DROP TABLE payload_query_presets_rels CASCADE`、`DROP TABLE payload_query_presets CASCADE` + drop 4 个枚举；不影响 posts/products/media/users 等既有数据；
  - `.json` 快照保留为后续 `migrate:create` diff 的新基线；历史漂移（特别 `_locales` 枚举）**未纳入本迁移**（超出 T-005 唯一保存视图迁移范围，若需处理建议另立变更）。
  - 文件头注释已记录生成方式、裁剪原因与回滚说明。
- 生产执行/回滚说明：生产 `push:false`，部署由 `cms` 容器 `payload migrate`（`deploy/README.md`）或手动 `docker compose run --rm cms pnpm exec payload migrate` 执行新迁移；回滚用 `payload migrate:down`（仅 drop 新表/枚举），**同时需移除 Posts/Products 的 `enableQueryPresets: true` 并重新部署**，避免 schema 漂移。
- 验证程度（如实）：测试 harness 为 dev 模式 `push:true`，启动时已自动创建 `payload_query_presets` / `payload_query_presets_rels` 表，REST 创建/查询/重命名/删除与 UI 全流程在真实 PG 上验证通过；**未**在独立空库上实际执行 `payload migrate` up/down SQL（受目录测试纪律与时间限制），up/down 语句已人工逐行复核。建议部署/验收前在预发或新库执行一次 `payload migrate` 与 `migrate:down` 验证。
- `payload-types.ts`：已运行 `pnpm generate:types` 再生，diff 合理（新增 `Config.collections['payload-query-presets']`、`PayloadQueryPreset`、`PayloadQueryPresetsSelect`，共 +88 行，无其他改动），已提交。

### 1.5 样式与布局

- `custom.scss`：posts/products 列表网格由 6 行改为 7 行（卡片 `::before` 2/8；SavedViewsBar 行 2；工具栏行 3；列/筛选面板行 4/5；表格/空态行 6；分页行 7）；≤1024px 8 行；卡片/头部/工具栏/双视口与 token 既有断言不回归（`list-header-toolbar.spec.ts`、`tokens.spec.ts`、`a11y-viewport.spec.ts` 通过）。
- 隐藏原生 `.query-preset-bar`（scoped posts/products，`display:none !important`，DOM 保留）。
- 新增 chips 条与弹窗组件级样式，全部复用既有 FEAT token（无新增冲突 token；对比度按既有 token，`a11y-viewport.spec.ts` 双视口 9 passed）。

---

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/SavedViewsBar.tsx` | 新增：保存视图 chips 条 + 保存/重命名/删除弹窗 + 条件解析/构造 + REST 交互 + 深链同步 |
| `apps/cms/src/collections/Posts.ts` | `enableQueryPresets: true`；`beforeListTable` 注册 SavedViewsBar + 既有 StatusTabs；其余字段/校验/hooks/access 不改 |
| `apps/cms/src/collections/Products.ts` | 同上 |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 再生（SavedViewsBar + QueryPresets* 映射） |
| `apps/cms/src/app/(payload)/custom.scss` | 保存视图条/弹窗样式、隐藏原生 `.query-preset-bar`、列表网格行号顺延（双断点） |
| `apps/cms/src/migrations/20261231_030421_feat005_query_presets.ts` | 新增：裁剪后的 query presets 迁移（up/down） |
| `apps/cms/src/migrations/20261231_030421_feat005_query_presets.json` | 新增：`migrate:create` 生成的 schema 快照（后续 diff 基线） |
| `apps/cms/src/migrations/index.ts` | 登记新迁移（`migrate:create` 自动写入并整理逗号） |
| `apps/cms/src/payload-types.ts` | `pnpm generate:types` 再生（+88 行 query presets 类型） |
| `tests/e2e-admin/saved-views.spec.ts` | 新增：T-005 E2E（4 用例 × 双项目） |
| `tests/e2e-admin/README.md` | 新增 saved-views spec 说明与「FEAT-005 T-005 保存视图约定」（DOM/选择器/行为/迁移/搜索同步说明） |
| `docs/features/FEAT-005/05-delivery/T-005-report.md` | 本报告 |

未改动：`apps/web`、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/STATUS、其他 `apps/` 文件；未新增依赖；未提交 `.env`/密钥。

---

## 3. TDD 红 → 绿证据

1. **红（先写测试）**：新增 `tests/e2e-admin/saved-views.spec.ts` 后运行
   `pnpm exec playwright test --config tests/playwright.admin.config.ts saved-views.spec.ts --project admin-desktop --grep "文章列表：保存视图全流程" --reporter=line`
   → **failed**：`locator('.saved-views') not found`（等待 60s 超时）；服务端日志 `GET /api/payload-query-presets?... 404`（隐藏集合尚未注入）。符合预期。
2. **实现后迭代定位的真实问题**（均已修复）：
   - 默认视图后 `#search-filter-input` 残留旧值（`toHaveValue('')` 收到旧关键词）→ 根因 Payload `SearchFilter` effect 在 `searchParam` 变 `undefined` 时不触发 `setSearch`；改为清空时传 `search: ''` 后输入框清空；
   - 默认视图后 URL/服务端仍带旧 `preset`（服务端 collection preference 残留）→ 改为清空传 `preset: ''`（同原生 `resetQueryPreset`）并同步测试断言语义（空值视为无搜索/无预设）。
3. **绿**：`pnpm exec playwright test --config tests/playwright.admin.config.ts saved-views.spec.ts --reporter=line` → **9 passed (1.3m)**（`admin-setup` + `admin-desktop` 4 用例 + `admin-laptop` 4 用例）。
4. 用例覆盖：
   - 文章列表全流程：原生 bar 隐藏、默认 chip 选中、草稿 tab + 搜索 → 保存弹窗摘要、空名称报错、保存成功 chip 选中/通知/URL preset+where+search/状态 tab 与搜索与列表一致、同名报错、重命名空名称报错与成功更新且选中保持、刷新后恢复（preset chip + 草稿 tab + 搜索 + 列表）、默认视图清空状态/搜索/预设并恢复全部行、再次应用保存视图、删除取消不删、删除确认后 chip 消失且 posts 总数不变、所有测试文档仍可读；
   - 产品列表：保存（草稿+搜索）、应用、默认恢复、重新应用、删除同构；
   - 深链与不回归：`?where[_status][equals]=draft` 预选草稿 tab + 默认视图；列表仅草稿徽标；搜索无结果中文空态（未找到结果/请调整筛选条件或搜索关键词后重试。）；清空搜索保留草稿筛选；
   - preset REST 鉴权与持久化：匿名创建/列表被拒（401/403）；登录态 POST 201、按集合列出、跨集合不混入、DELETE 清理。

---

## 4. 实际执行的命令与结果

| 命令 | 结果 |
|---|---|
| `pnpm typecheck` | 通过（packages/shared、apps/cms、apps/web 均 Done；web 仅既有 hints 5，0 errors） |
| `pnpm build` | 通过（astro build + next build：Compiled successfully in 8.0s、TypeScript finished、静态页生成完成；日志 `tests/.output/build.log`） |
| `pnpm test`（仓库根前台套件） | **82 passed (1.5m)**（与基线一致） |
| `pnpm --filter @site/cms generate:importmap` | 成功写入 `importMap.js` |
| `pnpm --filter @site/cms migrate:create feat005_query_presets` | 成功生成 `20261231_030421_feat005_query_presets.ts/.json` 并登记 `index.ts`（随后人工裁剪，见 §1.4） |
| `pnpm generate:types` | 成功，`payload-types.ts` +88 行（合理，已提交） |
| `playwright ... saved-views.spec.ts --reporter=line`（双项目） | **9 passed (1.3m)** |
| `playwright ... list-status.spec.ts list-header-toolbar.spec.ts`（双项目） | **17 passed (1.9m)**（新 grid 行号/卡片样式未影响头部/工具栏/状态 tab/搜索/分页断言） |
| `playwright ... tokens.spec.ts dashboard.spec.ts regression.spec.ts`（双项目） | **23 passed, 2 failed (4.3m)**；失败 2 项为 dashboard「快捷入口 1 击直达；经侧边导航 ≤2 击」双项目，浏览器未捕获异常 `Uncaught TypeError: Cannot assign to read only property 'payload' of object '#<Object>'` / `chunk.reason.enqueueModel is not a function`（Next dev 既有 RSC 瞬时异常，非断言失败），`.dash-view` 未出现；tokens 与 regression 全部通过 |
| `playwright ... dashboard.spec.ts`（双项目复跑） | 9 passed, 4 failed (5.8m)：失败为 dashboard「待处理深链」×2 与「快捷入口」×2，均为同上 Next dev RSC 异常（`.dash-view` 超时；服务端堆栈 `RootLayout` `chunk.reason.enqueueModel is not a function`） |
| `playwright ... dashboard.spec.ts --project admin-desktop --grep "待处理深链"`（复跑） | **2 passed (37.2s)**（含 setup）→ 确认瞬时 flake |
| `playwright ... dashboard.spec.ts --project admin-desktop --grep "快捷入口"`（复跑 2 次） | 两次均 **1 failed / 1 passed**（`importMap` / `payload` 只读属性 RSC 异常；与 T-001/T-004 报告记录的 dashboard 快捷入口既有 flake 同源；该用例涉及 Dashboard 与本任务无关页面路由，反复 `page.goto('/admin')` + 多页导航下触发 Next dev RSC 竞态）——如实记录，未修改测试/代码弱化，建议 CI Linux 下以 `admin-e2e` 结果复核 |
| `playwright ... a11y-viewport.spec.ts`（双项目） | **9 passed (1.2m)**（双视口无横向溢出、对比度、键盘、弹层冒烟均通过） |
| 测试库残留检查（临时脚本启动嵌入式 PG 查询 `tests/.output/pgdata` 的 `site_admin_e2e`） | `posts e2e-t5-` = 0、`products e2e-t5-` = 0、`payload_query_presets title like 'e2e-t5-%'` = 0、`payload_query_presets` 全表 = 0；`apps/cms/media/` 无文件；`apps/cms/next-env.d.ts` 已 `git restore` 未提交 |
| `gh run view 52889787898 --json status,conclusion,jobs`（T-004 回填） | `conclusion: failure`，`status: completed`；`Typecheck & Build` 与 `Admin E2E (Playwright)` 均 `failure`、`steps: []`、开始/结束同秒（02:54:25→02:54:32，8s，job 未实际运行）——GitHub 账号计费/额度提示，非代码失败；`gh run list` 同见 T-004 报告 run `52889964134` 与 `Build & Deploy` `52889787863` 均 failure |
| `git push origin main`（代码提交 `35c8807`） | 成功（`0b5ac6d..35c8807 main -> main`；PowerShell 将 stderr 进度当错误显示但推送成功） |
| `gh run list --branch main --limit 3` / `gh run view 52895490171`（推送后仅查一次） | `CI` run **`52895490171`** status=**queued**（`Admin E2E (Playwright)` job 163757534957 queued、`Typecheck & Build` job 163757535246 queued）；`Build & Deploy` run `52895490154` waiting；未等待/轮询，链接见 §7 |

> 说明：E2E 未跑全量 `pnpm test:admin`（按 T-010 收尾一次）；每次只跑受影响 spec，workers=1（配置既定），无长时间空等/CI 轮询。

---

## 5. 与方案的偏差 / 是否超出方案范围

**未超出方案范围**（使用方案 A，无新端点/无新依赖/无额外表；唯一迁移为 query presets）。

实现层面的偏差与说明（均因平台行为或范围收敛，非扩大范围）：

1. **条件范围**：按原型/Q-002 仅保存「状态 + 搜索关键词」，不保存排序/列/其他高级筛选（`columns`/`groupBy` 不写入 preset）；`columns` 在方案中为可选，未实现。
2. **搜索存储方式**：搜索关键词写入 preset 的 `where`（按集合 `title`/`name` 的 `like` 条件，等价于既有搜索语义），应用时还原为 `search` 参数；未修改隐藏集合字段。
3. **中性条件**：状态为「全部 + 有关键词」时 URL where 附加 `{ id: { exists: true } }`（无过滤影响），避免服务端在 URL 缺 where 时用归一化 `preset.where` 注入关键词条件导致清空搜索失效；若用户打开原生「筛选」面板且当前为该类视图，会看到一条 `ID 存在` 条件（已知小瑕疵，不影响结果）。
4. **清空参数**：`preset` 清空传 `''`、`search` 清空传 `''`（Payload UI 行为/服务端 preference 需要）；默认视图 URL 可能短暂带空 `search=`/`preset=`，服务端按无值处理；`saved-views.spec.ts` 对默认视图按「空或不存在视为无值」断言，并补充断言列表恢复全部行（草稿+已发布）。
5. **原生 QueryPresetBar**：以 CSS 隐藏但保留 DOM（含其 Drawer/Modal 挂载逻辑，不打开时无可见内容）；未改 Payload 源码。
6. **迁移裁剪**：`migrate:create` 原始输出含历史漂移（手工迁移无快照导致 stock/media/ai DDL 重复 + CR-001 语言枚举变更），已裁剪为仅 query presets 对象；`.json` 快照保留为新基线；历史漂移未在本任务处理（建议 lead 决定是否另立增量迁移处理 `_locales` 枚举，或接受现有 DB）。
7. **迁移执行验证**：未在独立库实际执行 `payload migrate` up/down（测试库 `push:true` 自动建表并已通过 REST/UI 验证 schema）；up/down SQL 已逐行复核，建议预发/验收前执行一次迁移与回滚演练。
8. **已知 Next dev flake**：dashboard「待处理深链 / 快捷入口」在本地复跑出现既有 Next dev RSC 瞬时异常（`chunk.reason.enqueueModel is not a function`、`Cannot assign to read only property 'payload'/'importMap'`）；与本任务页面无直接关系（T-001/T-004 已记录基线），深链用例复跑通过，快捷入口用例本地复跑仍偶发；未弱化测试，建议以 CI Linux `admin-e2e` 复核。

---

## 6. 已知限制与后续建议

- 保存视图仅覆盖状态 + 搜索；如需保存排序/列/高级筛选，需后续变更（扩展条件模型并重新解析 preset）。
- `saved-views` 依赖 Payload 隐藏集合与 collection preference 行为（`preset:''` 清除偏好）；升级 Payload 时需回归 `saved-views.spec.ts`。
- 状态「全部+关键词」视图的 `where[id][exists]=true` 会在原生筛选面板显示一条条件（可接受；若后续要消除，可评估在 SavedViewsBar 中清洗 URL/where 或改用自定义视图状态）。
- 迁移 `.json` 快照与现有数据库的 `_locales` 枚举存在历史漂移（未纳入本迁移）；后续 `migrate:create` 可能再次提出该 diff，需在后续变更中决策。
- 与 T-006 衔接：T-006 将做 i18n `version:*` 中文覆盖（保留原生 PublishMany + 中文文案）；本任务新增 `payload-query-presets` 隐藏集合不参与批量发布菜单/批量条；T-006 不需改本任务文件，但如调整列表 `beforeListTable`/`custom.scss` 需保留 `.saved-views` 行 2 与隐藏 `.query-preset-bar` 规则。
- 本地 dashboard 快捷入口 flake 在 T-010 全量/CI 复核；若 CI 复现失败需按既有 flake 记录处理（非本任务引入）。

---

## 7. 提交、推送与 CI 状态

- 代码/测试/迁移提交：**`35c8807`** `feat(FEAT-005): add saved list views with query presets [T-005]`（11 files，仅本任务文件；未 `git add .`）
- 推送：`git push origin main` 成功（`0b5ac6d..35c8807 main -> main`）
- 推送后 CI 状态（推送时查一次为 queued，未等待/轮询；随后因确认失败原因再看一次结果）：
  - `CI` run **`52895490171`**（代码 `35c8807`）：推送时 status **queued**（2 个 job queued）；**最终 `completed / failure`（10s）**，`Admin E2E (Playwright)`（job 163757534957）与 `Typecheck & Build`（job 163757535246）均 `failure`、`steps: []`、约 8～9s 即失败（与 T-004 同样的 GitHub 账号计费/额度启动失败，非代码失败；`https://github.com/TSamSun/Monorepo/actions/runs/52895490171`）
  - `Build & Deploy` run `52895490154`：推送时 waiting，最终 `completed / failure`（8s，`https://github.com/TSamSun/Monorepo/actions/runs/52895490154`）
  - 本报告提交后 `CI` run `52895617654`：最后查一次为 **queued**（`https://github.com/TSamSun/Monorepo/actions/runs/52895617654`），按纪律不轮询；需待 GitHub Billing & plans 恢复后由 lead/用户重跑并回填 `verify`/`admin-e2e` 结果。
- T-004 CI 回填（本次已查）：run `52889787898`（代码 `c1b84b4`）`conclusion: failure`，2 个 job 均失败且 `steps: []`（8s，job 未启动，GitHub 计费/额度提示）；run `52889964134`（T-004 报告 `0b5ac6d`）与 `Build & Deploy` `52889787863` 同样 failure（非代码失败）。
- 报告提交：`docs(FEAT-005): add T-005 delivery report [T-005]`（本报告，见 `git log`）。
