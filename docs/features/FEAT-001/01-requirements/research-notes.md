# 调研笔记 — FEAT-001

- 调研目的：核对 `00-annotations.md` 标注元素在源码中的现状，确认主题切换机制（含 system 逻辑）、被删元素的样式/布局依赖与跨页面共享面，为 PRD/US/AC 提供事实依据。
- 调研日期：2026-12-28（方式：只读源码检索与阅读，未运行任何命令；无外部网络调研）
- 输入：`../00-brief.md`、`../00-annotations.md`、`../STATUS.md`、`apps/web` 相关源码

## 发现（源码证据）

| 编号 | 发现/结论 | 来源（文件:行） | 访问日期 | 对需求的影响 |
|---|---|---|---|---|
| R-001 | 桌面端主题切换为 `.theme-switch`（`role="group"` `aria-label="主题切换"`）内 3 个**文字按钮**：`亮`(data-theme-set=light)、`暗`(dark)、`系统`(system)；`system` 初始 `aria-pressed="true"`；桌面按钮已有 `aria-label`/`title`（亮色主题/暗色主题/跟随系统） | `apps/web/src/components/SiteHeader.astro` L44–48 | 2026-12-28 | A-01 现状基线；AC-001/005 的「无文字、无系统项」断言对象；可访问性现状作为 AC-020 基线 |
| R-002 | 移动面板主题切换：`.mobile-theme-switch` 内首行有文字标签 `.mobile-theme-label`「主题」，其右侧 `.theme-switch` 为 3 个文字按钮「亮色/暗色/跟随系统」（移动按钮**无** `aria-label`/`title`） | `SiteHeader.astro` L78–85 | 2026-12-28 | AC-006 对象；Q-003（「主题」行标签去留）来源 |
| R-003 | 主题脚本：`STORAGE_KEY='aicoglab-theme'`；`getMode()` 读取 localStorage，合法值 light/dark/system，缺省回退 `system`；`resolveTheme()` 在 system 时按 `matchMedia('(prefers-color-scheme: dark)')` 解析；`applyTheme()` 设置 `<html>` 的 `data-theme`（解析结果）、`data-theme-mode`（模式）、`color-scheme`、theme-color meta，并按 `mode` 同步**所有** `[data-theme-set]` 按钮的 `aria-pressed` 与 `is-active`；监听 `matchMedia` change，仅当 mode==='system' 时随系统重应用 | `apps/web/public/assets/site.js` L375–443（关键行 379–398、400–413、415–423、425–440） | 2026-12-28 | AC-002/003/004 的行为锚点（data-theme、aria-pressed、持久化）；Q-001 涉及的 system 回退与 mql 监听现状 |
| R-004 | 防闪变：`<head>` 内联脚本在渲染前读 `localStorage('aicoglab-theme') || 'system'` 并解析 `data-theme`/`data-theme-mode`/`color-scheme`；异常时回退 `theme=light, mode=system` | `apps/web/src/layouts/BaseLayout.astro` L39–55 | 2026-12-28 | AC-023（首帧无闪变）现状依据；移除 system 档需同步此脚本（RK-2，具体属阶段 3） |
| R-005 | 主题切换样式：`.theme-switch` 容器与按钮（高 28px、`[aria-pressed="true"]` 时底色 `var(--ink)`、字色 `var(--bg)`、hover 变字色）；`.mobile-theme-switch` 带上下边框；`.mobile-theme-switch .theme-switch button` 覆写 padding/字号。暗色下无 `.theme-switch` 专属覆写规则（检索 `dark.*theme-switch` 无命中），颜色靠 CSS 变量切换 | `style-07b-extra.css` L2095–2147；`html[data-theme="dark"]` 变量块 L2149 起 | 2026-12-28 | 选中态「底色+字色」机制可直接迁移到图标按钮（图标用 currentColor 即可随主题变色）；AC-021 对比度约束的依据 |
| R-006 | hero-topline：`.hero-topline` div 含 3 个 span（「AICOGLAB // 个人站」「Build. Share. Compound.」「INK & CIRCUIT」+ 装饰圆点 `<i>`）。样式：flex 两端排布、`padding:16px 0 14px`、`border-bottom:1px solid var(--hero-line)`；≤760px 时字号 8px、`padding:12px 0 10px` 且隐藏 mid span。`hero-grid` 自带 `padding:52px 0 64px`，与 topline 无依赖耦合 | `index.astro` L67–71；`style-07b.css` L150–153、L613–614、L154 | 2026-12-28 | A-02~A-04 删除对象与「边框/留白不保留」验收（AC-008）；删除后 hero 顶部间距来源是 hero-grid 自身 padding（AC-009、Q-005 依据） |
| R-007 | 产品区说明文案：`#products .section-head > p`（index.astro L216）。`.section-head` 为首页与产品详情页共用的结构：样式 `display:flex; justify-content:space-between; border-bottom:1px solid var(--ink)`；`.section-head > p` 规则同样被 `products/[slug].astro` L186（及 L215 附近）使用 | `index.astro` L211–217；`style-07b.css` L190–193、L627–629；`products/[slug].astro` L181–187 | 2026-12-28 | AC-010（仅删首页实例，保留容器/边框）；Q-006 与 PRD 约束：`.section-head > p` 是共享规则，死样式清理不得顺手删（RK-1） |
| R-008 | 关于区：`.about-by`「— AICOGLAB / 站点自述」在 `.about-statement` 内（index.astro L303，样式 `style-07b.css` L247）；`dl.about-facts` 4 组 dt/dd（FOCUS/STACK/CONTENT/COMMENTS，index.astro L313–318），样式 `style-07b.css` L250–253（顶边框 `1px solid var(--ink)`、行底边线），响应式 L646 单列，暗色覆写 `style-07b-extra.css` L2286–2288、L2521 | `index.astro` L298–318 | 2026-12-28 | AC-011/012 对象；其暗色/响应式覆写规则均为仅服务该元素的死规则候选（Q-006） |
| R-009 | 订阅区：`div.newsletter-meta`（NO SPAM / 1 / MONTH / UNSUBSCRIBE ANYTIME）在 `.about-newsletter` 内（index.astro L325）；样式 `style-07b.css` L265（顶虚线 border-top）；另有 `.home-newsletter .newsletter-meta` 规则（extra L167–169），但 `home-newsletter` 类在页面源码中无使用（检索仅命中 CSS），疑为历史遗留 | `index.astro` L320–326；`style-07b.css` L265；`style-07b-extra.css` L161–169 | 2026-12-28 | AC-013 对象；extra 的 `.home-newsletter` 块一并属死规则清理候选（Q-006） |
| R-010 | 被删元素使用面：`hero-topline`/`about-by`/`about-facts`/`newsletter-meta` 检索 `apps/web/src/pages` 仅命中 `index.astro`，为**首页专有**；`footer-note` 在 `SiteFooter.astro` L56（全站共用，A-09 已撤回） | 各文件；grep 记录见 R-006/008/009 | 2026-12-28 | US-002/003 改动天然限于首页（AC-015 前提）；AC-014 保护 SiteFooter |
| R-011 | `SiteHeader` 被 7 个页面使用：`index.astro`、`products/index.astro`、`products/[slug].astro`、`blog/index.astro`、`blog/[slug].astro`、`blog/preview/[slug].astro`、`404.astro` | grep `SiteHeader` 命中各文件 import 与 `<SiteHeader />` 行 | 2026-12-28 | Q-002（header 改动全站生效）的事实基础；AC-016 |
| R-012 | 响应式断点：≤960px 隐藏桌面导航与搜索、显示汉堡（`nav-toggle`）；hero-topline 相关小屏规则在 ≤760px | `style-07b.css` L582–584、L608、L613–614 | 2026-12-28 | AC 表中桌面端 1440px / 移动端 390px 测试视口的选择依据 |

## 外部调研

- 未做外部网络调研。用户「参考主流站的图标切换」为主观参照，非事实断言，未引用外部来源，也不作为验收依据（具体图标形态延至阶段 2，Q-004）。

## 局限与未核实事项

- 未运行 dev 服务器与浏览器（analyst 无 shell 权限），「现状渲染外观」以源码/样式静态阅读为准；`00-annotations.md` 中浏览器选中记录与之相互印证。
- 存量用户 localStorage 中 `system` 值的实际占比未知，不影响 AC（行为口径见 Q-001）。
- `.theme-switch` 在移动断点下是否另有隐藏/改排的媒体查询未逐条穷尽检索，实现阶段 3 需复查（不影响需求 AC 文本）。
