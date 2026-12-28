# 交互说明 — FEAT-001 原型

> 对象：`prototypes/FEAT-001/index.html`。逐视图/区域列出组件、交互、状态、边界与可访问性，并映射 US/AC。
> 全局约定：
> - **版本**（`state.version = before|after`，持久化于原型专用 UI 状态键）：before=现状基线；after=本期目标。**after 下被删元素从渲染中完全移除（非 `display:none`）**，与 AC「不在 DOM 中」口径一致。
> - **视口模拟**（auto|desktop(1440)|mobile(390)）：站点样式断点（1120/960/760/520px）在原型中整组转写为 `@container page` 容器查询，模拟与真实窄窗等效。
> - **AC 断言作用域**：一切「无系统字样 / 元素不在 DOM」类检查以 `#protoStage` 为根；底部悬浮工具条（`.proto-toolbar`）为评审控制区、不属于站点内容。
> - 键盘：所有控件为原生 `button/a/input/summary`，Tab 可达、Enter/Space 触发，焦点样式继承站点 `:focus-visible`（绿色 2px 描边，暗色下用 `--green-bright`）。
> - 主题持久化使用**原型专用存储键**（`proto001` 前缀，机制与线上站点键完全等价；改名原因与对应关系见 design-notes.md §5），避免与真实站数据互污。`<html>` 上维护 `data-theme`（解析结果）/`data-theme-mode`（显式值或 default/system）。

## V-T 原型工具条（评审控制区）

- 布局/区域：页面底部悬浮深色面板（与站点配色明显区分），标题注明「评审控制 · 不属于站点内容」；右上「收起 −/展开 +」按钮（`aria-expanded`+`aria-controls`）。
- 组件与交互：
  1. **版本** 段控件：`改动前（现状）/改动后（目标）`，切换即重渲染整站区域（header 主题组 + 6 处标注元素）。`data-ac="AC-008 AC-010 AC-011 AC-012 AC-013"`。
  2. **视口** 段控件：`自适应/桌面 1440/移动 390`；非 mobile 时自动收起移动面板。`data-ac="AC-022"`。
  3. **系统偏好** 段控件：`跟随真实/模拟深色/模拟浅色`（等效 DevTools 的 prefers-color-scheme 模拟，供 AC-007/023 在无法改系统设置时演示）。`data-ac="AC-007"`。
  4. **数据** 段控件：`有数据/空态` —— 将首页产品卡片区与文章列表切换为 `.home-empty` 空态块（复刻 index.astro 无数据分支），演示删除元素后空态排版仍完整。
  5. **清除主题偏好（模拟首访）**：删除主题偏好存储（原型专用键）→ 按 Q-001 口径重解析。`data-ac="AC-004 AC-007"`。
  6. **刷新页面（验证偏好保留）**：`location.reload()`，验证 head 内联脚本首帧着色与按钮选中态恢复。`data-ac="AC-004 AC-023"`。
  7. **显示 AC 标签** 复选框：`body.show-ac` 下所有 `[data-ac]` 元素出现朱砂虚线描边 + 右上角 AC 编号浮标。
  8. **打开 404 示意** 链接：`#/404`。
  9. **状态行**（`aria-live=polite`）：实时显示 `data-theme / 偏好值 / 系统模拟 / 版本`，便于核对 AC-002/003 的 `data-theme` 断言。
  10. **改动对照表**（`details/summary`）：A-01～A-09 行（前态/后态/AC/定位按钮）。「定位」= 必要路由/开面板后滚动至目标区域并 1.9s 朱砂描边闪烁。
  11. **运行 DOM 自检**：断言清单输出到工具条内（✓/✗）+ `console.info`。前置门槛：必须 after 版本 + 首页路由，否则提示前提不满足。断言项：AC-001（2 按钮+无文字节点）、AC-005（主题控件范围：切换组=2、组内无「系统」文案、`[data-theme-set]` 共 4 枚且仅 light/dark 两值——AC-005 语义指主题控件，正文示例文章标题含「系统」二字不计违规）、AC-006（面板 2 按钮+「主题」标签在）、AC-008（`.hero-topline*` 不在 DOM）、AC-010（`#products .section-head > p` 不在）、AC-011/012/013（`.about-by`/`dl.about-facts`/`.newsletter-meta` 不在，且禁用按钮仍在）、AC-020（桌面+移动共 4 枚图标按钮均有 aria-label、SVG aria-hidden）。
- 状态：自检面板初始为空（空态提示「点击运行」无需——按钮即引导）；结果分 ✓（青绿）/✗（朱砂）。
- 异常/边界：localStorage 不可用（隐私模式）时所有持久化 try/catch 降级为会话内状态，页面不报错。
- 可访问性：全部原生控件；折叠按钮 `aria-expanded`；状态行 `aria-live`。
- 覆盖：辅助 US-001~004 全部 AC 的演示与验证。

## V-01 首页（核心视图）

### 区域 A · 站头 header（site-header，sticky）

- 组件：brand（内联 logo SVG，随主题反色）、桌面导航（`aria-current=page`）、**主题切换组（桌面）**、搜索占位按钮、汉堡按钮（<960px）。
- 主题切换组（对应标注 A-01，`data-ac="AC-001 AC-002 AC-003 AC-005 AC-016 AC-020 AC-021"`，Q-004 方案）：
  - **before**：`.theme-switch` 内 3 枚文字按钮「亮/暗/系统」（同现状 `SiteHeader.astro` L44–48，含 aria-label/title）。
  - **after**：同容器内**恰好 2 枚图标按钮**：`[data-theme-set=light]`=太阳、`[data-theme-set=dark]`=月亮（内联 SVG 线性风格、`stroke=currentColor`、`aria-hidden=true`、`pointer-events:none`）；`aria-label`/`title`=「亮色主题」/「暗色主题」；**按钮内无任何可见文字与文字节点，DOM 中不存在 system 档**。
  - 交互：点击 → 写入主题偏好存储（原型专用键）→ `<html data-theme>` 切换 → 同步全部 `[data-theme-set]` 的 `aria-pressed` 与 `.is-active` → Toast「已切换为亮/暗色主题（偏好已保存，刷新后保留 · AC-004）」+ sr-only `role=status` 播报。
  - 选中态视觉（沿用现状机制，R-005）：`aria-pressed=true` → 按钮底色 `var(--ink)`、图标 `var(--bg)`（反色块）；未选中悬停 → 图标色 `var(--ink)`；默认 → `var(--muted)`；聚焦 → 全局绿色 `:focus-visible` 外框。图标 15px、按钮 34×28px（移动端点击目标 ≥28px 高，宽度 34px 可放宽至 40px 由评审定夺，见 design-notes）。
  - 行为口径（Q-001 假设）：无偏好或存量 `system` → 按系统偏好解析且**对应解析结果的图标呈选中**；显式点选后固定，`matchMedia change` 不再改变已显式选择的主题。before 版本保留旧行为（mode=system 时随系统自动切换），供对照。
- 状态：成功=主题即时切换；禁用/降级=JS 失效时静态 DOM 仍可呈现（内联脚本先于渲染着色）。
- 响应式：≥960 桌面组+导航；<960 隐藏导航与搜索、显示汉堡，桌面主题组保留（与现状一致）。
- 覆盖：US-001；AC-001~005、AC-007、AC-016、AC-020、AC-021、AC-023。

### 区域 B · 移动面板 mobile-nav（对应 AC-006 · Q-003）

- 组件：4 条大号导航链接 + `mobile-nav-foot`：`.mobile-theme-switch` 行 + 搜索占位。
- **after**：行内保留 `.mobile-theme-label`「主题」文字标签（Q-003 假设），右侧 `.theme-switch-icons` 与桌面同构（两枚图标按钮，**补齐现状移动按钮缺失的 aria-label/title**，作为 AC-020 基线改进）；`data-ac="AC-006"`。
- **before**：「主题」行 + 3 枚文字按钮「亮色/暗色/跟随系统」（同现状 L78–85）。
- 交互：汉堡开合（`aria-expanded`、body `nav-open` 锁滚动、Esc 关闭、路由变化自动关闭）；点选主题与区域 A 同步（共享引擎）。
- 状态：默认收起（隐藏于 DOM 但非 `display:none` 残留？——面板为 `display:none/.is-open{display:block}` 的开合容器，属导航交互本身，与被删元素的「移出 DOM」口径无关）。
- 响应式：390px 下面板全宽、图标组靠右；≥960 隐藏。
- 覆盖：US-001；AC-006、AC-020。

### 区域 C · hero 顶部（对应 A-02~A-04，`data-ac="AC-008 AC-009"`，`data-area=hero`）

- **before**：`.hero-topline` 容器（底边框 1px `--hero-line`、padding 16/14px；≤760 时 8px 字号、12/10px padding、隐藏中 span）+ 3 span：`AICOGLAB // 个人站`、`Build. Share. Compound.`、`● INK & CIRCUIT`。
- **after**：整个容器及 span **不在渲染输出中**；hero 顶部间距= `.hero-grid` 自身 `padding:52px 0 64px`（自然塌缩，Q-005，不做补偿）。
- 检查点：切换版本目视 hero 顶部——after 无横线、无留白条；eyebrow/h1/导语/按钮组/readout/水墨电路 SVG/ticker 完整保留（AC-009 无重叠、截断、横向滚动）。
- 覆盖：US-002；AC-008、AC-009。

### 区域 D · 产品区 #products（对应 A-05，`data-ac="AC-010"`）

- **before**：`.section-head` = 左块（kicker+`h2 把想法，做成作品`）+ 右侧 `<p>人文定其方向，技术成其形状。…</p>`。
- **after**：p 移除；kicker/h2/底部分隔线/`margin-bottom` 保留（底线即容器 `border-bottom`，不塌陷）。
- 空态（工具条「数据=空态」）：产品卡片 → `.home-empty`「产品内容即将上线」虚线块；section-head 底线与间距不异常。
- 产品卡可点击 → V-03（示例数据角标标注）。
- 覆盖：US-003；AC-010（对照 AC-015：详情页同名 `p` 保留）。

### 区域 E · 关于区 #about（对应 A-06/A-07，`data-ac="AC-011 / AC-012"`）

- `.about-statement`：kicker + blockquote；**before** 追加 `.about-by`「— AICOGLAB / 站点自述」，**after** 移除且不留空行级空洞（blockquote 自身 margin 收尾）。
- `.about-copy`：lead + 两段正文；**before** 追加 `dl.about-facts`（顶边框 + 4 组 dt/dd，≤760 单列），**after** 整列移除，末段 `margin:0 0 15px` 自然收尾。
- 覆盖：US-003；AC-011、AC-012。

### 区域 F · 订阅卡 .about-newsletter（对应 A-08，`data-ac="AC-013"`）

- 保留：eyebrow、h3「实验室来信」、说明段、**禁用按钮**「订阅即将开放」（`.btn[disabled]`，灰度 55%，不可点）。
- **before** 追加 `.newsletter-meta`（虚线上边框 + NO SPAM/1 / MONTH/UNSUBSCRIBE ANYTIME），**after** 移除，卡片底边距正常。
- 覆盖：US-003；AC-013；禁用态演示（G2 状态完整性）。

### 区域 G · 关注渠道 about-social（未标注区 · 简化示意）

- 二维码用虚线占位框（真实资源为 CMS 配置图片，离线不可得）；「更多渠道」链接点击 → Toast「不在本期范围」。此区不参与 AC。

## V-01 首页 · footer 区（对应 A-09 撤回，`data-ac="AC-014"`）

- `.footer-note`「Astro + Payload + PostgreSQL。本地优先，静态优先，不追踪读者。」在**所有版本、所有视图**原样渲染；旁挂虚线角标「A-09 已撤回 · 原样保留」。
- 备案文本链接与「回到顶部」保留；公安图标以 16×17 内联盾牌占位（原站为外链 PNG，离线不可得）。
- 覆盖：US-004；AC-014（原型以「渲染原样」演示；「SiteFooter.astro 零 diff」属阶段 5 git 检查，原型不代替）。

## V-02 产品索引页（示意）

- 结构：`.page-head`（含 `.page-topline`——注意与已删的 hero-topline 是**不同类名**，保留以证明未误伤）+ 3 条产品行（示例数据）+ footer。
- 检查点：header 主题组在 after 下同样为两枚图标按钮（AC-016）；页面无任何因删样式引起的塌陷（AC-015 口径）。
- 页面顶注 `proto-demo-note` 明示「示意页，非本期改动对象」。

## V-03 产品详情页（示意，AC-015 重点）

- 结构：面包屑 + product-hero（h1 墨问 + CTA「下载 v1.2」→ Toast 示意）+ **`.section-head > p`「本地优先的编辑与检索能力。」保留**（`data-ac="AC-015"`、对照表定位目标 `other-page`）+ 3 功能卡 + 规格表。
- 意义：证明 `.section-head > p` 是共享规则，本期只删首页实例（R-007 约束）。

## V-04 博客列表页（示意）

- 结构：page-head + 文章列表（首条 feature 深墨卡，示例数据；点条目 → Toast「文章正文不在本期改动范围」）+ 标签云。
- 检查点：AC-015（内容不受影响）、AC-016（header 形态一致）。

## V-05 404 页（示意）

- 结构：大号 404 + 文案 + 回首页/去文章按钮；hash 无法识别时兜底进此视图。
- 检查点：AC-015/016；回首页链接可恢复导航（错误分支闭环）。

## 未覆盖项与原因

| 项 | 原因 |
|---|---|
| AC-024（pnpm typecheck/build） | 构建回归属阶段 5 CI/本地命令验证，原型不触碰仓库代码，无法也不应「演示」构建 |
| AC-014 的文件 diff 部分 | 需 git 证据（阶段 5 QA）；原型仅演示渲染层零变化 |
| AC-022 真实多浏览器矩阵 | 原型可离线打开自证，但 Android Chrome/iOS Safari 仍需人工按视口模拟走查 |
| 文章正文页 /blog/slug、CMS 后台、站内搜索 | 明确不在本期范围（NG-2/NG-3），原型以 Toast 占位反馈，避免伪装可用 |
| 加载态骨架 | 原型无后端请求，加载态不适用；已覆盖 空态/禁用/错误提示(Toast)/成功(主题切换反馈+自检) |
