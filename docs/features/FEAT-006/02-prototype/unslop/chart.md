# unslop-anything chart · FEAT-006 主站展示改版原型

> 项目永久上下文（按本仓库流程约定存放于 `02-prototype/unslop/`，**未**在仓库根创建 `.unslop-anything/`）。
> 后续对本原型的任何 UI 调整先读本文件，勿重复标记已接受例外。

Stack: Astro 7 + Payload 3 站点的设计稿（原型技术：纯静态 HTML/CSS/JS，无框架、无构建，`file://` 离线可打开，hash 路由）
Platforms: web（前台站点为主：1440 桌面 + 375 移动；后台作品集合仅轻量示意）
Visits: on

## Top tasks
1. 读者：从导航/Hero/页脚到达 `/works`，点开「访问作品 ↗」直达子站（如 navalism → https://navalism.aicoglab.com/）
2. 读者：经导航「关于」到达独立 `/about`（站点简介 + 理念引言 + 关注渠道）
3. 读者：在 `/blog` 用左侧「按标签筛选」过滤文章（右侧不再有第二个标签入口）
4. 站长：后台「作品」列表/编辑（作品链接必填 http/https 校验、排序、旧字段保留分组）

## Users and context
aicoglab.com 的读者（桌面/移动浏览器）与站长本人（单人内容 desk）。原型用于确认信息架构与文案口径，数据为「真实 navalism + 明确标注的示例/占位」。

## Brand
- Color: 07B 青瓷浅绿主题 token（`apps/web/src/styles/style-07b.css`）：米白 `--bg #f2f1ec`、墨 `--ink #141816`、青绿 `--green #2f7a6a` / `--green-bright #57b39c`、朱砂 `--cinnabar #c2472f`（hero SVG 内 `#d05a3f` 为同源朱砂亮值）；深墨区块 `--deep-bg #1c2e27`；暗色为 `html[data-theme="dark"]` 同名 token 覆写（style-07b-extra.css）。
- Type: 字体栈沿用站点声明（Noto Serif SC / Noto Sans SC / Noto Sans Mono，离线环境自动回退系统字体；原型不加载任何在线字体）。
- Keep（真实品牌，优先于 tell）:
  - 版记式「小字距英文标签 eyebrow / section-kicker / aside-label / footer-label」（tracked caps + 等宽小字）是 07B 全站既定版式语言；
  - 区块编号 kicker（`01 // WORKS`）、卡片代码（`W-01`）与「→ / ↗」动作箭头（「查看作品 ↓」「全部作品 ↗」为 AC-003/AC-002 明文口径）同为线上站点既有的模板级惯例，非新引入 tell；
  - hero 的网格线 + 径向淡彩（`--hero-grid` / `--hero-*glow`）与水墨山形×电路 SVG 插画是线上真实品牌插画体系（index.astro）；
  - 国学名句 ticker（CR-001 方案 A：reduced-motion 下仍保留 ticker 滚动）；
  - 卡片 hover 顶部渐变线（green→green-bright，product-card::before）为线上真实样式。
- Style: none（沿用 FEAT-003 已确认首版视觉基线，不套用新模板）

## Accepted
- `data-ac="AC-xxx"` 标注与右下角「原型工具（非设计范围）」面板、各页虚线「原型演示」条：验收映射与占位声明要求，非界面设计范围，2026-12-31
- `tracked-caps-label`（eyebrow/.section-kicker/.aside-label/.footer-label/.readout dt 等）：07B 真实品牌版式（见 Brand-Keep，styles.css 内联 ignore），2026-12-31
- `template-punctuation`（「访问作品 ↗」「全部作品 ↗」「阅读全部文章 →」等箭头、`共 N 篇 · 按发布时间排序` 的中点）：AC 明文文案 + 线上既有版式（app.js/views-site.js 内联 ignore），2026-12-31
- `staccato-slogan`（`Build. Share. Compound.`）：站点标语为生产 SiteHeader/SiteFooter 原文，收敛为 BRAND_TAGLINE 单点 + 内联 ignore，2026-12-31
- `accent-word`（`section-head h2 em` 绿色强调词）：生产全站 h2 版式（style-07b.css 第 188 行），内联 ignore，2026-12-31
- `decorative-numbering`（`01 // WORKS`、`W-01`）：线上站点既有编号语言；作品列表按排序值有真实次序含义，2026-12-31
- `hover-scale` / `glow-shadow`（`.btn-solid/.btn-green/.work-card:hover` 抬升与投影）：style-07b 生产同款动效，内联 ignore；btn-green 彩色投影与 `.post-item` padding 过渡（animate-layout，生产同款）列为**实现期收敛/性能优化候选**（design-notes §6-4，改动需 lead 确认，不扩大本期范围），2026-12-31
- SPA 式 hash 路由（脚本渲染视图）：多页面原型的仓库既有组织方式（FEAT-003/004/005 同款），file:// 离线打开；真实站点为 Astro 多页，2026-12-31
- 后台为 Payload admin 的轻量示意（非像素级还原，真实集合的组件/能力以 FEAT-003/005 已确认原型为准）：AC-001 只要求「作品」口径文案与新增字段/校验示意，2026-12-31
- `invented-stat`/数字类发现：readout 与筛选计数全部由 data.js 示例数据实时计算，且页面已声明「示例/占位数据」（prototype profile 豁免）
- 无封面作品使用 SVG 山形/电路占位画并标注「占位」：离线不引远程图片约束下的封面占位
- 页脚文字链指针目标 25×23px（dom-probe small）：生产同款文字链排布，非本期改动面；实现期如调整需另行确认，2026-12-31

## Off limits
- AC-001～AC-007 定义与 `data-ac` 映射；导航四项（首页/作品/文章/关于）结构与 URL 语义（/works、/about、旧 /products 重定向）
- 「作品」口径全站文案（不得为过检测器改掉「访问作品 ↗」等 AC 明文文案）
- 07B 品牌 token（色、字体栈、深墨区块）与暗色主题覆写
- 离线自包含约束（无 CDN / 在线字体 / 远程图片 / 网络请求）
- 可访问性设施（skip-link、真实 `<a>/<button>`、`:focus-visible`、`aria-current`/`aria-pressed`、reduced-motion、375/1440 无横向溢出）
- 外链安全约定：作品链接一律 `target="_blank" rel="noopener noreferrer"`

## 检测器

- 命令：`node .opencode/skills/unslop-anything/scripts/detect.js prototypes/FEAT-006 --platform web --json`
- 记录：首轮 6 files / **17 findings**（均 minor，退出码 1）→ 修复 5 处（skip-link transform、guide 分隔符 ×2、SEO 帮助 em-dash、标语常量收敛）+ 内联豁免 12 处（品牌/生产同款/AC 明文，见 Accepted）→ 终轮 **0 findings**（filesScanned 6，退出码 0）。
- DOM probe（/works，375 与 1440）：pageOverflow 0、noName 0、imgNoAlt 0、clickableNonControls 0、clipped 0、contrastFailTotal 0（unchecked 4）、meaningAlone 0、tooltips 0、copy/questionsInCopy 空。
- 未验证项：真机读屏、200% 缩放、768/1920、性能剖析、`record.js --check`（无历史 wiring 基线）；详见 `../design-notes.md` §5.3、§4。
