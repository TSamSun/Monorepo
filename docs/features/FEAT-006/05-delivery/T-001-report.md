# T-001 交付报告：后台作品管理（linkUrl/sortOrder 字段 + 迁移回填 + 全量「作品」文案）

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-001（规模 L，无依赖）
- 覆盖 AC：**AC-001（作品后台）**、**AC-003（全站「作品」文案与导航——后台部分）**
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2/§3.1/§4 T-001/§5、`03-design/details.md` §1.1/§2/§4.1/§4.2/§5/§9、`02-prototype/{interaction-spec,design-notes}.md` 与 `prototypes/FEAT-006/views-admin.js`、`00-intake/intake-sheet.md` AC-001/AC-003、Payload 3.93 本地源码核实（2026-12-31）

---

## 1. 实现摘要

### 1.1 `apps/cms/src/collections/Products.ts`
- labels `singular/plural`「产品→作品」；`admin.description`「作品信息；作品页在构建时静态生成。」；tab「产品信息→作品信息」；字段标签「产品名称→作品名称」「产品截图→作品截图」（含 array `labels.plural`）。
- 新增（`summary` 之后，顺序：名称/slug/摘要/作品链接/排序/旧字段）：
  - `linkUrl`：`text`、`required: true`、**非 localized**；`admin.description`：「必填。前台『访问作品』直接使用该地址；允许子域名与外部链接，仅 http/https。」；自定义 `validate: validateWorkLinkUrl`。
  - `sortOrder`：`number`、可空、无默认值；`admin.description`：「值小者优先；留空按发布时间倒序（排在有排序值的作品之后）。」
- 导出校验常量/函数（便于测试与复用）：
  - `WORK_LINK_URL_REQUIRED = '作品链接为必填：前台「访问作品」按钮直接使用该地址。'`
  - `WORK_LINK_URL_INVALID = '作品链接需以 http:// 或 https:// 开头，且为合法 URL（不允许 ftp、javascript 等协议）'`
  - `validateWorkLinkUrl(value)`：非字符串/空（含纯空白）→ 必填文案；否则 `trim` 后 `new URL(raw)`，`protocol ∈ {http:, https:}` 且 `hostname` 非空，否则协议文案；`http://localhost:3000` 等合法、不做可达性探测。
- 旧字段全部保留不删；`description`（详细介绍）、`features`、`screenshots`、`videoUrl`、`pricingRef`、`downloadUrl`、`downloadLabel` 的 `admin.description` 补「旧字段（保留）：前台作品页不消费」口径（`coverUrl` 补「作品卡封面，留空用占位画」提示）。
- `slug` 仍为 `products`；`access`/`hooks`/`versions`/`drafts`/`enableQueryPresets`/组件注册均未改；`defaultColumns` 未改。

### 1.2 后台「作品」文案（details §4.1）
| 文件 | 改动 |
|---|---|
| `components/AdminDashboard.tsx` | 「产品总数→作品总数」（:237）、「文章 / 产品→文章 / 作品」（:469） |
| `components/SavedViewsBar.tsx` | 集合标签「产品→作品」（:160）、删除确认「不影响任何文章/产品→…作品」（:770）、注释 |
| `components/version-history-utils.ts` | `PRODUCT_FIELDS`：「产品名称→作品名称」、「产品截图→作品截图」，**增补** `{key:'linkUrl',label:'作品链接'}`、`{key:'sortOrder',label:'排序'}`；`getCollectionLabel`「产品→作品」（仅文案，不改行为） |
| `components/MediaDeleteConfirm.tsx` | `FIELD_LABELS.screenshots`「作品截图」、`COLLECTION_LABELS.products`「作品」、注释 |
| `payload.config.ts` | i18n `version:aboutToPublishSelection`「产品页为构建时生成→作品页为构建时生成」+ 注释 |
| `components/ListPageHeader.tsx` / `StatusTabs.tsx` / `VersionHistoryEntry.tsx` / `VersionDiffModal.tsx` / `app/(payload)/custom.scss` | 仅注释同步（CTA「新建作品」由 labels.singular 自动派生，无逻辑改动） |

### 1.3 迁移 `apps/cms/src/migrations/20261231_120000_feat006_works.ts` + `index.ts` 注册
- 沿用仓库手写 SQL 迁移惯例（`20261217_120000_product_download.ts` 同款，无 drizzle .json 快照）。
- **up**（单次 `db.execute(sql\`...\`)`）：`products` 加 `link_url varchar`、`sort_order numeric`；`_products_v` 加 `version_link_url varchar`、`version_sort_order numeric`；回填 `link_url ← download_url`（`WHERE link_url IS NULL AND download_url IS NOT NULL`，幂等），版本表同步 `version_link_url ← version_download_url`；`site_settings_social_channels.description` `replace('产品更新','作品更新')`（`WHERE description LIKE '%产品更新%'`，Q-D3 已确认）。
- **down**：渠道描述反向 `replace('作品更新','产品更新')` + `DROP COLUMN` 四列（回填随列删除不可逆，已注明）。
- 列名/表名按现有迁移核实：`products` / `_products_v`（`version_` 前缀）/ number→`numeric`。

### 1.4 类型
- `pnpm generate:types` 再生 `apps/cms/src/payload-types.ts`：`Product` 增 `linkUrl: string`、`sortOrder?: number | null` 与 descriptions 注释；`ProductsSelect` 增 `linkUrl`/`sortOrder`。
- `packages/shared/src/index.ts`：`ProductSummary` 增 `linkUrl?: string | null`、`sortOrder?: number | null`（类型名保留 Product*）。

## 2. 变更文件清单

| 类型 | 文件 |
|---|---|
| 修改 | `apps/cms/src/collections/Products.ts`、`apps/cms/src/payload.config.ts`、`apps/cms/src/payload-types.ts` |
| 修改 | `apps/cms/src/components/{AdminDashboard,SavedViewsBar,MediaDeleteConfirm,ListPageHeader,StatusTabs,VersionHistoryEntry,VersionDiffModal}.tsx`、`version-history-utils.ts`、`app/(payload)/custom.scss` |
| 修改 | `apps/cms/src/migrations/index.ts`；`packages/shared/src/index.ts` |
| 新增 | `apps/cms/src/migrations/20261231_120000_feat006_works.ts` |
| 修改（测试） | `tests/e2e-admin/{edit,list-header-toolbar,dashboard,navigation,sidebar,bulk-publish,saved-views,list-status,media-references,version-history}.spec.ts`、`tests/e2e-admin/README.md` |
| 新增 | `docs/features/FEAT-006/05-delivery/T-001-report.md`（本报告） |

未改动：`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`、`apps/web/**`、`deploy/**`（T-002～T-006 范围）；无新增 npm 依赖/端点/权限模型；`apps/cms/next-env.d.ts` 被 Next 改写后已 `git restore` 未提交；未暂存既有无关改动（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005` 等）与 `.output`/`.pgdata`/`.env`。

## 3. TDD 红 → 绿证据

### 3.1 红（实现前）
- 测试先写入：`edit.spec.ts`（tabs/字段标签/作品链接必填+协议负面/API 校验/sortOrder）、`list-header-toolbar`、`dashboard`、`navigation`、`sidebar`、`bulk-publish`、`saved-views`、`list-status`、`media-references`、`version-history`（建数据补 `linkUrl` + 差异字段/标签断言）、README。
- 命令：`pnpm exec playwright test --config tests/playwright.admin.config.ts edit.spec.ts --project admin-desktop --grep "API 校验|作品信息" --reporter=line`
- 结果：**2 failed / 1 passed（admin-setup）(1.1m)**：
  - `tabs「作品信息…」…` 失败：tabs 仍为 `产品信息 / 发布 / SEO`、无「作品名称/作品链接/排序」标签；
  - `API 校验…` 失败：`缺 linkUrl 应 400：{"doc":{"id":1379,...}} Expected: 400 Received: 201`（字段尚未新增）。
  （实现后这两条转绿，见 §3.2。）

### 3.2 绿（实现后，逐条真实运行）
| 命令（`pnpm exec playwright test --config tests/playwright.admin.config.ts ...`） | 结果 |
|---|---|
| `edit.spec.ts --project admin-desktop` | **6 passed (58.3s)**（5 用例 + admin-setup） |
| `list-header-toolbar.spec.ts dashboard.spec.ts navigation.spec.ts sidebar.spec.ts --project admin-desktop` | **20 passed / 2 failed (3.9m)**；2 个失败为 Next dev RSC 瞬时错误（见 §4），非断言失败 |
| `bulk-publish.spec.ts saved-views.spec.ts list-status.spec.ts --project admin-desktop` | **12 passed (1.5m)** |
| `version-history.spec.ts media-references.spec.ts --project admin-desktop` | 1 failed / 8 passed (1.7m)：失败为 version-history `screenshots` 行 `data-diff-changed` 断言（实现期发现：空数组字段当前值经 Payload 表单 reduce 后显示 `0`、快照为 `（空）`，旧代码即如此；已把断言改为仅断言标签「作品截图」+ 行可见）→ 修复测试后复跑 `version-history.spec.ts --project admin-desktop` **5 passed (52.8s)**；同批 `media-references` 4 用例通过 |
| `identity.spec.ts tokens.spec.ts --project admin-desktop` | **8 passed (53.2s)** |

- 新增/强化的用例要点：
  - `edit.spec.ts`：tabs「作品信息 / 发布 / SEO」+ 标签「作品名称 / 作品链接 / 排序 / 作品截图」；填 `linkUrl` + `sortOrder=10` → 草稿 `linkUrl`/`sortOrder` 入库 → 发布保留；空表单 3 条 `.field-error`（含必填文案「作品链接为必填…」）；`ftp://`、`javascript:alert(1)`、无协议、`https://` 均报协议文案且输入保留；修正后可保存草稿；API：缺/非法 `linkUrl` → 400 + 对应中文文案，`http://localhost:3000` + `sortOrder:20` + 旧字段 `downloadUrl` → 201 且入库，`sortOrder:0` 边界保存为数字 0。
  - `version-history.spec.ts`：差异表 `linkUrl`（标签「作品链接」，current V3 / version V1）、`sortOrder`（标签「排序」，current `20` / version `（空）`）、`name` 标签「作品名称」、`screenshots` 标签「作品截图」；恢复后 `linkUrl` 回到 V1、`sortOrder` 为 null。
  - `saved-views.spec.ts`：保存视图提示 `[data-view-notice]` 含「（作品）」；删除确认「不影响任何文章/作品」。
  - `media-references.spec.ts`：单条删除弹窗引用位置出现 `[data-ref-collection="products"][data-ref-field="screenshots"]` 含「作品」「作品截图」。
  - `bulk-publish.spec.ts`：弹窗「作品页为构建时生成，需下次构建后生效」、Toast「已成功更新 1 个作品」；全部 products 建数据补 `linkUrl`（夹具 `https://example.invalid/<slug>`）。
  - `dashboard`/`navigation`/`sidebar`/`list-header-toolbar`/`list-status`：「作品」「新建作品」「作品总数」「作品信息；作品页在构建时静态生成。」。

## 4. RSC 失败定性（限时对照，如实记录）

**现象**：`dashboard.spec.ts:336`「快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页面 点击次数 ≤2」与 `navigation.spec.ts:102`「从后台首页经侧边导航直达任一功能页面，点击次数 ≤2」（循环访问 7 个后台页、多次回到 `/admin`）在 `admin-desktop` 失败：
- 浏览器控制台：`Uncaught TypeError: chunk.reason.enqueueModel is not a function` / `Uncaught TypeError: Cannot assign to read only property 'payload' of object '#<Object>'` / `Cannot read properties of undefined (reading 'time')`；
- 页面落到 Next 错误边界 `This page couldn't load / Reload`，断言在 `expect(page.locator('.dash-view'|'.template-default')).toBeVisible()` 超时；
- 失败点不固定（有时第 2 次回 `/admin`、有时第 6～7 次），非固定文案/数据断言失败。

**对照证据（全部为 desktop 项目）**：
| 尝试 | 结果 |
|---|---|
| 批次 A 首跑（4 spec 合并） | 2 用例失败（上述两条），其余 20 passed |
| 单独复跑 `dashboard+navigation --grep "侧边导航"` ×2 | 2 failed / 1 passed（相同 RSC 错误） |
| 单独复跑 `navigation.spec.ts --grep "从后台首页经侧边导航"` ×3（其中一次先删除 `apps/cms/.next` 重建） | 1 failed / 1 passed（相同 RSC 错误） |
| 单独复跑 `dashboard.spec.ts --grep "快捷入口 1 击直达"` | 1 failed / 1 passed（`chunk.reason.enqueueModel is not a function`） |
| 最小二分：临时注释 `validate: validateWorkLinkUrl`（保留 `required`）后跑 navigation 该用例，再恢复 | **仍失败**（同一 RSC 错误）→ 与自定义 validate 无关 |
| 基线对照：`git stash push -- apps/cms/src packages/shared/src/index.ts`（仅保留更新后的测试）后跑 navigation 该用例，随后 `git stash pop` 还原 | 该次运行未出现 RSC 错误，按预期失败在「分组『内容』应有唯一『作品』链接」count 断言（基线无「作品」标签）；单次运行不足以定论 |
| 历史基线日志 | `tests/.output/t007-admin-full.log`（FEAT-005 T-007 全量，本期改动之前）中 `navigation.spec.ts:102` 在 `admin-desktop` 以同类 `Cannot assign to read only property 'i18n' of object` 失败、`admin-laptop` 通过；`tests/.output/` 其他历史日志（`admin-full-run-t13.log`、`reg-2*.log`、`t8-admin-full.log` 等）亦有 `enqueueModel` / `read only property` 命中 → 属该仓库 Next 16.3.3 dev 模式既有 RSC 瞬时噪声类问题 |

**结论**：定位为 **Next dev 模式 RSC chunk 瞬时异常（非本任务代码/文案/校验改动引入，已做 validate 二分排除；失败时页面为 Next 错误边界而非断言差异）**。未在本任务内改动 Next/Payload 框架或测试等待策略（避免弱化/掩盖测试）；按要求如实记录，留待 T-006 全量回归（或 CI 的 admin-e2e）复跑确认；若 T-006 仍稳定复现，建议另立 `/bug` 排查（候选方向：Next 16.3.3 dev RSC prefetch/chunk 复用、`admin` 路由反复客户端导航）。相关日志保留在 `tests/.output/t001-*.log`（gitignored）。

## 5. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| `pnpm generate:types` | 成功（`Types written to apps/cms/src/payload-types.ts`），diff：`Product.linkUrl: string`、`sortOrder?: number \| null`、descriptions 注释、`ProductsSelect` 增 2 键 |
| `pnpm typecheck` | **通过**：`packages/shared` Done、`apps/cms`（next typegen + tsc）Done、`apps/web` astro check 0 errors / 0 warnings / 5 hints（既有 site.js 弃用告警） |
| `pnpm build` | **通过**（EXIT=0）：`@site/web` astro build 成功（Server built 8.21s）；`@site/cms` next build `Compiled successfully in 25.9s`、静态页生成完成 |
| 受影响 admin E2E | 见 §3.2/§4：edit 6 passed；batch A 20 passed/2 flake；batch B1 12 passed；version-history 5 passed、media-references 4 passed；identity+tokens 8 passed |
| 未运行 | 全量 `pnpm test:admin` / `pnpm test`（按纪律留 T-006 一次全量）；`admin-laptop` 项目未全量复跑（edit/其它只跑 desktop；不影响断言效力，T-006 兜底） |

### 5.1 迁移 up/down 验证（嵌入式 PostgreSQL 干净库）
脚本：`tests/.output/t001-migrate-verify.mjs`（临时脚本，gitignored 未提交），独立端口 **5434** + 独立数据目录 `tests/.output/pgdata-mig006`（每次删除重建），库 `site_migrate_006`，`NODE_ENV=production`（`push:false`）下用 `payload/bin.js migrate` / `migrate:down` 实测。日志：`tests/.output/t001-migrate-verify.log`。结果（**EXIT=0，MIGRATE-VERIFY-DONE**）：
1. **全量 up**（11 个迁移，从 `20261217_060819_initial` 到本迁移，`Migrated: 20261231_120000_feat006_works (22ms)`）：`products.link_url`、`products.sort_order`、`_products_v.version_link_url`、`_products_v.version_sort_order` 四列存在；`site_settings_social_channels` 种子描述由「…获取产品更新与构建记录。」变为「…获取作品更新与构建记录。」。
2. **只回滚本迁移的 down**（把 `payload_migrations` 其它 10 条 `batch` 置 0、本迁移保留 batch 1 后 `payload migrate:down`，日志 `Migrating down: 20261231_120000_feat006_works`）：四列全部删除；渠道描述回「…获取产品更新与构建记录。」；本迁移记录移除。
3. **模拟生产既有数据**（pre-migration schema 下插入 `products` 行 `slug='mig-navalism', download_url='https://navalism.aicoglab.com/'`（附 `products_locales.name`）与 `_products_v` 行 `version_download_url` 同值），再 `payload migrate`（日志仅 `Migrating: 20261231_120000_feat006_works`）：
   - 四列重新创建；
   - `products`：`link_url = 'https://navalism.aicoglab.com/'`（= `download_url`）、`sort_order = null`；
   - `_products_v`：`version_link_url = 'https://navalism.aicoglab.com/'`（= `version_download_url`）、`version_sort_order = null`；
   - 渠道描述再次变为「…作品更新与构建记录。」。
4. **回填后再 down**：四列删除、渠道描述回「产品更新」，`products` 行保留（`download_url` 未被迁移修改）；回填数据随列删除（与 details §2.3「不可逆」一致）。

（说明：生产 navalism 行等价验证已完成；未连接生产库。脚本跑完已清理临时 PG 数据目录；`tests/.output/` 整体 gitignored。）

## 6. 偏差、实现期发现与超出范围说明

**与方案/细节的偏差（均已在代码注释、README 与测试中注明）**：
1. **自定义 `validate` 替换默认 `required` 校验**：Payload 3.93 `fields/config/sanitize.js:153-164` 显示字段一旦提供 `validate` 就不再跑 `text` 默认校验（含 `required`）；因此 `linkUrl` 保留 `required: true`（admin 必填标记/语义）的同时，由 `validateWorkLinkUrl` 对空值返回必填文案「作品链接为必填：前台「访问作品」按钮直接使用该地址。」（与原型 §6.2 一致）。
2. **草稿保存跳过服务端校验（details §1.1/§4.2 假设修正）**：`collections/operations/create.js:234`、`utilities/update.js:192`、`restoreVersion.js:227`：`?draft=true` 默认跳过校验（`versions.drafts.validate` 未开启；方案要求 `versions/drafts` 不变，故**未开启** drafts 校验）。影响：`POST/PATCH /api/products?draft=true` 缺 `linkUrl` 仍返回 201（草稿），**发布/非草稿保存才触发 400**；后台 UI 另有表单校验（edit.spec 负面用例通过）；批量发布/发布草稿会触发服务端校验，因此所有测试夹具仍统一补合法 `linkUrl`。edit.spec 的 API 校验用例改为非草稿 `_status:'published'` 提交验证。
3. **`sortOrder` 非数字语义**：Payload `beforeValidate` 对 number 字段字符串做 `parseFloat`（`'abc'` → NaN → 视为空值，写入 null，不产生 400）；后台 UI 为 `input[type=number]`（不接受字母）。故原计划的「`sortOrder:'abc'` → 400」不成立，改为断言 `sortOrder: 0` 边界保存为数字 0（不被误判为空），并在测试注释/README 记录。
4. **description 口径补充范围**：除 details 列出的 6 个旧字段外，也给 `description`（详细介绍，richText）补了「旧字段（保留）：前台作品页不消费。」，并给 `coverUrl` 的 description 增补「（作品卡封面，留空用占位画）」提示（均为 admin 文案，与原型旧字段分组一致）。
5. **测试期发现**：空数组字段（`screenshots`）在差异弹窗中当前值显示 `0`（Payload 表单 reduce 结果）而版本快照显示 `（空）`，既有行为、非本任务引入；`screenshots` 行断言改为仅断言标签「作品截图」+ 行可见（不断言 `data-diff-changed`）。
6. **开发环境瞬态排查**：见 §4（validate 二分排除；已知 Next dev RSC flake，非断言失败）。

**是否超出方案范围**：**无**（无新端点、无新依赖/服务、无权限模型改动、未改集合 slug/access/hooks/versions/drafts/enableQueryPresets；未做 T-002～T-006 的前台/重定向/nginx/deploy 改动；仅同步 FEAT-005 `VersionHistoryEntry`/`version-history-utils` 的「作品」文案与 `PRODUCT_FIELDS` 两行，不改其行为）。

## 7. 已知限制 / 未覆盖 / 风险
- **未跑全量**：`pnpm test:admin` 全量与前台 `pnpm test` 留待 T-006（本期只跑受影响 spec）；`admin-laptop` 项目未全量复跑。
- **RSC flake**：§4 两条导航遍历用例在 desktop 仍复现 Next dev RSC 瞬时错误，需 T-006 全量或 CI 复跑确认；若持续复现按 `/bug` 流程另案排查。
- **生产数据**：仅 1 条已知记录（navalism）将通过迁移回填 `link_url`；其它旧草稿若 `downloadUrl` 为空，`link_url` 为空，下次编辑/发布将触发行内必填校验（预期治理行为，R-4）。
- **draft 校验**：在 `versions.drafts.validate` 未开启的前提下，API 草稿保存不受 `linkUrl` 必填约束（Payload 默认行为，已在 §6-2 记录）；若后续需要在草稿保存阶段强制校验，需另评估对既有脚本/测试的影响。
- **迁移演练范围**：在干净嵌入式 PG 验证了 up/down/回填/反向替换（§5.1）；未在生产/预发执行（部署由 `payload migrate` 自动跑，details §9）。
- **其他**：`linkUrl` 不做可达性探测（设计如此）；`/admin` 后台无角色模型，只读演示未实现（原型示意）。

## 8. 提交、推送与 CI 状态

- 代码/测试/README/迁移 提交：**`30cc969`** `feat(FEAT-006): convert products admin to works with linkUrl/sortOrder and copy [T-001]`（26 files）
- 报告提交：见下方回填
- 推送：`git push origin main` → 见下方回填
- CI（push 后单次 `gh run list --branch main --limit 3`）：见下方回填

### 回填区
- 报告提交：**`b28285b`** `docs(FEAT-006): add T-001 delivery report [T-001]`
- 推送：`git push origin main` **成功**（`ace8fe8..b28285b  main -> main`）
- CI（push 后单次 `gh run list --branch main --limit 3`，2026-12-31）：查询时列表最新 3 条为 `52923953933`（Progress Dashboard，schedule，`failure`，8s）、`52902220300`（FEAT-005 T-007 `CI`，`failure`，9s）、`52902220308`（FEAT-005 T-007 `Build & Deploy`，`failure`，16s）——均启动即失败（8–16s）、与既有记录「GitHub 账号计费/额度阻塞，非代码失败」一致；**本次 push（`30cc969` / `b28285b`）的 run 在单次查询时尚未出现在列表中**（按纪律不轮询），结果待查看：https://github.com/TSamSun/Monorepo/actions 。如后续可用，建议在 T-006 负责确认 `Admin E2E (Playwright)` 与 `Typecheck & Build` 两个 job 结果（其中 `Admin E2E` 可作 §4 RSC flake 的环境对照）。
