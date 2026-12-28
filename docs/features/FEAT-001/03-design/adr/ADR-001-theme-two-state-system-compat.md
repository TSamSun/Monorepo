# ADR-001 — 主题两态 UI + 内部保留 system 默认态 + 存量值零迁移

- 日期：2026-12-28
- 状态：**Proposed（待 G3 用户确认）**
- 决策者：architect（阶段 3）；确认人：用户（G3）
- 关联：`../architecture.md` §4（收口设计）、`../api-contract.md` §3/§5、`../data-model.md` §2–§4、`../test-strategy.md` T-04/07/20、T-N1~N3；需求 Q-001（G1 已批准口径）、RK-2

## 1. 背景

- 需求（G1/G2 已批准）：主题切换 UI 去除「系统」档，仅太阳/月亮两枚图标按钮；**无偏好或存量 `system` 值的用户首访仍按系统偏好解析初始主题，且解析结果对应图标呈选中；显式点选后固定，不再随系统变化**（Q-001 / AC-007）。
- 现状引擎（源码证据，2026-12-28 只读复核）：
  - `apps/web/public/assets/site.js` L375–443：`STORAGE_KEY='aicoglab-theme'`；`getMode()` 接受 light/dark/system，缺省回退 system；`resolveTheme()` system 按 `matchMedia('(prefers-color-scheme: dark)')` 解析；`applyTheme()` 按 **mode** 同步 `[data-theme-set]` 按钮的 aria-pressed/is-active；mql change 仅在 mode==='system' 时重应用。
  - `apps/web/src/layouts/BaseLayout.astro` L39–55：head 内联防闪变脚本，渲染前读存储并解析 data-theme/data-theme-mode/color-scheme；catch 回退 `light`+`system`。
  - `apps/web/src/components/SiteHeader.astro` L44–48/L78–85：桌面/移动各 3 枚文字按钮，含 `data-theme-set="system"`。
- 冲突点（RK-2）：删除 system 按钮后，`applyTheme` 仍按 mode 同步选中态 → 内部 system 模式下**两枚图标均不选中**，违背 AC-007①；且 head 脚本 catch 回退 light 与 site.js 回退 system→mql 解析在「存储不可用 + 系统深色」时不一致，存在首帧跳变隐患。存量用户 localStorage 中的 `system` 值必须有确定行为（AC-007）。

## 2. 备选方案

| 方案 | 描述 | 评估 |
|---|---|---|
| **A（选定）** | 保留引擎内部三模式；`system` 语义收口为「未显式选择」默认态；`applyTheme` 选中态改按 **resolved** 同步；`setMode` 白名单收窄 light/dark；head 脚本正常路径不动、仅加固 catch 分支；存量值零迁移 | 改动 ≈2 行逻辑 + catch 分支；getMode/resolveTheme/mql 门槛/初始化全部复用现状（它们已天然实现 Q-001 行为）；首帧一致性由既有 head 脚本继续保证；回滚安全 |
| B | 纯两态引擎 + 加载时把存量 `system` **归一化写回**为解析出的 light/dark | 否决：未经用户显式点选即写入偏好，破坏「未显式选择前继续跟随系统」语义（原型 after 版 L775 明确该行为）；加载即写存储属副作用，隐私模式/多标签页下行为复杂化；改动面更大 |
| B' | 纯两态引擎 + 不持久化默认态（无存储=跟随系统；存量 `system` 视同缺失，可选删键） | 否决：需重写 head 脚本、getMode 回退链与 mql 监听门槛（改判「存储是否存在」），三处联动改动大；data-theme-mode 语义/取值域被迫变化；功能收益为零（行为与 A 完全相同） |
| C | 保留 system UI 档 | 不可行：直接违反已批准需求（AC-005，用户原话「系统项直接去除」） |

## 3. 决定

采用 **方案 A**，具体收口点（实现不得偏离，详见 architecture §4.3/§4.4）：

1. `site.js applyTheme()`：按钮选中判定由 `data-theme-set === mode` 改为 `data-theme-set === resolved`（解析结果）。显式模式下 resolved===mode，行为不变；内部 system 模式下选中「解析结果对应图标」，满足 AC-007①。
2. `site.js setMode()`：白名单收窄为 `light`/`dark`（防御性；UI 已无 system 入口）。写入域收窄见 data-model §2。
3. `site.js getMode()/resolveTheme()/mql 监听门槛/初始化`：**零改动**。存量 `system` 值继续被接受并按系统解析、继续跟随，直到显式点选覆盖（AC-007①②、零迁移）。
4. `BaseLayout.astro` head 内联脚本：正常路径**零改动**；catch 分支加固为「尝试 mql 解析，mql 不可用才回退 light」，与 site.js 存储不可用回退路径解析一致，消除首帧跳变（architecture §4.4/§4.5 不变式）。
5. `SiteHeader.astro`：两枚图标按钮初始 `aria-pressed="false"`，由 site.js 初始化同步（首帧**颜色**由 head 脚本保证；AC-023 只约束颜色）。
6. 存储键名 `aicoglab-theme`、`data-theme-mode` 取值集合 {light,dark,system} 不变；`system` 的对外语义文档化为「未显式选择」（api-contract §3）。

## 4. 后果

- **正面**：最小 diff（主题引擎仅 2 行逻辑 + catch 分支）；存量用户无感升级、无迁移脚本、无数据清洗；回滚 = revert，新写入值 {light,dark} 是旧值域子集，旧代码完全兼容（data-model §4）；首帧防闪变机制原样保留；行为与 G2 批准原型 after 版引擎语义一致（原型 L739–775：未显式选择按系统解析且跟随、显式后固定）。
- **负面/代价**：代码与存储中继续存在 `system` 字面量——语义已文档化为内部默认态，AC-005 断言作用域限定 UI 控件（api-contract §2.1，G2 design-notes §7 口径），不构成违规；`data-theme-mode` 未显式选择时取值 `system` 与原型表述 `default` 存在纯标签差异（OI-3，行为一致，G3 确认口径）；未来若真要彻底移除内部 system，需另立变更（本期不做）。
- **可测试性**：全部行为可用 Playwright `colorScheme`/`emulateMedia` + `addInitScript` 存储种子黑盒验证（T-04/07/20、T-N1~N3）；emulation 能力来源：https://playwright.dev/docs/emulation 、https://playwright.dev/docs/api/class-page （访问日期 2026-12-28）。
- **风险残留**：选中态同步时机依赖 defer 脚本（首帧颜色正确、选中态在 DOMContentLoaded 前同步），与现状模式一致，AC 无更严约束。

## 5. 状态与后续

- Proposed → G3 用户确认后 Accepted；实现按 architecture §4.3 表逐点落地，verifier 按 T-04/07/20、T-N1~N3 验证。
- 若 G3 否决本方案（如要求彻底两态化），回退到备选 B' 重设计，需同步改写 data-model/api-contract 相应章节并重估改动面——不影响已批准 AC 文本。

## 6. 来源

- 仓库源码（主证据，2026-12-28 只读复核）：`apps/web/public/assets/site.js` L375–443；`apps/web/src/layouts/BaseLayout.astro` L39–55；`apps/web/src/components/SiteHeader.astro` L44–48、L78–85。
- 已批准上游：`01-requirements/open-questions.md` Q-001、`acceptance-criteria.md` AC-005/007/023；`prototypes/FEAT-001/index.html` L739–775（after 版主题引擎语义）、`02-prototype/design-notes.md` §2。
- 外部（测试能力核实）：https://playwright.dev/docs/emulation 、https://playwright.dev/docs/api/class-page （访问日期 2026-12-28）。matchMedia/localStorage 行为均沿用仓库既有代码路径，未引入新的外部 API 断言。
