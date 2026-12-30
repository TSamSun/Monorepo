# T-011 交付报告：默认头像 + 仅中文单语言与隐藏 Locale 切换（CR-001）

- 功能：FEAT-003 / 变更修复 CR-001 问题 2、3（用户验收意见「右上角账号头像为 Gravatar，需要设置默认头像」「有 `Locale: 简体中文` 语言切换，默认中文即可，不需要英文切换/双语，保留中文」）
- 任务：T-011「默认头像组件 + 仅中文单语言与隐藏 Locale 切换」
- 日期：2026-12-30
- 覆盖 AC：**AC-012**、**AC-013**（新增）；回归 **AC-001**（设计 token/组件品牌化）、**AC-010**（全链路回归与 CI）
- 用户确认：CR-001 Q-002「只移除 Locale + 关键文案中文（不整体切换 Payload 内置 UI 语言，保留 D-4 策略）」；`Create New` 中文化归 T-012，本任务未改

## 0. T-010 CI 回填（T-010 报告待回填项）

| 提交 | CI run | `verify`（Typecheck & Build） | `admin-e2e`（Admin E2E (Playwright)） |
|---|---|---|---|
| `2bbf650`（T-010 代码/测试） | `52663459150`（https://github.com/TSamSun/Monorepo/actions/runs/52663459150） | success（02:32:57Z 完成） | success（02:43:40Z 完成，约 12m23s） |
| `e17b375`（T-010 报告） | `52663664644`（https://github.com/TSamSun/Monorepo/actions/runs/52663664644） | success（02:34:25Z 完成） | success（02:45:27Z 完成） |

T-010 的 CI 结论：**verify + admin-e2e 均通过**（含本机受 Next dev 瞬时 RSC 错误影响的导航/仪表盘用例在 Linux CI 上通过）。

## 1. 实现摘要

### 1.1 默认头像（AC-012）

- 新增服务端组件 `apps/cms/src/components/UserAvatar.tsx`（**不加 `'use client'`**），经 `payload.config.ts` 的 `admin.avatar: { Component: '/components/UserAvatar#UserAvatar' }` 注册。
  - 源码核实（本地 Payload 3.93）：`payload/dist/config/types.d.ts` L680–683 支持 `avatar?: 'default' | 'gravatar' | { Component: PayloadComponent }`；`@payloadcms/next/dist/templates/Default/index.js` L46–65、L110–115 在 `DefaultTemplate` 中构造 `serverProps = { collectionSlug, docID, globalSlug, i18n, locale, params, payload, permissions, req, searchParams, user }` 并以 `RenderServerComponent({ Component: avatar.Component, importMap, serverProps })` 渲染 `CustomAvatar`；`@payloadcms/ui/dist/elements/RenderServerComponent/index.js` 仅对 **RSC** 组件注入 `serverProps`（`'use client'` 组件只会拿到 `clientProps`）。因此 `UserAvatar` 保持服务端组件即可从 `props.user.email` 取邮箱（若不传/无邮箱回退 `AC`）。
  - 首字母规则：邮箱 `@` 前本地部分首个字母/数字大写（测试管理员 `admin@e2e.local` → `A`），缺失回退 `AC`；导出 `getAvatarInitials` 便于说明规则（E2E 按同一规则断言）。
  - 结构 `<span class="avatar" aria-hidden="true">{首字母}</span>`，装饰性隐藏，父级 `a.app-header__account` 保留 Payload 默认 `aria-label="Account"`（`authentication:account`，D-4 英文 UI 策略）。
  - 纯 CSS 渐变 + 文字，无外部图片；`img.gravatar-account` 不再渲染，页面不产生 `gravatar.com` 请求。
- `custom.scss` 追加顶栏账号区样式：`.app-header__account`（inline-flex 居中、padding 3px、圆形 hover `--gray-100`）+ `.app-header__account .avatar`（30px×30px、`border-radius: var(--r-full)`、`linear-gradient(135deg, var(--brand-500), var(--brand-800))`、白色 `700` 字重、`--fs-sm`），对齐首版原型 `.avatar` / `.account__btn`。

### 1.2 仅中文单语言（AC-013）

- `payload.config.ts`：`localization` 收口为 `locales: [{ label: '简体中文', code: 'zh' }]`、`defaultLocale: 'zh'`、`fallback: true`；**不改任何集合/全局的 localized 字段配置、不改数据结构、不新增迁移**。
  - 合法性核实（本地源码）：`payload/dist/config/sanitize.js` L100–123 仅要求 `localization.locales?.length > 0`，随后 `localeCodes = locales.map(code)`；未发现「至少 2 个 locale」的校验（`sanitizeConfig` / `defaults` / `config` 均无此限制），单 locale 合法。
  - 接口影响核实：`payload/dist/utilities/addLocalesToRequest.js` 的 `sanitizeLocales` 在 `fallback: true` 且请求 locale 不在 `localeCodes` 时回落 `defaultLocale`（`?locale=en` → zh，E2E 已实测 200 + 中文内容）；`/api/preview`、`/api/preview-token` 已显式 `locale: 'zh'`（仍在 `localeCodes` 内）继续有效；E2E 实测发布中文文章的默认/`zh`/`en` 读取与预览令牌/预览接口均正常。
  - 数据库/schema 核实：`@payloadcms/drizzle/dist/postgres/init.js` L24 用 `localization.locales.map(code)` 定义 Postgres 枚举 `enum__locales`；dev/test（`push: NODE_ENV !== 'production'`）启动时由 Payload schema push 处理枚举变化；生产 `push: false` 不推送 schema，现有枚举仍含 `zh`，中文读写不受影响；localized 字段表结构/字段不变、无新增迁移文件。
  - `payload-types.ts` 由 `pnpm generate:types` 重新生成：仅 `Config.fallbackLocale` / `Config.locale` 类型收窄（`'zh' | 'en'` → `'zh'`，`2 insertions / 2 deletions`），与配置一致故一并提交。
- 隐藏顶栏 Locale 切换（Payload `Localizer` 只要 `config.localization` 为真就渲染，见 `@payloadcms/ui/dist/elements/Localizer/index.js`、`elements/AppHeader/index.js` L96–117）：
  - `custom.scss` 以 `display: none !important` 隐藏（**只隐藏不卸载 DOM**，避免 React 水合/状态报错）：
    - `.app-header > .localizer`、`.app-header__localizer`（实际 DOM：`div.localizer.app-header__localizer`）
    - `.app-header__localizer-spacing`、`.localizer-button`（实际 DOM：占位 `div.localizer-button.app-header__localizer-spacing` 与 Popup 按钮内 `div.localizer-button`，含 `Locale: 简体中文` 文本）
    - `.localizer`（兜底）
  - 另隐藏编辑页 dots 操作菜单中的 `#copy-locale-data__button`（`CopyLocaleData`，`showCopyToLocale = localization && !disableCopyToLocale` 在单语言下仍会渲染但无意义；位于 portal/popup 按钮列表中，保留 DOM 与功能逻辑，仅隐藏入口）。
  - `localized` 字段标签自带的 `— 简体中文`（Payload `FieldLabel` 的 locale 指示，非语言切换）保持原样。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/components/UserAvatar.tsx` | 新增：服务端默认头像组件（首字母规则 + `.avatar` 结构） |
| `apps/cms/src/payload.config.ts` | `admin.avatar` 注册 `UserAvatar`；`localization.locales` 收口为仅 `zh`（含其中文注释说明） |
| `apps/cms/src/app/(payload)/custom.scss` | 追加「顶栏默认头像与隐藏 Locale 切换」段（47 行）：`.app-header__account`/`.avatar` 样式、Localizer 隐藏、copy-locale 入口隐藏；未改 T-010 侧栏段与 `.card` |
| `apps/cms/src/app/(payload)/admin/importMap.js` | `pnpm generate:importmap` 重新生成（新增 `/components/UserAvatar#UserAvatar`），未手改 |
| `apps/cms/src/payload-types.ts` | `pnpm generate:types` 重新生成（仅 `locale`/`fallbackLocale` 类型收窄） |
| `tests/e2e-admin/identity.spec.ts` | 新增：AC-012 / AC-013（回归 AC-001/AC-010）E2E，3 用例 × 双视口项目 |
| `tests/e2e-admin/README.md` | 新增 `identity.spec.ts` 说明与 T-011 顶栏身份区/单语言约定 |

未改其他 `apps/` 文件、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型/CR/STATUS 文档；未新增 npm 依赖；未提交 `.env` 或密钥；`apps/cms/next-env.d.ts` 的 dev 噪声已 `git restore`。

## 3. TDD 红→绿证据

- **红**（实现前，`tests/e2e-admin/identity.spec.ts`，`--project admin-desktop`）：
  - 结果：**3 failed / 1 passed**（1 passed = `admin-setup` 种子登录）。
  - 失败原因（符合预期）：
    1. 头像用例：`.app-header__account .avatar` 不存在（实际渲染 Payload 默认 Gravatar `<img alt="yas" class="gravatar-account" src="https://www.gravatar.com/avatar/...">`）。
    2. Locale 用例：`.app-header__account .avatar` 不存在；同时实际 DOM 中 `.localizer.app-header__localizer` 与 `.localizer-button` 可见（`Locale: 简体中文`）。
    3. 单语言用例：原 HTML 断言未命中（Next RSC 载荷加密不暴露 `localeCodes`，红跑后改为 DOM 可观测方案：临时解除隐藏样式打开 Localizer 下拉检查语言选项数量）。
  - 说明：首次红跑因本机残留嵌入式 PostgreSQL（5433 端口进程不可用、连接挂起）导致 webServer 健康检查 240s 超时；结束残留进程后重跑得到上述预期红。
- **绿**（实现后，同命令）：
  - `identity.spec.ts --project admin-desktop`：**4 passed（42.3s）**（setup + 3 用例）。
  - `identity.spec.ts --project admin-laptop`：**4 passed（43.1s）**。
  - 覆盖点：
    - AC-012：`.avatar` 可见、`aria-hidden="true"`、文本为邮箱首字母大写（`A`）、30×30px、圆形、`linear-gradient` 含 `rgb(20, 184, 166)`（`--brand-500`）与 `rgb(17, 94, 89)`（`--brand-800`）、白色 700；`img.gravatar-account` / 账号区内 `img` / `img[src*="gravatar"]` 均为 0；`page.on('request')` 无 `gravatar.com` 请求；账号链接 `aria-label` 非空且 `getByRole('link', { name })` 命中 1 个；点击可进入 `/admin/account` 且头像仍在；侧栏 `a.nav__log-out[href="/admin/logout"]` 可见。
    - AC-013：仪表盘 / 文章列表 / 产品编辑页：`.localizer`/`.localizer-button`/`.app-header__localizer`/`.app-header__localizer-spacing` 无任何可见节点（display/visibility/尺寸均不可见）；顶栏 `innerText` 不含 locale 文案、页面可见 `innerText` 不含 `Locale:`；顶栏无可见 `[data-locale]`；编辑页 `#copy-locale-data__button` 若在 DOM 中必为隐藏；临时解除隐藏后 Localizer 下拉仅 1 个选项且含「简体中文」、不含 English / `(en)`；`/api/posts` 创建已发布中文文章后默认 / `locale=zh` / `locale=en`（回落 zh）均返回中文标题；`/api/preview-token?slug=` 与 `/api/preview?token=` 正常（用例数据前缀 `e2e-t11-`，测试内 `finally` DELETE 清理）。

## 4. 自查命令与真实结果

| 命令 | 结果 |
|---|---|
| 红测：`pnpm exec playwright test --config tests/playwright.admin.config.ts identity.spec.ts --project admin-desktop --reporter=line`（实现前） | 3 failed / 1 passed（预期红；首次因残留 PG 连接挂起健康检查超时，清理残留进程后重跑） |
| 绿测：同上（实现后） | **4 passed（42.3s）** |
| 绿测：`... identity.spec.ts --project admin-laptop` | **4 passed（43.1s）** |
| 回归：`... sidebar.spec.ts tokens.spec.ts navigation.spec.ts --project admin-desktop` | **14 passed / 1 failed（2.3m）**；失败为 `navigation.spec.ts`「从后台首页经侧边导航直达任一功能页面」— Next dev 瞬时 RSC 错误 `Uncaught TypeError: Cannot assign to read only property 'payload'`，页面显示 Next 错误页「This page couldn't load」 |
| 复跑：`... navigation.spec.ts --project admin-desktop`（全 spec） | 6 passed / 1 failed（同一用例、同一 RSC 错误；其余 6 用例通过） |
| 复跑：`... navigation.spec.ts --project admin-desktop -g "点击次数"`（2 次） | 每次均 1 failed（同一 `Cannot assign to read only property 'payload'`） |
| **基线对照**：临时移除 `admin.avatar` 配置（保留 localization 单 zh 与其余改动）后同命令 `-g "点击次数"` | **仍 1 failed，同一 `Cannot assign to read only property 'payload'` 错误** → 判定为 Next dev（Turbopack + React Flight）既有瞬时/本机 RSC 水合 flake（与 T-010 报告记录的错误与基线对照一致），非 T-011 引入；已恢复 `admin.avatar` 配置并重新 typecheck/build |
| 回归：`... a11y-viewport.spec.ts --project admin-desktop` | **5 passed（50.6s）**（setup + 4 用例） |
| 回归：`... a11y-viewport.spec.ts --project admin-laptop` | **5 passed（50.6s）** |
| `pnpm typecheck` | 通过（`apps/cms` `next typegen && tsc --noEmit` 通过；`apps/web` 0 errors / 5 hints） |
| `pnpm build` | 通过（web + cms Next 16.3.3 编译/TS/静态生成成功） |
| `pnpm test`（前台） | **82 passed / 2 skipped（1.4m）**，与基线一致 |
| 代码生成 | `pnpm generate:importmap` 仅新增 `UserAvatar` 导入/映射；`pnpm generate:types` 仅 `payload-types.ts` 2 行类型收窄 |

未在本任务跑全量 `pnpm test:admin`（按测试纪律留给 T-013 一次性执行）；未运行/不涉及长时空等或 CI 循环轮询。`apps/cms/next-env.d.ts` 运行期改动已 `git restore`，未提交。

## 5. 偏差与范围

- 偏差：
  1. **账号可访问名称**：Payload 3.93 `AppHeader` 账号链接本身只渲染头像图标（无邮箱文本），可访问名称为 `aria-label="Account"`（`authentication:account`，按 D-4 保持英文 UI 文案，本任务未改 i18n 键）；原型 `app.js` 顶栏的「头像 + 邮箱 + 下拉菜单」为原型演示结构，Payload 实际为「头像链接 → `/admin/account`」。E2E 按实际 DOM 断言 `aria-label` 非空、角色可定位、点击进入账号页及退出登录链接可用；未为顶栏新增邮箱文本或下拉菜单（非本任务 AC-012 要求，避免超出方案）。
  2. 额外隐藏 `#copy-locale-data__button`（编辑页 dots 菜单「复制到其他语言」）：Payload 只按 `localization` 是否为真渲染该入口，单语言下仍会残留；按「确保无其他语言切换入口残留」要求以 CSS 隐藏入口、保留 DOM。
  3. 单 zh 配置触发 dev/test 下 schema push 对 `enum__locales` 枚举的调整（Payload 由 `localization.locales` 生成枚举）：无新增迁移、未改任何 localized 字段表结构；生产 `push: false` 不推送 schema。
- 超范围：**无**（未涉及 T-012 的列表头部/工具栏与 `Create New` 文案；未改权限/数据模型/接口；未改既有侧栏/`.card` 样式断言）。

## 6. 提交、推送与 CI

- 代码+测试提交：`cdccccb` `feat(FEAT-003): add default avatar and hide locale switcher [T-011]`（7 files, +347 / -7）
- 推送：`git push origin main` 成功：`e17b375..cdccccb main -> main`
- CI（推送后 `gh run list --branch main --limit 4` 查询）：`cdccccb` 的 `CI` run **`52668273622`** 状态 `in_progress`（https://github.com/TSamSun/Monorepo/actions/runs/52668273622）、Build & Deploy run `52668273707` `in_progress`；推送时立即查询曾尚未列出。上一提交结果：`e17b375` CI run `52663664644` success、`2bbf650` CI run `52663459150` success、Build & Deploy run `52663459076` success。按纪律不等待/不轮询，`verify` + `admin-e2e` 最终结论待查看：https://github.com/TSamSun/Monorepo/actions/runs/52668273622 （如失败再回 `/build` 按日志处理）
- 报告提交：`docs(FEAT-003): add T-011 delivery report [T-011]`（推送后其 run 待查看；仅文档变更）

## 7. 已知限制与后续建议

- 本机 `navigation.spec.ts` 直达用例持续遇到 Next dev 既有 RSC 错误（已通过移除 `admin.avatar` 的基线对照确认非本任务引入）；目标用例与 `sidebar`/`tokens`/`a11y-viewport` 复跑通过，最终以 CI（Linux 全新构建）`admin-e2e` 为准。若 T-013 全量回归仍频繁复现，建议由 lead 统一评估（如 dev 模式测试重试或 Next dev 配置），不属 T-011 范围。
- 生产库若历史上存在 `_locale='en'` 的 localized 行，单 zh 配置下不会删除/迁移这些行（只读 zh 不受影响），但保留着不可见冗余数据；上线前如需确认可在只读库检查 `posts_locales` 等表 `_locale` 分布（预期只有 `zh`）。
- 编辑页 localized 字段标签仍显示「— 简体中文」（Payload `FieldLabel` locale 指示，非切换控件）；后台 UI 通用文案仍为英文（D-4 / Q-002，`Create New` 等列表关键文案中文化由 T-012 处理）。
- 后续 T-012（列表头部布局 + 筛选/搜索工具栏）继续按 CR-001 执行；T-011 仅改顶栏账号区与 Localizer 隐藏，与 T-012 的列表区域无 DOM 冲突。
