# 实现报告 — T-002 主题切换改为太阳/月亮两态图标并收口 system（桌面 + 移动面板）

- 功能：FEAT-001
- 日期：2026-12-28
- 分支：`main`（工作区未提交；HEAD = `999d23d7e9e6b488c3920639a0a7b397186b9808`，即 STATUS.md 记录的本期基线 SHA）
- 覆盖 AC：AC-001、AC-002、AC-003、AC-004、AC-005、AC-006、AC-007（实现 + 自动化）、AC-016（组件侧实现，跨页验证在 T-005）、AC-020、AC-021（自动部分）、AC-023（自动部分）
- 依据：`04-plan/tasks.md` T-002、`03-design/architecture.md` §3 C-1/C-3/C-4/C-5、§4 主题收口、§5 图标契约、§11；`api-contract.md` §2/§3/§5；`data-model.md`；`test-strategy.md` §5/§6；`adr/ADR-001-theme-two-state-system-compat.md`；`02-prototype/interaction-spec.md`、`design-notes.md`；`prototypes/FEAT-001/index.html` L688–689
- **流程说明：本次为合并实现（用户豁免逐任务 verify，见 `STATUS.md`「流程豁免记录」2026-12-28），待统一 verifier 验证。**

## 变更摘要与文件

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `apps/web/src/components/SiteHeader.astro` | 修改 | 桌面主题组（原 L44–48）与移动面板主题组（原 L78–85）各改为**恰 2 枚图标按钮**：`type="button"`、`data-theme-set="light"\|"dark"`、`aria-label`/`title` =「亮色主题」/「暗色主题」、初始 `aria-pressed="false"`；按钮内仅 1 个内联 SVG（`viewBox="0 0 24 24"`、`fill="none"`、`stroke="currentColor"`、`stroke-width="1.7"`、`stroke-linecap="round"`、太阳/月亮几何逐字取自原型 L688–689；月亮另带 `stroke-linejoin="round"`；统一加 `aria-hidden="true"`、`focusable="false"`），无任何文字节点；删除 `data-theme-set="system"` 按钮；移动按钮补齐 `aria-label`/`title`；容器 `role="group" aria-label="主题切换"` 与 `.mobile-theme-label`「主题」保留不动 |
| `apps/web/public/assets/site.js` | 修改 | 主题 IIFE 最小 diff：① 顶部注释更新；② `applyTheme()` 选中判定 `data-theme-set === mode` → `=== resolved`（+1 行注释）；③ `setMode()` 白名单 `light\|dark\|system` → `light\|dark`（+1 行注释）。`getMode()` / `resolveTheme()` / mql change 监听门槛 / 初始化 `applyTheme(getMode())` **零改动**；其它 IIFE 未触碰 |
| `apps/web/src/layouts/BaseLayout.astro` | 修改 | head 内联脚本**正常路径零改动**；仅 catch 分支加固：尝试 `window.matchMedia('(prefers-color-scheme: dark)').matches` 解析，mql 不可用/抛错才回退 `light`；`data-theme-mode='system'` 保留，并补设 `style.colorScheme = fallback` 与正常路径/不变量一致 |
| `apps/web/src/styles/style-07b-extra.css` | 修改 | 主题区（原 L2095–2147）：`.theme-switch button` 增 `width:34px; padding:0; display:inline-grid; place-items:center`（`height:28px` 等其余声明与 font-* 声明原样保留，取最小 diff）；新增 `.theme-switch button svg { width:15px; height:15px; display:block; pointer-events:none; }`；`:hover` 与 `[aria-pressed="true"]` 反色规则原样保留；`.mobile-theme-switch .theme-switch button` 的 `padding: 0 10px` → `padding: 0`；未新增 `theme-icon-btn` 类；未改 `.theme-switch` / `.mobile-theme-switch` / `.mobile-theme-label` 容器规则 |
| `tests/e2e/theme.spec.ts` | 新增 | 测试 T-01~T-05、T-07（①×2、②、③）、T-17、T-18（配 `helpers/contrast.ts`）、T-20（首帧 + head 脚本位置静态断言）、T-N1~T-N4；17 条用例（desktop + mobile 两 project 共 34 条）。存储种子一律 `context.addInitScript` |
| `tests/e2e/cross-page.spec.ts` | 新增 | 本任务仅落地测试 T-06（AC-006 移动面板主题切换，仅 mobile project 执行，desktop project 按视口跳过并注明原因）；T-14b/T-15/T-16/T-22/T-N6 由 T-005 扩展 |
| `tests/e2e/harness.spec.ts` | 修改 | 按 T-002 任务卡改写「现状基线：3 枚文字按钮」用例 → 非主题类断言「现状基线：header 基础结构（品牌 / 桌面导航 / 搜索入口 / 移动面板）渲染」，并注释原因（原断言随两态图标改版失效；主题断言见 theme.spec / cross-page.spec） |
| `docs/features/FEAT-001/05-delivery/T-002-impl.md` | 新增 | 本报告 |

未改动：`SiteFooter.astro`（`git diff` 0 行）、`apps/web/src/pages/index.astro`（由 T-003 负责）、`style-07b.css`（`git diff` 0 行）、其它页面/组件/CMS/部署配置、受保护文件（`.opencode/`、`.github/`、`AGENTS.md`、`opencode.jsonc`、`04-plan/**`、需求/设计/原型）；未 commit / 未 push / 未切分支。

## 关键决策

1. **图标契约**：几何逐字复制自 `prototypes/FEAT-001/index.html` L688–689（脚本校验：太阳 `<circle cx="12" cy="12" r="3.9"/>` + 8 射线 `<path ...>`、月亮 `<path d="M20.6 13.3A8.7 8.7 0 1 1 10.7 3.4a6.8 6.8 0 0 0 9.9 9.9Z"/>` 在两处按钮中逐字存在，`exactSunIntersect=True` / `exactMoonIntersect=True`）；按 architecture §5.1 追加 `focusable="false"`（原型无此属性），未改绘任何路径数据。
2. **选中态语义（ADR-001 方案 A）**：内部仍保留 `system` 模式 = 未显式选择；按钮选中只按 `resolved`（`data-theme`）同步，两枚图标在内部 `system` 下也能正确选中解析结果对应图标；`getMode` 继续只读兼容存量 `system`，零迁移。
3. **catch 加固与首帧一致**：`BaseLayout` catch 的 mql 解析与 `site.js` `getMode()` 存储不可用回退（dataset.themeMode=`system` → `resolveTheme('system')` → mql）解析出同一 `data-theme`，消除「存储不可用 + 系统深色」时先亮后暗的跳变（T-N2 用 `MutationObserver` 记录 `data-theme` 变更序列验证为 `['dark']`）。
4. **移动端可点性**：桌面 header 主题组（`.header-actions .theme-switch`）在 ≤960 断点下不被隐藏（仅 `.desktop-nav`、`.header-actions .search-trigger` 隐藏），因此两 project 均可点击桌面组按钮；移动组按钮点击在 T-06（mobile，展开面板后）验证。
5. **T-18 取色稳定性**：按钮有 `.18s` transition，首次运行采样到过渡中间帧导致误报；测试内 `page.addStyleTag` 关闭 `.theme-switch button` transition 后取终态计算值（仅测试侧，不引入产品代码改动）。

## grep 复核记录（R-007 防遗漏 + 契约核对）

- `theme-switch|mobile-theme|theme-set` 全量检索 `apps/web/src`：仅 `style-07b-extra.css` 主题区与 `SiteHeader.astro` 两处命中，无其它文件。
- 修改前两 CSS 检索 `theme-switch|mobile-theme`：
  - `style-07b.css`：**0 命中**；
  - `style-07b-extra.css`：8 命中，全部位于 L2095–2147 主题区（`.theme-switch`、`.theme-switch button`、`:hover`、`[aria-pressed="true"]`、`.mobile-theme-switch`、`.mobile-theme-label`、`.mobile-theme-switch .theme-switch`、`.mobile-theme-switch .theme-switch button`），**无任何媒体查询块内覆写**。
- 修改后复查（`grep theme-switch|mobile-theme apps/web/src/styles`）：`style-07b.css` 仍 0 命中；`style-07b-extra.css` 9 命中（L2095–2155，新增 `.theme-switch button svg` 一行），均在主题区、非媒体查询块。结论：未发现遗漏断点覆写；R-007 风险未触发。
- 另外确认：`localStorage` 在 `site.js` 仅主题 IIFE 两处（try/catch 包裹），无其它脚本访问（T-N2 覆写 `window.localStorage` 无 `pageerror`）。

## 测试与验证

| 命令（本会话经 `cmd /c` 执行） | 目的 | 结果 | 关键输出 |
|---|---|---|---|
| `pnpm test tests/e2e/theme.spec.ts tests/e2e/cross-page.spec.ts`（实现前，红） | TDD 红：确认新契约缺失 | **失败（按预期红）** | `31 failed, 4 passed, 1 skipped`（T-01~T-05、T-07×4、T-17、T-18、T-N1~N4 与 T-06 均红；典型：`svg` 计数 0、主题组 3 枚按钮、`system` 按钮 `aria-pressed=true`；T-06：面板 3 枚文字按钮） |
| 实现上述 4 个源文件后同上命令（绿） | TDD 绿：实现转绿 | 1 条失败 → 修复测试采样后全绿 | 首跑 `34 passed, 1 failed, 1 skipped`：仅 T-18 desktop 采到 transition 中间帧（`rgb(95, 99, 91) on rgb(21, 30, 27)` 对比度 2.77）→ 测试内禁用按钮 transition → 复跑 `T-18` 两 project 均通过 |
| `pnpm test tests/e2e/theme.spec.ts -g T-18` | T-18 定点复验 | 通过 | `2 passed`（desktop + mobile） |
| `pnpm test tests/e2e/home-removal.spec.ts tests/e2e/harness.spec.ts` | T-003 实现后回归 harness（含改写后的基线用例） | **通过，退出码 0** | `22 passed`（home-removal 6×2 + harness 5×2） |
| `pnpm test`（全量） | 全部自动化（T-001 冒烟 + 本任务 + T-003） | **通过，退出码 0** | `57 passed, 1 skipped (1.2m)`；skipped = T-06 在 desktop project（按视口设计跳过） |
| `pnpm test tests/e2e/theme.spec.ts`（追加尺寸断言后复跑） | 确认 T-18 新尺寸断言（34×28 / 15×15） | **通过，退出码 0** | `34 passed (50.6s)` |
| `pnpm typecheck` | 类型检查 | **通过，退出码 0** | `apps/web typecheck: 0 errors / 0 warnings / 5 hints`（hints 为既有，均非本任务引入）；`apps/cms typecheck: Done` |
| `pnpm build` | 构建回归（AC-024 链路） | **通过，退出码 0** | web（Astro）与 cms（Next）构建完成 |
| `git diff -- apps/web/src/components/SiteFooter.astro` | AC-014 零 diff 约束（T-14a 基线 `999d23d7e9e6b488c3920639a0a7b397186b9808`） | 通过 | 输出 0 行 |
| `git diff -- apps/web/src/styles/style-07b.css` | T-002 范围外零 diff | 通过 | 输出 0 行 |
| `git diff -- apps/web/src/pages/index.astro` | 确认 T-002 未改首页 | 通过 | 仅 T-003 的 5 处删除（见 T-003 报告） |
| 端口检查 `netstat -ano \| findstr "LISTENING" \| findstr ":4399 :3199"` | 无残留服务（R-003/R-010） | 通过 | 无 LISTENING 输出 |

- **先失败后通过证据（红→绿）**：
  - 首次红灯（实现前，`theme.spec.ts` + `cross-page.spec.ts`）：`31 failed, 4 passed, 1 skipped`。失败关键点：T-01/T-02/T-03/T-04/T-17/T-18/T-N4 均因按钮内 `svg` 计数 0；T-05 因存在 `data-theme-set="system"` 与主题组文字；T-07/T-N1/T-N3 因 `expectSelected` 收到 3 枚按钮且 `system` 按钮 `pressed=true`（例：`header 按钮数量 Expected 2 Received 3 ... {"set":"system","pressed":"true"}`）；T-N2 因首帧 `data-theme` 序列出现了 `light`（head catch 旧逻辑）再被 site.js 改为 `dark`；T-06 因面板内 3 枚文字按钮与「亮色/暗色/跟随系统」文案。
  - **如实说明**：T-20 两个用例（首帧 dark、head 脚本位置静态断言）在实现前即为绿——它们验证的是既有正常路径防闪变行为与既有 head 脚本位置（arch §4.3「正常路径零改动」），作为回归守护保留，未伪造红；真正的降级首帧跳变红→绿证据在 T-N2（见上）。
  - T-18 红→绿后曾因采样动画中间帧误报一次，已通过测试内禁用 transition 修正（未放宽断言：对比度阈值仍 ≥ 3:1，并新增 34×28 / 15×15 尺寸断言）。
- **浏览器验证**：真实 Chromium（Playwright，desktop 1440×900 / mobile 390×844 两 project）在构建产物环境（stub CMS + `dist/server/entry.mjs`，端口 4399/3199）完成全部断言（DOM、aria-pressed/is-active、computed style、对比度、键盘 Tab/Enter/Space、`colorScheme` 模拟、localStorage 种子/禁用覆写、首帧 `data-theme` 变更序列）。
- **未执行或不存在的检查及原因**：
  - `pnpm dev`（localhost:4321）人工目视抽查未执行：T-006 人工收尾已按 `STATUS.md` 流程豁免记录留待用户验收目视确认；本任务以构建产物环境双视口自动化（含尺寸/对比度/可见性）作为替代证据（R-004：AC 硬判据以构建产物环境自动化为准）。
  - 双态/双视口截图未写入 `05-delivery/`：implementer 可写范围仅限 `<T>-impl.md` 报告，未生成截图文件；留待用户验收/UAT 补拍。
  - 人工屏幕阅读器抽读（AC-020 可选）未执行（T-006 §7.7 范围，已豁免）。
  - `pnpm test --project=mobile` 单独运行未重复执行（T-001 已记录 R-008 可用写法；本次用文件过滤 `pnpm test tests/e2e/<file>` 与全量 `pnpm test` 验证）。

## 与设计/计划的偏差

1. **SVG 属性**：按 architecture §5.1 追加 `focusable="false"`（原型 L688–689 字符串中无此属性）；几何路径/圆/射线数据与原型逐字一致（脚本比对通过）。
2. **BaseLayout catch 额外设置 `style.colorScheme`**：原 catch 未设置 colorScheme；为满足 §4.5 不变式（三属性一致）并在存储不可用时首帧即正确原生配色，catch 内补设 `style.colorScheme = fallback`。属 catch 分支内部加固，正常路径零改动。
3. **T-18 测试细节**：测试内注入 `transition: none !important` 关闭按钮过渡以取得终态计算值；并把 api-contract §2.2 的「按钮 34×28px、图标 15×15px」尺寸断言并入 T-18（原测试要点未列尺寸，但与 AC-021/设计 §5.2 一致，增强保护）。
4. **T-01 断言范围**：T-01 同时断言桌面组与移动组的「2 按钮 + 1 SVG + 无文字节点 + SVG 属性」结构（两 project 均执行）；T-06 另验证移动面板展开后的可见与交互，不冲突。
5. **harness.spec.ts**：「3 文字按钮」基线用例按 T-002 任务卡改写为非主题类 header 结构断言（原用例失效，已在文件内注释原因）。
6. **R-008 命令写法**：沿用 T-001 结论——经 `cmd /c` 执行 `pnpm test <file>`（未使用 `pnpm test -- --project=...` 写法）。
7. 无其它设计/计划偏离；未修改任何需求/设计/计划文档。

## 已知限制、风险与后续建议

- **闪变断言近似**：T-20/T-N2 的 `MutationObserver` 序列与 `waitUntil:'commit'` 采样只能证明首帧脚本先于内容生效，不能逐像素证明无闪变；最终以 §7.3 人工限速观察为准（已并入 T-006 豁免，留待用户验收）。
- **移动组隐藏时不可点**：desktop project 下移动面板不可展开，移动组按钮只做 DOM 属性断言；点击行为由 T-06（mobile）覆盖。跨页（/products、/blog 等）的同构与偏好保留由 T-005（测试 T-16）覆盖。
- **extra.css 行号位移**：本任务在主题区新增 6 行（`svg` 规则）与 2 行（`width`/`display`/`placeholder` 净增），后续 T-004 清理死规则须按选择器定位而非按原行号盲删（tasks.md 已注明）。
- **`@fontsource` / 既有 hints**：`pnpm typecheck` 仍报 5 条既有 hints（`site.js` 的 `execCommand`/`searchInput`、`products/[slug].astro` 的 `item` 等），非本任务引入，未处理（不顺手重构）。
- **未跑 `pnpm dev` 目视**：若用户/verifier 需要 dev 环境目视，可在 `pnpm dev` 后于 1440 与 390 宽度检查图标形态与选中反色（本次已由构建产物环境自动化覆盖同等断言）。
- 后续建议：T-004 落地 `source-contract.spec.ts` 时保留 `.theme-switch`/`.mobile-theme-switch`/`.mobile-theme-label` 保留断言；T-005 扩展 `cross-page.spec.ts` 时复用 T-06 的面板打开/关闭模式验证 /products、/blog 的移动面板同构（T-16）。

## 待确认问题

- 无阻塞问题。供主代理/verifier 知悉：
  1. T-20 两用例实现前即绿（既有正常路径），已在 TDD 证据中如实标注；如需更强「首帧」自动化可后续在 T-006/人工 §7.3 补充观察。
  2. T-18 测试内禁用 transition 属测试稳定性处理，未改产品样式；如 verifier 更希望用 `expect.poll` 等待动画结束可调整（不影响产品代码）。
  3. `04-plan/tasks.md` 状态列与 `STATUS.md` 由 delivery-lead 维护，本任务未改。

## DoD 自查

- [x] 测试 T-01~T-07、T-17、T-18、T-20、T-N1~N4 已编写；除 T-20（既有正常路径，已如实说明）外均先红后绿；T-06 先红后绿。
- [x] `pnpm test` 全量绿（`57 passed, 1 skipped`：skipped 为 T-06 desktop 按视口设计跳过）；`pnpm typecheck`、`pnpm build` 退出码 0。
- [x] 仅改任务范围内文件（SiteHeader / site.js / BaseLayout / style-07b-extra 主题区 / tests）；`SiteFooter.astro`、`style-07b.css`、`index.astro`（就 T-002 而言）零 diff；SVG 与原型逐字一致。
- [x] 已写 `05-delivery/T-002-impl.md`（含 grep 复核记录、T-14a 基线 SHA `999d23d7e9e6b488c3920639a0a7b397186b9808`）。
- [ ] `pnpm dev`（localhost:4321）人工目视抽查——未执行（T-006 人工项已豁免，留待用户验收目视；见「已知限制」）。
- [ ] verifier 统一验证通过（本任务随 T-002~T-005 合并实现后一次性验证，待 `verifier` 执行）。
