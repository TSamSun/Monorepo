# 技术方案 / 架构 — FEAT-001 首页元素标注改动与主题切换图标化

- 版本：v1.0（2026-12-28）
- 状态：待 G3 确认
- 作者：architect（阶段 3）
- 输入：`../00-brief.md`、`../00-annotations.md`、`../01-requirements/*`（G1 approved）、`../02-prototype/*` 与 `prototypes/FEAT-001/index.html`（G2 approved）、现状源码（只读核对）
- 配套：`api-contract.md`、`data-model.md`、`test-strategy.md`、`adr/ADR-001-theme-two-state-system-compat.md`、`adr/ADR-002-playwright-e2e-test-framework.md`、`open-issues.md`

## 1. 目标与约束

### 1.1 目标（对应 PRD G-1~G-3）

1. 全站 header（桌面 + 移动面板）主题切换改为**太阳/月亮两态图标按钮**：无按钮文字、无「系统」UI 入口；切换、持久化、防闪变行为不回退（AC-001~007、AC-016、AC-020~023）。
2. 首页移除 6 处元素：`.hero-topline` 整体（含边框/留白）、`#products .section-head > p`、`.about-by`、`dl.about-facts`、`div.newsletter-meta`（AC-008~013）。
3. 纯减法 + 形态改版：`SiteFooter.astro` 零改动（AC-014）；其它页面内容与共享样式不回归（AC-015）；构建回归通过（AC-024）；不新增第三方请求（AC-025）。

### 1.2 已确认口径（G1/G2 批准，本方案不改动）

| 编号 | 口径 |
|---|---|
| Q-001 | 无偏好/存量 `system` 值 → 初始主题按系统偏好解析，且**解析结果对应的图标呈选中**；显式点选后固定，不再随系统变化（AC-007） |
| Q-002 | header 改动在全站 7 个使用页一致生效（AC-016） |
| Q-003 | 移动面板 `.mobile-theme-label`「主题」行标签保留（AC-006） |
| Q-004 | 图标方案按原型：线性 SVG、`currentColor`、选中反色、`aria-label`/`title`「亮色主题」「暗色主题」、按钮 34×28px（design-notes §2） |
| Q-005 | 删除后间距自然塌缩，不做补偿性间距设计（AC-009/012/013 只约束「无异常」） |
| Q-006 | 仅删除**只服务被删元素**的死 CSS 规则；共享规则（`.section-head > p`、`.theme-switch` 等）必须保留；清单见本文 §6 |
| A-09 | `SiteFooter.astro`（含 footer-note）零改动（AC-014） |

### 1.3 硬约束

- 技术栈不变：pnpm 10.12.4 workspace、Node 22.23.4、Astro 7.5.2（`output: 'static'` + `@astrojs/node` standalone，首页/博客 SSR `prerender=false`，产品详情 SSG）、原生 CSS（`style-07b.css` / `style-07b-extra.css`）、`public/assets/site.js` 原生 JS（无框架运行时）。
- 不引入任何新的**生产**依赖、外部 CDN、图标库或字体（AC-025）；图标为内联 SVG。
- 测试框架为仓库首次搭建（现状无 `pnpm test`），选型与搭建见 `test-strategy.md` 与 ADR-002；测试文件全部放仓库根 `tests/`。
- 最小改动：不重构主题引擎为模块化/框架代码，不重设计未标注版块（NG-2/NG-5）。

## 2. 现状架构与改动定位

```mermaid
graph TD
  subgraph 共享层[全站共享（7 页）]
    BL[BaseLayout.astro<br/>head 内联防闪变脚本 L39–55]
    SH[SiteHeader.astro<br/>桌面主题组 L44–48 / 移动面板 L78–85]
    SF[SiteFooter.astro<br/>零改动 · AC-014]
    JS[public/assets/site.js<br/>主题 IIFE L375–443 + 导航/灯箱等其它 IIFE]
    CSS[style-07b.css / style-07b-extra.css]
  end
  subgraph 首页专有
    IX[index.astro<br/>hero-topline L67–71 / section-head>p L216<br/>about-by L303 / about-facts L313–318 / newsletter-meta L325]
  end
  BL -->|首帧 data-theme| HTML[(html data-theme / data-theme-mode)]
  JS -->|defer 初始化 + 点击 + mql 监听| HTML
  SH -->|data-theme-set 按钮| JS
  CSS -->|变量随 data-theme 切换| HTML
  IX --> SH
  IX --> SF
```

现状主题机制（证据：research-notes R-003/R-004，本次已逐行复核）：

- 存储键 `aicoglab-theme`，合法值 `light`/`dark`/`system`，缺省回退 `system`。
- `BaseLayout.astro` head 内联脚本：渲染前读存储 → 解析 `data-theme`（解析结果）/`data-theme-mode`（模式）/`color-scheme`；异常回退 `light`+`system`。
- `site.js` 主题 IIFE：`getMode()` 读存储（回退 dataset）；`resolveTheme()` 在 `system` 时按 `matchMedia('(prefers-color-scheme: dark)')` 解析；`applyTheme()` 写 dataset/color-scheme/theme-color meta，并按 **mode** 同步所有 `[data-theme-set]` 的 `aria-pressed`/`is-active`；`setMode()` 写存储；mql change 监听仅在 mode==='system' 时重应用。
- 选中态视觉：`[aria-pressed="true"]` → 底色 `var(--ink)`、字色 `var(--bg)`（extra L2120–2123）；暗色无 `.theme-switch` 专属覆写，颜色全走 CSS 变量（R-005）。

**改动定位**：本期只动 5 个文件（`SiteHeader.astro`、`index.astro`、`site.js`、`style-07b.css`、`style-07b-extra.css`）+ 按需微调 `BaseLayout.astro` 内联脚本错误分支（§4.4，RK-2 收口的一部分）。`SiteFooter.astro`、其它页面、CMS、部署配置零改动。

## 3. 改动清单（文件级）

| # | 文件 | 改动 | 对应 AC |
|---|---|---|---|
| C-1 | `apps/web/src/components/SiteHeader.astro` | 桌面组（L44–48）与移动组（L80–84）各改为 2 枚内联 SVG 图标按钮；删除 `data-theme-set="system"` 按钮；移动按钮补齐 `aria-label`/`title`；容器 `role="group" aria-label="主题切换"` 与 `.mobile-theme-label`「主题」保留 | AC-001/005/006/016/020 |
| C-2 | `apps/web/src/pages/index.astro` | 删除 L67–71 `.hero-topline` 整个容器（含 3 span 与装饰 `<i>`）；删除 L216 `#products .section-head > p`；删除 L303 `p.about-by`；删除 L313–318 `dl.about-facts`；删除 L325 `div.newsletter-meta`。**只删这 5 处标记，其余一律不动** | AC-008~013 |
| C-3 | `apps/web/public/assets/site.js` | 主题 IIFE（L375–443）收口：按钮选中态按**解析结果**同步；`setMode` 白名单收窄为 `light`/`dark`；保留内部 `system` 模式语义与 mql 监听门槛；更新注释。其它 IIFE 不动（§4） | AC-002~005/007/023 |
| C-4 | `apps/web/src/layouts/BaseLayout.astro` | 内联防闪变脚本**正常路径零改动**（现状已满足 Q-001 首帧行为）；仅加固 catch 分支：存储不可用时也按 mql 解析首帧主题，与 site.js 回退路径一致（§4.4） | AC-007/023 |
| C-5 | `apps/web/src/styles/style-07b-extra.css` | `.theme-switch button` 及移动覆写适配图标形态（§5.2）；删除死规则/死选择器（§6） | AC-001/006/021 |
| C-6 | `apps/web/src/styles/style-07b.css` | 删除死规则（§6）；不改任何共享规则 | AC-008~013/015 |
| C-7 | 仓库根 `package.json`、`tests/**`、CI | 测试框架首次搭建（见 `test-strategy.md`；属阶段 5 任务，CI 文件权限问题见 `open-issues.md` OI-1） | AC-024 及全部自动化验证 |

**明确不改**：`SiteFooter.astro`（AC-014，git diff 必须为空）；`products/index.astro`、`products/[slug].astro`、`blog/index.astro`、`blog/[slug].astro`、`blog/preview/[slug].astro`、`404.astro` 的内容；`apps/cms`、`packages/shared`、`deploy/`、`scripts/`；主题存储键名与取值语义（`data-model.md`）。

## 4. 主题收口设计（RK-2 核心）

### 4.1 决策摘要（ADR-001）

**保留引擎内部三模式（`light`/`dark`/`system`），仅移除 UI 上的 system 档**。内部 `system` 语义收口为「用户尚未显式选择」的默认态：按系统偏好解析并**继续跟随**系统变化，直到用户点选亮/暗写入存储后固定。不做存储迁移、不改键名、不重写引擎结构。

理由：现状 `getMode()`/`resolveTheme()`/mql 门槛逻辑已天然实现 Q-001 的全部行为（含存量 `system` 值兼容）；唯一与目标不符的是「按钮选中态按 mode 同步」——system 模式下没有任何按钮匹配 `data-theme-set="system"`（该按钮已删），会导致两枚图标均不选中。改为按解析结果同步即可，改动面最小、首帧一致性由既有 head 内联脚本继续保证。备选方案（两态引擎 + 存量值归一化迁移）见 ADR-001，被否。

### 4.2 目标状态机

```mermaid
stateDiagram-v2
  [*] --> 未显式选择: 无存储值 / 存量 system / 非法值
  未显式选择 --> 未显式选择: mql change → 按系统重解析<br/>data-theme=解析结果, 对应图标选中
  未显式选择 --> 已显式选择: 点击太阳/月亮<br/>存储写入 light/dark
  已显式选择 --> 已显式选择: mql change → 忽略（固定）
  已显式选择 --> 已显式选择: 点击另一图标 → 更新存储
```

- `data-theme`（解析结果）：`light`|`dark`，驱动全部配色（CSS 变量块）。
- `data-theme-mode`（内部模式）：`light`|`dark`|`system`。**语义约定**：`system` = 未显式选择（含存量值），非 UI 档位。与原型 `data-theme-mode='default'` 标签差异为纯表述差异，行为完全一致（见 `open-issues.md` OI-3，非阻塞）。
- `aria-pressed`/`is-active`：按 `data-theme-set === 解析结果` 同步（桌面 + 移动共 4 枚按钮一起同步，现状 `querySelectorAll('[data-theme-set]']` 机制不变）。

### 4.3 三处代码的行为收口点

| 位置 | 现状 | 目标 | 改动量 |
|---|---|---|---|
| `BaseLayout.astro` 内联脚本（L39–55） | 读存储→校验→system 按 mql 解析→写 dataset/color-scheme | **正常路径不变**（已满足首帧按偏好/系统着色，含存量 `system`）；catch 分支加固见 §4.4 | 仅 catch 分支 |
| `site.js applyTheme()`（L400–413） | `active = data-theme-set === mode` | `active = data-theme-set === resolved`（解析结果） | 1 行比较对象 |
| `site.js setMode()`（L415–423） | 白名单 `light/dark/system` | 白名单收窄 `light/dark`（防御性；UI 已无 system 按钮） | 1 行条件 |
| `site.js getMode()`（L383–393） | 接受存储 `light/dark/system`，回退 dataset，再回退 `system` | **不变**：继续接受存量 `system`（AC-007 兼容路径），非法值回退 `system` | 0 |
| `site.js resolveTheme()`（L395–398） | system → mql 解析 | **不变** | 0 |
| `site.js mql change 监听`（L431–440） | 仅 mode==='system' 时重应用 | **不变**：显式选择后 mode 为 light/dark，监听天然失效（AC-007②）；未显式选择时继续跟随（与原型 after 版 L775 行为一致） | 0 |
| `site.js` 初始化（L442） | `applyTheme(getMode())` | **不变**：defer 执行，与 head 脚本解析结果一致 → 无闪变、选中态恢复 | 0 |
| `SiteHeader.astro` 按钮初始 `aria-pressed` | system 按钮初始 `true` | 两枚图标按钮初始均 `false`，由 site.js 初始化同步（与现状「标记初值≠保存偏好、脚本纠正」的模式一致；首帧**颜色**由 head 脚本保证，AC-023 只约束颜色） | 标记属性 |

### 4.4 错误/降级路径（首帧与选中态一致性）

| 场景 | 行为 |
|---|---|
| localStorage 不可用（隐私模式等） | head 脚本 catch：**加固为**在 catch 内尝试 mql 解析（mql 也不可用则 `light`），`data-theme-mode='system'`；site.js `getMode()` 存储读取失败 → dataset 回退 → `system` → 同样按 mql 解析。两处解析结果一致，消除现状「head 回退 light、site.js 解析 dark」的潜在首帧跳变。无存储写入，会话内点选仍即时生效（现状 try/catch 吞错机制保留） |
| 存储值为非法字符串 | head 与 getMode 均回退 `system` → 按系统解析（负面用例，见 test-strategy T-12） |
| JS 被禁用 | head 内联脚本亦不执行：页面按 CSS 默认（亮色）渲染，静态 DOM 完整可读（现状行为，不回退） |
| mql 不可用（极旧浏览器） | `resolveTheme` 回退 `light`（现状 `mql && mql.matches` 短路保留） |

### 4.5 首帧渲染时序（AC-023 保证链）

```
HTML 流式到达 → <head> 内联脚本同步执行（读存储/mql → data-theme/color-scheme）
→ CSS 按 data-theme 变量着色（首帧即正确主题）
→ body/header 解析（按钮初始 aria-pressed=false）
→ site.js（defer）解析完成后执行 applyTheme(getMode())：dataset 不变（无闪变）、同步 4 枚按钮选中态、绑定点击与 mql 监听
```

关键不变式：**head 脚本与 site.js 对同一存储状态必须解析出同一主题**。§4.3/§4.4 的收口保证正常路径与全部降级路径下该不变式成立。

## 5. 图标按钮实现（Q-004 按 G2 原型落地）

### 5.1 标记契约（桌面与移动同构）

- 容器不变：`<div class="theme-switch" role="group" aria-label="主题切换">`（桌面位于 `.header-actions`；移动位于 `.mobile-theme-switch` 内，左侧保留 `<span class="mobile-theme-label">主题</span>`）。
- 每容器恰好 2 枚按钮：`type="button"`、`data-theme-set="light"|"dark"`、`aria-label`/`title` = 「亮色主题」/「暗色主题」、初始 `aria-pressed="false"`。**移动按钮补齐 aria-label/title**（现状缺失，R-002；原型已确认此基线改进）。
- 按钮内仅一个内联 SVG，**无任何文字节点**（AC-001 断言 `textContent.trim() === ''`）。SVG 属性：`viewBox="0 0 24 24"`、`fill="none"`、`stroke="currentColor"`、`stroke-width="1.7"`、`stroke-linecap="round"`、`aria-hidden="true"`、`focusable="false"`（防旧 IE/Edge 焦点陷阱，无害）。
- SVG 几何**逐字取自 G2 批准原型**（`prototypes/FEAT-001/index.html` L688–689），实现时不得自行改绘：
  - 太阳：`<circle cx="12" cy="12" r="3.9"/>` + 8 条光芒 `<path d="M12 3.1v2.3M12 18.6v2.3M3.1 12h2.3M18.6 12h2.3M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>`
  - 月亮：`<path d="M20.6 13.3A8.7 8.7 0 1 1 10.7 3.4a6.8 6.8 0 0 0 9.9 9.9Z"/>`（另加 `stroke-linejoin="round"`）
- 不引入 `theme-icon-btn` 新类名（原型专用）：生产端直接以 `.theme-switch button` 选择器承载图标形态，选择器面不变、diff 最小。

### 5.2 样式契约（extra L2095–2147 区域）

| 规则 | 处理 |
|---|---|
| `.theme-switch`（容器，L2095–2103） | **保留原样**（边框/底/圆角/内边距不变） |
| `.theme-switch button`（L2104–2116） | 保留 height 28px、border 0、radius 3px、透明底、`color: var(--muted)`、cursor、transition；**新增/改为** `width: 34px; padding: 0; display: inline-grid; place-items: center;`；文字类声明（font-family/font-size/letter-spacing）可保留（无文字节点后无效果）或删除，实现取最小 diff |
| `.theme-switch button svg`（新增） | `width: 15px; height: 15px; display: block; pointer-events: none;`（点击事件落在 button，等价原型） |
| `.theme-switch button:hover`（L2117–2119） | **保留**：未选中悬停 `color: var(--ink)`，图标随 currentColor 变色 |
| `.theme-switch button[aria-pressed="true"]`（L2120–2123） | **保留**：底色 `var(--ink)` + `color: var(--bg)` → 选中反色块，亮/暗主题自动随变量切换，无需暗色专属覆写（R-005 机制迁移） |
| `.mobile-theme-switch` / `.mobile-theme-label` / `.mobile-theme-switch .theme-switch`（L2124–2142） | **保留原样**（Q-003 行标签、上下边框） |
| `.mobile-theme-switch .theme-switch button`（L2143–2147） | padding 改 `0`（宽度继承 34px）；font-family/font-size 声明同上可保留或删除；不得再出现 `padding: 0 10px` 使移动按钮宽于桌面 |
| 聚焦态 | 沿用全局 `:focus-visible` 绿色 2px 描边（暗色 `--green-bright`），不新增规则 |

触控目标 34×28px 为 G2 批准口径（design-notes §6：≥40px 属后续微调，本期不做）。

## 6. 死样式清理清单（Q-006 边界）

判定规则：删除前必须复核选择器在 `apps/web/src`（pages/components/layouts）与 `apps/cms` 中**除被删元素外无任何使用**；分组选择器只摘除死选择器行，保留其余。以下为本次只读检索（grep 全仓）得出的完整清单。

### 6.1 删除（仅服务被删元素）

| 文件 | 位置（现行行号） | 规则 | 服务的被删元素 |
|---|---|---|---|
| style-07b.css | L150 | `.hero-topline { … }` | A-02~04 容器 |
| style-07b.css | L151 | `.hero-topline-mid { … }` | 中 span |
| style-07b.css | L152 | `.hero-topline-right { … }` | 右 span |
| style-07b.css | L153 | `.hero-topline-right i { … }` | 装饰圆点 |
| style-07b.css | L613–614（≤760 媒体块内） | `.hero-topline { … }`、`.hero-topline-mid { display:none; }` 两行 | 同上（响应式） |
| style-07b.css | L247 | `.about-by { … }` | A-06 |
| style-07b.css | L250–253 | `.about-facts` / `.about-facts div` / `.about-facts dt` / `.about-facts dd` | A-07 |
| style-07b.css | L646（≤760 媒体块内） | `.about-facts { grid-template-columns: 1fr; }` | A-07（响应式） |
| style-07b.css | L265 | `.newsletter-meta { … }` | A-08 |
| style-07b-extra.css | L161–166 | `.home-newsletter { … }` | 历史遗留：类名全仓无标记使用（R-009，本次 grep 复核仅命中 CSS），随下一行同块清除 |
| style-07b-extra.css | L167–169 | `.home-newsletter .newsletter-meta { … }` | A-08（死分支） |
| style-07b-extra.css | L2286–2288 | `html[data-theme="dark"] .about-facts div { … }` 整条 | A-07（暗色覆写） |
| style-07b-extra.css | L2521 | 分组规则 L2515–2526 中的 `html[data-theme="dark"] .about-facts,` **一行** | A-07（暗色覆写）；**该分组其余选择器（含 `.section-head`）与声明块必须保留** |

### 6.2 保留（共享或仍被使用，禁止顺手删除）

| 规则 | 保留理由 |
|---|---|
| `.section-head` / `.section-head h2` / `.section-head h2 em` / `.section-head > p`（07b L190–193）及 ≤760 覆写（L627–629）、extra 字体分组（L637、L1622、L1652）、暗色分组中的 `.section-head`（L2516） | 产品详情页 `products/[slug].astro` L181–187、L215–221 仍使用 `.section-head > p`（R-007，AC-010/015） |
| `.theme-switch*`、`.mobile-theme-switch`、`.mobile-theme-label`（extra L2095–2147） | 桌面/移动共用，按 §5.2 适配而非删除 |
| `.hero-grid` / `.hero-inner` / `.hero-readout*` / `.ticker*` 等 hero 其余规则 | 未标注内容（NG-2）；hero-topline 与 hero-grid 无耦合（R-006），删除后顶部间距= hero-grid 自身 padding（Q-005） |
| `.about-statement` / `.about-copy > p` / `.about-newsletter` 等关于区其余规则 | 保留内容仍使用；间距自然塌缩（Q-005） |
| CSS 变量 `--hero-line`/`--hero-dim`/`--hero-faint` 等定义（07b :root、extra 暗色块） | `--hero-line`/`--hero-dim` 仍被 hero-readout、ticker-source、article-kicker、page-topline 使用（本次 grep 证实）；`--hero-faint` 删除后暂无消费方，但属共享主题 token 层，**保留定义**（清理变量超出 Q-006 授权，零收益有风险） |
| `.newsletter-form*` / `.form-note*`（07b L257–264） | 非被删元素专属（历史订阅表单样式），不在本期清理授权内，保留 |
| `.page-topline`（07b L757） | 与 `.hero-topline` 不同类名，产品索引页使用（原型 V-02 特意对照），保留 |

## 7. 关键数据流 / 请求流

- **首访/重访渲染流**：浏览器请求页面 → Astro（SSR 首页/博客）或静态产物（产品页/404）输出 HTML → head 内联脚本按 `aicoglab-theme` + mql 首帧着色 → site.js 同步选中态并接管交互。本期不新增任何请求（AC-025）。
- **主题点击流**：click（button[data-theme-set]）→ `setMode('light'|'dark')` → localStorage 写入（try/catch）→ `applyTheme` → dataset/color-scheme/theme-color meta 更新 → CSS 变量换色 → 4 枚按钮 aria-pressed/is-active 同步。桌面/移动按钮共享同一引擎，天然全站一致（Q-002）。
- **系统偏好变化流**：mql change → `getMode()==='system'`（未显式选择）才重应用；已显式选择 → 忽略（AC-007②）。
- 首页 CMS 数据流（`lib/cms.ts` fetch + 快照/空态回退）**不变**；被删元素均为静态标记，与数据有值/空态分支无关（两种分支下删除均生效）。

## 8. 依赖与选型

- **生产依赖：零新增**。图标为内联 SVG（原型已验证离线自包含）；不引入图标库/字体/CDN（AC-025）。
- **测试依赖（devDependencies，仓库根）**：`@playwright/test`（唯一新增包）。选型理由、备选（Vitest+jsdom、纯 Node DOM 断言）与代价见 ADR-002；安装/脚本/CI 变更见 `test-strategy.md`。
- 不引入状态管理、构建插件或 CSS 工具；沿用原生 CSS 与原生 JS。

## 9. 非功能设计

| 维度 | 设计与验证 |
|---|---|
| 可访问性 | 图标按钮可访问名称「亮色主题」「暗色主题」（aria-label+title）；SVG `aria-hidden="true"`；选中态 `aria-pressed`；原生 button → Tab/Enter/Space 天然可用；容器 role=group 语义保留；移动按钮补齐名称（基线改进）。验证：AC-020 自动化 + 辅助技术树抽查；AC-021 对比度（选中反色块 `--ink`/`--bg` 与未选中 `--muted`/`--surface` 在亮暗两主题下 ≥3:1，自动化取色计算 + 人工复核） |
| 性能 | 删除 5 处 DOM 与 ~15 条死规则为纯减法；内联 SVG 增量 <1KB；head 脚本逻辑量不变；无新增请求。首帧防闪变链保持（AC-023） |
| 隐私 | 不新增采集/第三方请求；localStorage 仅既有主题键（`data-model.md`）；AC-025 请求清单比对 |
| 兼容性 | 目标浏览器：最新 Chrome/Edge（1440）+ Android Chrome/iOS Safari（390）（AC-022 人工矩阵）；mql 旧 API 回退（addListener）保留；SVG/currentColor/inline-grid 均为基线能力 |
| 可靠性 | 存储不可用/非法值/mql 缺失降级路径见 §4.4；JS 禁用时静态可读 |
| 可观测性 | 站点为静态优先个人站，无服务端日志/监控需求；本期不新增（N/A）。构建回归由既有 CI typecheck/build 承担（AC-024） |
| 国际化 | 站点单语（zh-CN），文案沿用现状中文标签，无 i18n 需求（N/A） |

## 10. 部署 / 运行方式

- 部署形态**零变更**：Nginx + Docker Compose（`deploy/`），web 容器 `node dist/server/entry.mjs`（HOST/PORT 环境变量，deploy/docker-compose.yml L70–71）。本期改动随既有 `pnpm build` 产物自然生效。
- 本地验证：`pnpm dev`（scripts/dev.mjs，嵌入式 PostgreSQL + CMS + web，http://localhost:4321）用于人工走查；自动化测试使用独立的「stub CMS + web 构建产物」环境（端口 4399/3199，不与 dev 冲突），见 `test-strategy.md` §3。
- 无数据迁移、无配置变更、无回滚脚本需求；回滚 = revert 对应提交（纯前端减法，见 `data-model.md` §4）。

## 11. AC → 设计落点 → 测试/验证方式 对照表

优先级以 `01-requirements/acceptance-criteria.md` 为准（P0：AC-001~006、008~016、020、024；P1：AC-007、021、022、023；P2：AC-025）。测试编号 T-xx 对应 `test-strategy.md` §5。

| AC | 优先级 | 设计落点（文件/模块/契约） | 验证方式 |
|---|---|---|---|
| AC-001 | P0 | C-1 SiteHeader 桌面组；§5.1 标记契约（2 按钮、SVG、无文字节点） | 自动 T-01（DOM/文本断言，1440） |
| AC-002 | P0 | C-3 applyTheme 按 resolved 同步；§4.2 状态机；api-contract §2 | 自动 T-02（点击→data-theme=light+aria-pressed） |
| AC-003 | P0 | 同 AC-002（dark 分支） | 自动 T-03 |
| AC-004 | P0 | setMode 写存储（键值不变，data-model §2）；head 脚本首帧恢复 | 自动 T-04（reload/跨页重访） |
| AC-005 | P0 | C-1 删 system 按钮；C-3 setMode 白名单；api-contract §2 取值域 | 自动 T-05（主题控件范围断言，含移动面板） |
| AC-006 | P0 | C-1 移动组同构 + Q-003 行标签保留；§5.2 移动覆写 | 自动 T-06（390 开面板断言+点选） |
| AC-007 | P1 | ADR-001 内部 system 语义；getMode 存量兼容；mql 门槛（§4.3） | 自动 T-07（colorScheme 模拟+存量 system 种子）+ 人工 DevTools 复核 |
| AC-008 | P0 | C-2 删容器整体；C-6 删 L150–153/L613–614（边框/留白不残留） | 自动 T-08（DOM 计数 0 + 文本缺席）+ 目视截图 |
| AC-009 | P0 | Q-005 自然塌缩；hero-grid 自身 padding（R-006） | 自动 T-09a（无横向滚动、hero 元素可见）+ 人工双视口截图对比 T-09b |
| AC-010 | P0 | C-2 仅删首页 p 实例；§6.2 保留 `.section-head > p` 共享规则 | 自动 T-10（p 缺席、kicker/h2/底线保留） |
| AC-011 | P0 | C-2 删 about-by；C-6 删 L247 | 自动 T-11 |
| AC-012 | P0 | C-2 删 dl.about-facts；C-6 删 L250–253/L646 + extra 暗色覆写 | 自动 T-12 |
| AC-013 | P0 | C-2 删 newsletter-meta；C-6 删 L265 + extra L161–169 | 自动 T-13（含禁用按钮保留断言） |
| AC-014 | P0 | §3 明确不改 SiteFooter；C-6 不触碰 footer 规则 | 自动 T-14a（git diff --exit-code）+ T-14b（各页 footer-note 渲染）+ 人工抽查 |
| AC-015 | P0 | §6 清理边界（共享规则保留）；被删元素首页专有（R-010） | 自动 T-15（/products、/blog、/404、产品详情 200+内容断言，详情页 `.section-head > p` 保留）+ 人工截图对比 |
| AC-016 | P0 | C-1 单一共享组件（Q-002）；引擎全站同步 | 自动 T-16（跨页桌面/移动切换+偏好保留）+ 人工走查 |
| AC-020 | P0 | §5.1 aria-label/title/aria-hidden/aria-pressed；原生 button 键盘语义 | 自动 T-17（属性+Tab/Enter/Space）+ 人工辅助技术树抽查 |
| AC-021 | P1 | §5.2 选中反色/currentColor 机制（R-005） | 自动 T-18（computed style 取色+对比度计算 ≥3:1）+ 人工取色复核 |
| AC-022 | P1 | §9 兼容性（mql 回退、基线 CSS 能力） | 人工矩阵 T-19（Chrome/Edge 1440 + Android Chrome/iOS Safari 390，≥3 组通过）；Playwright chromium 双视口作自动化补充 |
| AC-023 | P1 | C-4 head 脚本正常路径不变 + catch 加固；§4.5 时序不变式 | 自动 T-20（commit 时机 earliest-evaluate + head 脚本位置静态断言）+ 人工限速刷新观察 |
| AC-024 | P0 | 改动仅限 Astro/TS/CSS/JS，无类型面变更 | 自动 T-21（`pnpm typecheck`、`pnpm build` 退出码 0，本地+CI） |
| AC-025 | P2 | §8 零新增生产依赖；内联 SVG | 自动 T-22（请求清单同源断言）+ 人工 Network 前后比对 |

**覆盖结论**：22/22 AC 全部有设计落点与验证方式；每条 P0 AC 至少一种自动化验证（AC-009/014/015 另附人工步骤）。无遗漏。

## 12. 风险与缓解

| 风险 | 等级 | 缓解 |
|---|---|---|
| RK-1 共享面误伤（`.section-head > p`、`.theme-switch`、SiteFooter） | 高 | §6 白名单/黑名单逐条列明；T-10/14/15 自动化回归；实现任务要求删除前 grep 复核；AC-014 git diff 硬门禁 |
| RK-2 首帧/选中态错位或闪变（3 处代码 + 存量值） | 高 | ADR-001 单点收口（仅 2 行逻辑改动 + catch 加固）；§4.5 不变式；T-04/07/20 覆盖正常/存量/降级路径 |
| RK-3 hero-topline 只删 span 留空壳 | 中 | C-2 明确删整个容器；T-08 断言容器计数 0（非隐藏） |
| RK-4 图标可辨性/可访问性下降 | 中 | G2 已批准造型与反色态；T-17/18 自动断言 + 人工对比度复核 |
| RK-5 测试环境依赖 CMS/DB 导致自动化不可落地 | 中 | stub CMS + 快照回退机制（lib/cms.ts 现状）使 web 可独立构建/运行；ADR-002 §3 环境设计；CI 无需 PostgreSQL |
| RK-6 CI/根配置修改权限受限（.github 对 implementer 受保护） | 中 | `open-issues.md` OI-1：G3 决策项，G4 排任务前明确执行人（用户手工或临时授权） |
| RK-7 Playwright 浏览器二进制下载（网络/体积） | 低 | 仅装 chromium（CI 可 --only-shell）；本地缓存于 %USERPROFILE%\AppData\Local\ms-playwright；失败时按 AC 允许的人工步骤兜底并如实记录 |
| RK-8 Windows 下测试服务进程残留 | 低 | serve 助手单进程承载 stub+web（test-strategy §3.4）；端口 4399/3199 避开 dev |

## 13. 明确不做的事（非目标）

- 不自建标注工具（NG-1）；不重设计未标注版块（NG-2）；不改 SiteFooter/footer-note（NG-3）；不新增「跟随系统」UI 或新主题档位（NG-4）；不做补偿性间距微调（NG-5/Q-005）。
- 不重构 site.js 为模块/TS、不引入框架运行时、不做存储键改名或值迁移、不清理共享 CSS 变量与无关历史规则（`.newsletter-form` 等）。
- 不改 CMS schema、部署配置、既有 CI 步骤语义（仅按 test-strategy 增测试环节，权限见 OI-1）。
- 不在本阶段修改任何源码/配置/需求/原型/STATUS.md。

## 14. G3 需确认的决策点

1. ADR-001：主题引擎「内部保留 system 默认态 + 选中态按解析结果同步 + 存量值零迁移」收口方案。
2. ADR-002：测试框架选 Playwright（唯一新增 devDependency），stub CMS + 构建产物测试环境，测试基建全部位于 `tests/`。
3. OI-1：CI 工作流与 AGENTS.md 技术栈章节的更新执行人（超出 implementer/verifier 可写范围）。
4. OI-3：`data-theme-mode` 未显式选择时取值沿用 `system`（原型表述为 `default`，行为一致）——确认按本方案口径。

以上均无阻塞性未决问题（`open-issues.md` 全部为非阻塞/决策项）。
