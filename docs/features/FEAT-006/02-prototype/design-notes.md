# FEAT-006 原型 · 设计说明（design-notes）

## 1. 设计方向与取舍

- **定位**：UI 需求（信息架构 + 文案口径改版）的可点击原型，用于确认 `/works`、`/about`、`/blog` 去重、导航/页脚「作品」口径与后台示意，作为 `/design` 与验收的参照。
- **视觉基线**：完整移植线上 `apps/web/src/styles/style-07b.css` 的 07B「青瓷浅绿」token（米白 `#f2f1ec`、墨 `#141816`、青绿 `#2f7a6a`/`#57b39c`、朱砂 `#c2472f`、深墨区块 `#1c2e27`）与暗色覆写（style-07b-extra `html[data-theme="dark"]` 全表），版式组件（sticky 头部、hero readout、卡片、页脚、blog 侧栏）与生产同款——原型不是新设计，而是**改版后真实站点的样子**。
- **新增组件**：`work-card` 作品卡（封面区 + 访问作品外链），沿用生产 product-card 的边框/圆角/hover 语言，将「整卡链接到详情页」改为「卡内动作按钮外链到子站」（Q-002 已确认列表直达）。
- **后台**：按任务要求做**轻量示意**（Payload 结构仿真：深墨侧栏/顶栏面包屑/列表/编辑 tabs），不追求像素级还原；真实组件能力以 FEAT-003/005 已确认实现为准，避免与已确认范围冲突。
- **多页面模拟**：单文件 hash 路由（FEAT-003/004/005 同款仓库惯例），离线 `file://` 双击可开；无 CDN/在线字体/远程图片/网络请求。
- **字体**：沿用站点声明的 Noto Serif/Sans/Mono SC 栈 + 系统回退（PingFang/雅黑/宋体），不加载任何在线字体。
- **原型 chrome 与设计内容严格分离**：右下角深色「原型工具」面板、页顶斜纹虚线「原型演示」条、`#/guide` 导读页均为演示设施并有显式标注，不计入设计产出。

## 2. 数据口径（真实 vs 占位）

| 数据 | 口径 |
|---|---|
| navalism：slug、标签「研究学习」、作品链接 `https://navalism.aicoglab.com/`、发布时间 2026-12-31 | **真实**（2026-12-31 经 `https://aicoglab.com/api/products` 核实，见分析单） |
| navalism 简介文案 | **示例改写**（实现期以 CMS 实际 `summary` 为准，见 §6-Q2） |
| 理念引言、ticker 名句、页脚备案、站点简介文案、四条原则声明 | **真实**（取自生产代码/页脚） |
| 另外 2 件已发布作品（inkwell、备案核对小工具）与 1 件草稿 | **占位示例**，名称自带「（示例）」，列表徽标「示例」；外链使用 `https://example.invalid/...`（保留域，不可解析，明确非真实） |
| 6 篇文章、标签计数 | **占位示例**（demo strip 标注；真实站点 39 标签/数十篇） |
| 公众号名/二维码码图、更多渠道链接 | **占位示例**（二维码为手绘示意码图并注明「非真实二维码」；渠道 `github.com/`、`mailto:hello@aicoglab.invalid` 为假地址防误达） |
| 作品封面 | 全部为**生成式 SVG 占位画**并带「占位画（无封面）」角标（离线约束下不引远程图） |

## 3. 交互与可访问性约定

- 语义：`nav/main/section/article/time/blockquote`；动作全部为 `<a href>` / `<button type="button">`，无 div 点击；外链统一 `target="_blank" rel="noopener noreferrer"`。
- 状态可读：导航高亮 `aria-current="page"`；筛选/页签 `aria-pressed`/`aria-selected`；错误汇总 `role="alert"` + 逐条锚跳；toast 容器 `aria-live="polite"`；骨架 `role="status"` + `sr-only` 文本；空态与错误态文案分离（失败≠空）。
- 键盘：skip-link 第一站；`:focus-visible` 全局 2px 青绿 outline（实测 Tab 5 站均有描边，computed `rgb(47,122,106)`）；tabs 支持 ←/→ 方向键；Esc 关移动菜单；表单错误后焦点落到首个无效字段。
- 表单：全部字段有真实 `<label>`（无 placeholder 当标签）；输入 16px 等效高度；出错保留已填数据。
- 动效：全部有 `prefers-reduced-motion` 全局降级（生产同款：ticker 例外保留，CR-001 方案 A 既有决策）。
- 对比度：dom-probe 实测 `/works` 375/1440 对比失败 0 项（4 项未检查为装饰性图元）；小字版记标签沿用生产色值（品牌）。

## 4. 未覆盖范围与原因

| 项 | 原因 |
|---|---|
| 后台真实交互（版本历史、保存视图持久化、批量、i18n 字段） | 任务限定 AC-001 轻量示意；能力已由 FEAT-003/005 确认 |
| 文章详情页 | 本期不改（AC-007 回归项），原型以占位视图保证链接可达 |
| 真实搜索、SEO metadata 实际输出 | 属实现期；原型以 toast / demo strip 注明口径 |
| 旧路径重定向真实机制 | 原型在路由层模拟（AC-004 允许），Astro vs Nginx 留给方案阶段 |
| 768/1920、200% 缩放、读屏实测、性能剖析 | 原型 profile 范围外（任务要求 375/1440）；已按断点写响应式并实测两端 |
| 暗色逐页截图 | 已实现 token 级暗色并验证切换生效；未逐页截图 |

## 5. unslop 自检

### 5.1 设计方向（先读 chart 与生产代码再动手）

- 平台=web、技术=静态 HTML 原型；chart 建于设计前：`02-prototype/unslop/chart.md`（品牌 token、Keep 清单、已接受例外、禁区）。
- 主动规避的 tell：紫色渐变/闪光图标（未用）、同质图标方块卡片（无 icon-tile）、白卡+细灰边+单一蓝强调（使用 07B 墨/青绿/朱砂与版记排版）、编造统计（数字全部由示例数据实时计算并声明占位）、status-dot（状态徽标为文字+边框，无装饰圆点）。
- 保留的真实品牌 tell（chart.md Brand-Keep）：版记式等宽小字距标签、区块编号 kicker（`01 // WORKS`）、链接尾箭头（`↗/→`，且「访问作品 ↗」「全部作品 ↗」为 AC 明文）、h2 中 `em` 绿色强调、hero 网格+径向淡彩、卡片 hover 抬升、ticker reduced-motion 例外。

### 5.2 检测器命令与结果

```
node .opencode/skills/unslop-anything/scripts/detect.js prototypes/FEAT-006 --platform web --json
```

- 首轮（6 文件）：**17 findings**（退出码 1，均 minor）。
- 逐条处理：

| # | 规则 | 位置 | 处理 |
|---|---|---|---|
| 1-3 | staccato-slogan | app.js ×3「Build. Share. Compound.」 | **修复**：收敛为 `BRAND_TAGLINE` 常量单点定义 + 内联 ignore（站点标语为生产原文，真实品牌） |
| 4-6 | template-punctuation | app.js 页脚「作品名 ↗/作品索引 ↗/全部作品 ↗」 | 内联 ignore（AC-003 明文口径 + 生产页脚同款） |
| 7 | animate-layout | styles.css `.skip-link`（transition: top） | **修复**：改为 `transform: translateY` 方案（视觉不变） |
| 8,10 | tracked-caps-label | styles.css `.eyebrow`、`.hero-readout dt` | 内联 ignore（07B 版记品牌，chart.md Keep） |
| 9,11,13 | hover-scale / glow-shadow | `.btn-solid/.btn-green/.work-card:hover` | 内联 ignore（style-07b 生产同款动效；btn-green 彩色投影与卡片投影标注为「实现期可评审收敛」） |
| 12 | animate-layout | styles.css `.post-item`（transition: padding） | 内联 ignore（生产同款；已在 chart/本文标注为实现期性能优化候选，非原型引入） |
| 14 | accent-word | views-site.js `h2 <em>做成作品</em>` | 内联 ignore（生产 `section-head h2 em` 全站版式） |
| 15-16 | template-punctuation | views-site.js 导读页中点连接 ×2 | **修复**：改写为「、」「/」分隔（导读属非设计范围，直接改掉而非豁免） |
| 17 | （预防）em-dash | views-admin.js SEO 帮助文案 | 主动去掉「—」改「/」 |

- 复跑（最终）：**0 findings**，`filesScanned: 6`，退出码 0。
- 未为消除告警破坏任何 AC 映射/离线自包含/可访问性/业务逻辑（保留项全部有品牌或 AC 明文理由并记录 chart.md）。

### 5.3 浏览器实测（Playwright MCP，2026-12-31）

- 方式：`page.goto file:///D:/Monorepo/prototypes/FEAT-006/index.html` + 脚本化交互断言（`browser_run_code_unsafe`）。
- 结果（全部通过，`pageerror`/`console.error` = 0）：
  - 路由：9 条路由全部渲染成功；
  - AC-004：`#/products`、`#/products/navalism` → 最终 hash `#/works`、卡片渲染、提示条出现、无 404；
  - AC-002：排序 [5,10,20] 升序正确；3 张卡外链 `target=_blank` + `rel=noopener noreferrer`；空态标题「还没有已发布作品」；骨架态可切换；
  - AC-003：导航四项与高亮（桌面+移动开合/aria-expanded/点选关闭）、Hero「查看作品 ↓」→`#/works`、readout `WORKS`、首页无 `#about`、前台四页 body 文本无「产品」；
  - AC-005：`/about` 引言/渠道渲染、导航高亮、渠道切「未配置」后区块消失、本页无订阅占位；
  - AC-006：侧栏 `.tag-cloud`/`[data-blog-filter-link]` 节点数 0、aside-label 恰为 STATUS+NEWSLETTER、筛选「工程实践」→ 2 篇 + is-active + 计数行；
  - AC-001：列表表头/「新建作品」CTA；空表单点保存 → 错误汇总 + 3 字段标红；`ftp://` → 协议错误文案；补全合法值 → 错误消除；只读视角 CTA `aria-disabled` + 说明条；
  - 主题：暗色切换生效（`html[data-theme=dark]`）；
  - 响应式：1440 全部路由 `scrollWidth ≤ innerWidth`；375 除 guide 表格外全部通过——guide 表格溢出 +250px 属真实缺陷，已加横向滚动容器修复并复测通过（-15px）；
  - unslop DOM probe（/works，375 与 1440）：pageOverflow 0、无名称控件 0、imgNoAlt 0、clickableNonControls 0、clipped 0、对比度失败 0（未检查 4）、meaningAlone 0、tooltips 0、copy 无项目词泄漏、questionsInCopy 0；dupNames（品牌链接 ×2、「访问作品」×3）核实为生产同款多实例同名链接，非缺陷；small 指针目标为页脚文字链 25×23px（生产同款，记录为已知小项）。
- 截图（5 张，`02-prototype/screenshots/`）：`home-1440`、`works-1440`、`redirect-products-to-works-1440`、`admin-validate-error-1440`、`blog-375`，已逐张目检渲染正确。
- 未做（如实声明）：真机/读屏（NVDA）实测、200% 缩放、768/1920 截图、性能剖析（`Performance: Not profiled.`）、`record.js --check`（无 wiring 基线，首轮即由我全量编写）。

## 6. 待确认 / 待方案阶段定夺

1. **重定向机制**（AC-004）：Astro `redirects` 静态输出 vs Nginx 301（涉及 `deploy/nginx/nginx.conf` 与旧 URL 收录），方案阶段定；原型仅路由层模拟。
2. **navalism 简介**：原型简介为示例改写，实现期以 CMS 实际 `summary` 为准（真实字段值本轮无法离线获取）。
3. **作品封面策略**：`/works` 卡片封面继续用 `coverUrl`（可空→占位画）。占位画实现建议复用 MiniSplit 式生成 SVG 或新增静态站内图，方案阶段定；`example.invalid` 外链仅为演示防误达。
4. **生产动效小缺陷是否顺带优化**：`.post-item` padding 过渡（animate-layout）、`.btn-green` 彩色投影（glow-shadow）为线上既有行为，原型保持等同；若实现期要收敛，属 UI 微调，需 lead 确认是否纳入本期（避免扩大已确认范围）。
5. **搜索空态文案**（AC-003 含）：`site.js`「文章列表与产品索引」→「文章列表与作品索引」，原型以 toast 说明，实现期落实并补 E2E。
6. **snapshot 回退口径**：`content.snapshot.json` 的 `products` 数据消费改名（`fetchPublishedProducts` → 作品口径命名）不影响界面，方案阶段处理。
7. 示例文章标题已改写以避免「产品」字样干扰 AC-003 走查；真实文章中出现「产品」属内容而非界面文案，不受 AC-003 约束——验收时请按此口径理解。

## 7. 已知限制

- 后台为内存演示：刷新页面即重置；无真实登录/access 控制。
- hash 路由与真实多页存在差异（如浏览器标题不随页切换、真实 301 vs 前端拦截），已在相应位置注明。
- `file://` 下 `localStorage` 主题持久化在部分浏览器可能不可用（已 try/catch 降级，不影响功能）。
