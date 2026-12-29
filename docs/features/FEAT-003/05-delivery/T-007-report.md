# T-007 交付报告 · 用户/媒体/供应商/站点设置视觉统一

- 日期：2026-12-29
- 功能：FEAT-003（aicoglab.com/admin 后台管理界面整体改版与体验设计）
- 任务：T-007「用户/媒体/供应商/站点设置视觉统一」（规模 M，依赖 T-002、T-003 已完成）
- 覆盖验收标准：**AC-001**（这些页面 token 统一与旧硬编码色清零）、**AC-006（一期口径：统一视觉 + 不回归）**、**AC-007（一期口径：统一视觉 + 不回归）**
- 状态：已完成（代码/测试 + 本地自查 + 推送 + CI 回填见 §6、§7）

## 1. 变更摘要

严格按 `03-design/plan.md` T-007 与 `details.md` §4 / ADR-007 执行：**只做样式收敛与 className 级微调，不改任何业务逻辑、access、hooks、端点契约、权限模型（Q-005）**，不新增依赖。

1. **`custom.scss` 剩余硬编码色收敛（T-002 报告 §5 收尾项全部核销）**：
   - `.markdown-import-*` 旧蓝/灰调色板（约 60 处 `#1c1c22`/`#3b5bdb`/`#6a6a74`/`#fffaf0` 等）→ 全部改为 `--theme-elevation-*` / `--theme-success-*`、FEAT 状态 token（`--success*`/`--warning*`/`--danger*`）与品牌 token（主按钮/激活模式 `--brand-700`/`--brand-800`）；弹窗本体补 `1px solid var(--theme-elevation-150)` 描边与 `--theme-elevation-0` 底色（暗色随主题变量可用）。
   - `.immersive-markdown-editor` 选区 `rgba(47,125,109,.22)` → `color-mix(in srgb, var(--brand-700) 22%, transparent)`。
   - `.editor-image-edit-btn` 白色半透明描边 `rgba(255,255,255,.35)` → `color-mix(in srgb, var(--surface) 35%, transparent)`。
   - 20 处 `box-shadow` rgba 与 token 定义层 hex 按 T-002 口径保留（非色值硬编码 / token 单一事实来源）。
2. **供应商/用户/媒体/站点设置样式 token 化收尾**：
   - 列表页标题区「Create New」pill 按钮（`.list-create-new-doc__create-new-button.btn--style-pill`）映射为品牌主色（`--brand-700`/白字/`--brand-800` hover）；非空用户列表此前只有灰色 pill 入口，现与主按钮一致。
   - `.table th` 表头改用辅助文字色 `--theme-elevation-500`（#566863，白底 ≥4.5:1，此前为 `--color-base-400` 2.66:1）。
   - 供应商列表（`.provider-list-*`）：`table-wrap`/`empty` 圆角 12px；`badge` 基类与 `.is-on`/`.is-off`/`.is-default` 使用 success/neutral/brand 状态 token；能力标签 `.provider-list__tag` 改为中性 tag token，默认项 `.is-default` 用 brand token；供商标识 `.provider-list__provider` 用 brand token；密钥掩码 `.provider-list__mask` 等宽 + gray-50 底 + gray-200 边 + 4px 圆角，未配置 `.is-missing` 用 danger 徽标样式（与首版原型 `.badge--default`/`.badge--error`/`.tag`/`.key-mask` 对齐）。
   - 站点设置渠道卡片 `#field-socialChannels .array-field__row`：12px 圆角、`--theme-border-color` 描边、`--theme-elevation-0` 背景（仅该数组字段，不影响 Products 数组）。
   - 保留既有布局/尺寸/响应式与沉浸写作 `display: none` 守卫规则；未覆盖 `.card` 背景/圆角（tokens.spec 断言保持）。
3. **`ProviderListView.tsx` 仅 className/展示级调整（无逻辑变更）**：
   - `Tag` 支持可选 `className`，AI 默认项 tag 加 `is-default`；`isDefault` 列徽标改用 `.provider-list__badge.is-default`（默认）/`.is-off`（否）；密钥掩码无 last4 时加 `is-missing`。渲染文案/排序/删除/搜索/分页逻辑不变。
4. **`tests/e2e-admin/visual-pages.spec.ts` 新增**（6 用例 × 双视口）与 `tests/e2e-admin/README.md` 更新（架构表 + T-007 约定）。

## 2. 文件清单

| 文件 | 变更 |
|---|---|
| `apps/cms/src/app/(payload)/custom.scss` | 剩余硬编码色收敛 + 列表 pill 主按钮/表头文字/供应商列表/站点设置渠道行 token 化（详见 §1、§3） |
| `apps/cms/src/components/ProviderListView.tsx` | 仅 className/展示级微调（Tag className、is-default 徽标、is-missing 掩码），无业务逻辑改动 |
| `tests/e2e-admin/visual-pages.spec.ts`（新增） | T-007 视觉统一 + 媒体/供应商/用户/设置回归（6 用例，双视口自动执行） |
| `tests/e2e-admin/README.md` | 架构表新增 visual-pages.spec.ts 行；补充 T-007 token 约定、MediaPicker 回归入口、站点设置/图库供应商快照恢复与 AI 供应商保存约定 |
| `docs/features/FEAT-003/05-delivery/T-007-report.md`（本文件） | 交付报告 |

未改：`ProviderSaveButton.tsx`、`MediaPicker.tsx`、`ImageEditDialog.tsx`、collections/globals、endpoints、`payload.config.ts`、importMap（无新组件注册）、`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档；未新增 npm 依赖；未改 `apps/` 其他任务的已完成文件。

## 3. 硬编码色审计前后对比（custom.scss）

审计命令：`Select-String -Path "apps/cms/src/app/(payload)/custom.scss" -Pattern "#[0-9a-fA-F]{3,6}|rgba?\("`（等价于 T-002 报告 §5 的 grep）。

| 指标 | 任务前（HEAD） | 任务后 | 说明 |
|---|---|---|---|
| 命中总行数 | 147 | 95 | 125 hex + 22 rgba → 75 hex + 20 rgba |
| 非 token 硬编码 hex | 旧调色板约 60 行（`.markdown-import-*` 等） | **0** | 余下 73 行为 ①/② token 定义层，2 行为注释中引用 token 值 `#566863` |
| 非阴影硬编码 rgba | 选区 1 + 图片编辑描边 1 + 遮罩若干（T-002 已处理） | **0** | 余下 20 行全部为 `box-shadow`（17）与 `--shadow-*` token 定义（3），按口径允许 |

已核销清单：`.markdown-import-*` 旧蓝/灰/琥珀硬编码（`#1c1c22`/`#3b5bdb`/`#6a6a74`/`#fffaf0`/`#f2f2f5`/`#c8c8d2`/`#f1f4ff`/`#e8ecff`/`#d5d5de`/`#2a2a33`/`#f4f4f7`/`#bcbcc8`/`#33333d`/`#e4e4eb`/`#fafafc`/`#ececf2`/`#44444f`/`#f0d9a8`/`#6b4e16`/`#d9c9a3`/`#4a3a17`/`#fff1f1`/`#b42318`/`#bfe5cd`/`#f3fbf6`/`#166534`/`#5c5c66`/`#15803d` 等）；编辑器选区 `rgba(47,125,109,.22)`；图片编辑按钮描边 `rgba(255,255,255,.35)`；供应商列表旧 `--info-*` 蓝标签 / elevation 灰徽标与掩码 / 8px 容器圆角。

## 4. 新增/修改的测试与红→绿证据

### 4.1 `tests/e2e-admin/visual-pages.spec.ts`（6 用例 × `admin-desktop` / `admin-laptop` 双视口）

| 用例 | 覆盖 | 断言要点 |
|---|---|---|
| AC-001 视觉统一：用户管理、媒体库与站点设置页关键元素跟随 token 且无旧硬编码色 | AC-001 | 用户管理列表：正文 `#1a2623`、Create New 按钮品牌 `rgb(15,118,110)`/白字/4px/对比度 ≥4.5、表头辅助色 `#566863` 对比度 ≥4.5；用户新建页保存按钮品牌色与字段标签色；媒体库列表正文与 Create New 品牌色；站点设置字段说明辅助色对比度；每页扫描全部元素计算样式，无旧硬编码色（`#2563eb`/`#7a7a86`/`#d8d8de`/`#3b5bdb`/`#1c1c22` 等 40 个旧色） |
| AI 供应商列表徽标/标签/掩码 token 化；Key 留空保存保持原值且密钥不回显 | AC-001、AC-007 | 创建 `e2e-t7-` 带 Key(`abcd`)/无 Key 两条供应商：说明辅助色、新建按钮品牌色、表格容器圆角 12px 白底；已启用徽标 success 三色 + 对比度；能力标签 neutral 三色；默认项 tag brand 三色且文案「文本」；已配置掩码 `••••••••abcd` gray-50/gray-200/4px；未配置掩码 `.is-missing` danger 三色且文案「未配置」；旧色扫描；编辑页 `#field-apiKeyInput` 为空、`#field-apiKeyLast4=abcd`，改名保存后跳回列表页，API 验证名称更新、`apiKeyLast4` 仍 `abcd`、响应不含明文 Key、`apiKeyEncrypted` 未下发 |
| AI 默认文本唯一、图库供应商默认唯一与种子恢复、Napkin/能力组合校验 | AC-007 | API 创建 AI-C（默认文本）与 AI-D → PATCH AI-D 默认 → AI-C 自动取消；Napkin 无 Key 400「Napkin 供应商需要填写 API Key」；openai-compatible 勾 image 400；图库：快照 3 条种子（无 Key）→ 临时删除 pexels/unsplash 槽位 → 创建 `e2e-t7-` Pexels/Unsplash 带占位 Key 且默认 → 新默认使旧默认自动取消失败则报错；默认项停用 400；图库列表视觉（供商标识 brand、启用 success、默认 brand 徽标、旧默认 neutral 徽标、掩码 `••••••••1111`、Pixabay 未配置 danger、容器 12px、说明/新建按钮、旧色扫描）；`afterAll` 删除临时记录并按快照重建 Pexels/Unsplash 种子 |
| MediaPicker 上传 PNG → 选中插入文章封面保存 → 元数据编辑保存 → 列表渲染与清理 | AC-006（一期） | 草稿文章自动进沉浸写作 → 抽屉「从媒体库选择」打开 `.media-picker-overlay`（弹窗白底 12px、主按钮品牌色对比度、弹层旧色扫描）；内联 16×16 PNG 经 `.media-picker input[type=file]` 上传成功（提示「已上传到媒体库」、API 确认 source=upload/16×16）；MediaPicker 元数据弹窗编辑 alt/caption/credit 保存（提示「媒体元数据已保存」、API 验证）；选中插入更新封面输入框 → 保存草稿成功 → API 验证 `coverUrl`/`coverAlt`；媒体库列表渲染新素材与 alt；非栅格上传 400；`afterAll` 删除测试媒体与草稿文章 |
| 站点设置添加渠道：卡片 token 样式、保存成功后恢复原值 | AC-001 | 读取原值 → 添加渠道行：行容器 12px 圆角、白底、`#dce5e1` 描边；脏后 `#action-save` 品牌主色白字；填显示名称/账号 ID 保存 → API 轮询读到新渠道；随后 API 恢复原值并验证 `socialChannels` 与原始一致（`afterAll` 兜底恢复） |
| 新建测试用户（Payload 默认校验）并 API 验证，afterAll 清理 | AC-001（用户页视觉/回归） | UI 新建 `e2e-t7-...@e2e.local`（邮箱/密码/确认密码，不新增自定义校验）→ API 查到用户；断言无 `role` 字段（Q-005）、无 `password` 回显；`afterAll` 按 id + 邮箱前缀清理 |

### 4.2 红（实现前）

命令：`pnpm exec playwright test --config tests/playwright.admin.config.ts visual-pages.spec.ts --project admin-desktop --reporter=line`

结果：**5 failed, 2 passed（2.2m）**（2 passed = `admin-setup` + 媒体回归用例；媒体选择器样式在 T-002 已 token 化，故该链路先绿）。失败与预期一致（日志 `tests/.output/t007-red.log`）：

- 用户管理页「Create New」按钮背景实际 `rgb(220, 229, 225)`（期望 `rgb(15, 118, 110)`）；
- AI 供应商/图库供应商 `.provider-list__table-wrap` 圆角实际 `8px`（期望 12px）；
- 站点设置渠道行圆角实际 `4px`（期望 12px）；
- 用户新建用例失败为测试自身 bug（`expect.poll` 返回值未取到 id → 读取 `users/undefined` 404），随后修正测试（改为 poll 后重新查询取 id）；同步加清理 id 合法性守卫。

### 4.3 绿（实现后）

- 调整断言（图库默认徽标断言到新默认 Unsplash 行、旧默认 Pexels 行断言 neutral 徽标；AI 保存后 URL 允许查询串）后单跑 AC-007：`3 passed (56.8s)`（日志 `tests/.output/t007-green-retry2.log`）。
- 目标 spec 桌面项目全量：**`7 passed (2.9m)`**（`admin-setup` + 6 用例，日志 `tests/.output/t007-green-2.log`）。
- 双视口全量结果见 §6 `pnpm test:admin`。
- **CI 首跑暴露的初始化时序问题与修复**（`ff334b3`）：CI 全新测试库下 `admin-desktop` 与 `admin-laptop` 的「用户管理/媒体库/站点设置」用例失败——用户新建页 `#action-save` 在表单初始化完成前为 disabled 状态（背景 `rgb(208,218,213)` = `--color-base-200`），首跑在 `.doc-header` 可见后立即读取计算样式命中 disabled 背景。已在读取前等待 `#action-save` `toBeEnabled()`（表单初始化完成后恢复品牌主色）；修复后目标 spec 桌面复跑 **`7 passed (3.3m)`**（`tests/.output/t007-green-3.log`），CI 全量 `67 passed (12.3m)`（见 §7）。

## 5. 偏差与说明

- **补充的样式规则**（均在 T-007 视觉收尾范围内，未扩 AC）：列表标题区 Create New pill 按钮品牌化（用户/媒体等非空列表唯一新建入口，满足 AC-001 主按钮品牌色断言）、`.table th` 辅助文字色（原 base-400 对比度 2.66:1，调整为 #566863 5.91:1，与字段说明/导航分组统一）、站点设置 socialChannels 行卡片 token（12px 圆角/白底/token 描边）。均为 token/组件微调层，未覆盖 `.card` 背景/圆角（tokens.spec 仍断言 12px + `#f6f9f7`）。
- **`.markdown-import-*` 视觉微调**：弹窗补 1px token 描边；主按钮/激活模式改为品牌主色（原为黑底白字）；其余布局/尺寸/响应式规则原样保留。未在 E2E 中打开 Markdown 导入弹窗逐项断言（用 grep 审计 + 计算样式页面扫描兜底）。
- **测试 PNG**：以内联 base64（16×16 PNG，经 `sharp` 生成）通过 `setInputFiles` 上传，不新增 `tests/fixtures/` 文件（遵守任务只允许写 `tests/e2e-admin/` 的范围）；上传文件在 `tmp` 媒体区由 `afterAll` 删除测试媒体记录清理。
- **图库供应商默认唯一性测试的数据策略**：`stock-providers.provider` 为唯一枚举（pexels/unsplash/pixabay 三个种子已占满），正例唯一性必须临时占用槽位。用例先快照种子（当前均无 Key），仅删除无 Key 的种子槽位并创建 `e2e-t7-` 临时记录，`afterAll` 删除临时记录并按快照重建种子（经实测：Pexels/Unsplash 恢复为同名字段且无 Key/非默认，Pixabay 原记录未动）。**未改动真实密钥或管理员账号**；若测试库种子携带 Key 用例会显式断言失败而不删除（防误删）。
- **用户新建校验**：沿用 Payload 默认（未实现原型演示的 ≥10 位阈值，符合 details §7 Q-e）。
- **是否超出方案范围**：**无**。无新接口/数据模型/依赖/权限变更；未改受保护文件；未改其他任务已完成业务逻辑；`ProviderListView.tsx` 仅展示级 className 调整。
- 本地 `next dev` 曾写入 `apps/cms/next-env.d.ts`（自动生成噪声），已 `git restore` 还原不提交。

## 6. 自查命令与结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `pnpm exec playwright test --config tests/playwright.admin.config.ts visual-pages.spec.ts --project admin-desktop --reporter=line`（红） | 预期失败（EXIT=1） | **5 failed, 2 passed (2.2m)**，失败原因见 §4.2 |
| 同命令（绿，桌面全量） | ✅ 通过（EXIT=0） | **7 passed (2.9m)**（setup + 6 用例） |
| `pnpm typecheck` | ✅ 通过（EXIT=0） | `apps/cms typecheck: Done`；`apps/web` 0 errors / 5 hints（既有） |
| `pnpm build` | ✅ 通过（EXIT=0） | Next compiled successfully；`/admin/[[...segments]]`、`/api/[...slug]` 路由正常 |
| `pnpm test`（前台回归） | ✅ 通过（EXIT=0） | **82 passed, 2 skipped (1.4m)**（与基线一致） |
| `pnpm test:admin`（全量后台 E2E，双视口，首次 `a824ae1`） | 66 passed, 1 failed（EXIT=1，29.5m） | 唯一失败为既有 `navigation.spec.ts:102`（admin-desktop）：`page.goto('/admin')` 后 `.template-default` 未渲染，WebServer 日志 `[browser] Uncaught TypeError: Cannot assign to read only property 'i18n' of object '#<Object>'`（Next dev 客户端 chunk/HMR 瞬时异常，非 T-007 改动）；T-007 新增 12 用例（6×2 视口）全部通过；日志 `tests/.output/t007-admin-full.log` |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts navigation.spec.ts --project admin-desktop --reporter=line`（瞬时失败复跑确认） | ✅ 通过（EXIT=0） | **7 passed (3.4m)**（日志 `tests/.output/t007-nav-rerun.log`），确认为瞬时 dev 异常 |
| `pnpm exec playwright test --config tests/playwright.admin.config.ts visual-pages.spec.ts --project admin-desktop --reporter=line`（修复 CI 时序断言后） | ✅ 通过（EXIT=0） | **7 passed (3.3m)**（日志 `tests/.output/t007-green-3.log`） |
| CI run `52539076579`（`ff334b3`） | ✅ success | `verify` success 1m56s；`admin-e2e` success **67 passed (12.3m)**（见 §7） |

## 7. 提交、推送与 CI

- 提交 1（代码/测试/README）：`a824ae1` `feat(FEAT-003): unify user/media/provider/site-settings visuals with tokens [T-007]`
- 提交 2（CI 首跑时序修复）：`ff334b3` `test(FEAT-003): wait for user create form init before save button style assert [T-007]`
- 推送：两次均已 `git push origin main` 成功（`2810d8b..a824ae1`、`a824ae1..ff334b3`；首次推送曾遇一次网络 `Connection was reset`，重试成功，无 force push）。
- CI 首跑（`a824ae1`，run `52535835029`，https://github.com/TSamSun/Monorepo/actions/runs/52535835029 ）：`verify` success；`admin-e2e` **failure**（65 passed, 2 failed：`visual-pages.spec.ts:360` 用户新建页 Save 按钮初始化前 disabled 背景），按上述 `ff334b3` 修复重推。
- CI 最终（`ff334b3`，run `52539076579`，2026-12-29 14:15Z 触发，**success** — https://github.com/TSamSun/Monorepo/actions/runs/52539076579 ）：
  - job `Typecheck & Build`（`verify`）：**success**，14:15:33Z → 14:17:29Z（≈1m56s）— https://github.com/TSamSun/Monorepo/actions/runs/52539076579/job/162551858645
  - job `Admin E2E (Playwright)`（`admin-e2e`）：**success**，14:15:34Z → 14:28:49Z，日志 `67 passed (12.3m)` — https://github.com/TSamSun/Monorepo/actions/runs/52539076579/job/162551858281
- 报告提交：本报告以 docs-only 提交追加在 `ff334b3` 之后（推送后另起 CI run，仅文档变更；结论以 GitHub Actions 页面为准）。

## 8. 已知限制与后续建议

- **本地全量瞬时时序**：全量 `pnpm test:admin` 首次运行出现既有 navigation 用例的 Next dev 客户端 chunk 瞬时异常（复跑 7 passed），与 T-006 记录现象同类、与 T-007 改动无关；CI 全量 `67 passed` 为完整的双视口通过记录。T-008 如做全量回归可继续观察该瞬时噪声。
- **弹窗未做 E2E 逐项样式断言**：`.markdown-import-*` 弹窗旧调色板已全部 token 化（grep 审计 0 非 token hex）且弹窗底色/描边跟随 `--theme-elevation-*`，但未新增打开 Markdown 导入弹窗的 E2E（避免扩大本任务范围）；如需可在 T-008 加入一次导入弹窗冒烟。
- **UI 负向反馈**：Napkin 无 Key、非法能力组合、图库默认停用均以 API 级 400 消息断言覆盖；`ProviderSaveButton` 表单错误提示沿用既有机制未单独加 UI 负例用例（T-008 回归链路可补）。
- **暗色模式**：按口径不设计不验收；`markdown-import-*` 收敛改用主题变量后暗色下随主题映射（未做暗色截图验收）；tokens.spec 暗色冒烟保持通过。
- **图库种子恢复**：默认唯一性用例会重建 Pexels/Unsplash 种子记录（字段与 Key 状态保持原样，记录 id 变化）；测试库中其它用例不依赖其 id，但若未来改为依赖需知悉。
- **未覆盖验证**：未运行 `scripts/regression-immersive-save.mjs`（需真实 CMS 手工环境，T-006/T-008 覆盖）；未做人工浏览器视觉抽查（用户验收阶段进行）。
- 后续 T-008 建议：在 8 个关键页补齐 1280×800 / 1440×900 横向溢出与对比度全量度量（本次新确认 `.table th`、列表 Create New pill 主按钮、供应商徽标/标签/掩码均满足 ≥4.5:1 文本对比度）。
