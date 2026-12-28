# 接口契约 — FEAT-001

- 版本：v1.0（2026-12-28）
- 状态：待 G3 确认
- 关联：`architecture.md` §3–§6、`data-model.md`、`test-strategy.md`

## 1. HTTP / RPC / 事件 / CLI 接口：N/A

**本期不新增、不修改任何 HTTP API、RPC、事件总线或 CLI 接口。**

理由：本功能是纯前端减法改动 + 主题切换形态改版。首页 CMS 数据获取接口（`lib/cms.ts` 对 Payload REST 的调用）、`/healthz` 端点、部署与构建命令均保持原样；被删元素为静态标记，不涉及数据接口。

但本期改动触及以下**对外可观察契约面**（用户脚本、辅助技术、自动化测试与回归都依赖它们），特此固化为契约，供阶段 5 实现与 verifier 断言：

## 2. DOM / ARIA 契约（主题切换控件）

### 2.1 结构

| 契约项 | 约定 | 验证 AC |
|---|---|---|
| 桌面容器 | `.header-actions > .theme-switch`，`role="group"`、`aria-label="主题切换"`（不变） | AC-001/020 |
| 移动容器 | `.mobile-nav-foot > .mobile-theme-switch`（`role="group"`、`aria-label="主题切换"`）> `.mobile-theme-label`（文本「主题」，保留）+ `.theme-switch` | AC-006 |
| 按钮数量 | 每个 `.theme-switch` 内**恰好 2 个** `button`；全页 `[data-theme-set]` 共 4 个 | AC-001/005/006 |
| 按钮属性 | `type="button"`；`data-theme-set="light"`（太阳）/`"dark"`（月亮）；`aria-label` 与 `title` = 「亮色主题」/「暗色主题」（桌面与移动一致）；初始 `aria-pressed="false"` | AC-001/006/020 |
| 按钮内容 | 仅 1 个内联 SVG（`aria-hidden="true"`、`focusable="false"`、`stroke="currentColor"`）；`button.textContent.trim() === ''`，无「亮」「暗」「系统」文字节点 | AC-001/005/020 |
| system 档 | 渲染产物中不存在 `data-theme-set="system"` 的按钮，主题控件范围内无「系统」「跟随系统」文案。**断言作用域为主题控件**（正文内容如文章标题含「系统」二字不构成违规，沿用 G2 原型自检口径，design-notes §7） | AC-005 |

### 2.2 状态与行为

| 契约项 | 约定 | 验证 AC |
|---|---|---|
| 选中态 | 任一时刻每容器内恰 1 枚按钮 `aria-pressed="true"` 且带 `.is-active`；选中按钮 = **当前解析主题**对应按钮（含未显式选择、按系统解析的场景）；另一枚 `aria-pressed="false"` | AC-002/003/007 |
| 点击语义 | 点击太阳 → `html[data-theme="light"]`；点击月亮 → `html[data-theme="dark"]`；配色随 CSS 变量切换；写入持久化偏好（§4） | AC-002/003/004 |
| 键盘语义 | 原生 button：Tab 可聚焦、Enter/Space 触发点击；聚焦样式沿用全局 `:focus-visible` | AC-020 |
| 跨页一致 | 7 个使用 `SiteHeader` 的页面控件结构与行为一致；偏好全站共享（同一 localStorage 键） | AC-016 |
| 视觉状态 | 选中：底色 `var(--ink)`、图标 `var(--bg)`；未选中默认 `var(--muted)`、悬停 `var(--ink)`；按钮 34×28px、图标 15×15px；亮暗两主题下对比度 ≥3:1 | AC-021 |

### 2.3 首页 DOM 删除契约（渲染产物中查询不到 = 计数 0，禁止 display:none 空壳）

| 选择器/文本 | 约定 | 验证 AC |
|---|---|---|
| `.hero-topline`、`.hero-topline-mid`、`.hero-topline-right` | 计数 0；「AICOGLAB // 个人站」「Build. Share. Compound.」「INK & CIRCUIT」文本缺席（hero 区内）；`.hero-inner` 首个子元素为 `.hero-grid` | AC-008 |
| `#products .section-head > p` | 计数 0；kicker「01 // PRODUCTS」与 h2「把想法，做成作品」保留；`.section-head` 的 border-bottom 与 margin-bottom 仍渲染 | AC-010 |
| `.about-by` | 计数 0；「— AICOGLAB / 站点自述」缺席；`.about-statement` kicker+blockquote 保留 | AC-011 |
| `dl.about-facts` | 计数 0；FOCUS/STACK/CONTENT/COMMENTS 4 组 dt/dd 无残留；`.about-copy` 两段正文保留 | AC-012 |
| `.newsletter-meta` | 计数 0；「NO SPAM」「1 / MONTH」「UNSUBSCRIBE ANYTIME」缺席；`.about-newsletter` eyebrow/h3/说明段/禁用按钮「订阅即将开放」保留 | AC-013 |
| 其它页面 | `.section-head > p` 在产品详情页**必须仍存在**；`.page-topline` 等非首页结构不受影响；`.footer-note` 文案在各页原样 | AC-014/015 |

## 3. `<html>` 属性契约

| 属性 | 取值 | 语义 | 变化 |
|---|---|---|---|
| `data-theme` | `light` \| `dark` | **解析后的实际主题**，驱动 CSS 变量与配色 | 不变 |
| `data-theme-mode` | `light` \| `dark` \| `system` | 内部模式；`system` = 尚未显式选择（含存量值），按系统解析并跟随 | 语义收口（原为 UI 档位，现为内部默认态）；取值集合不变 |
| `style.color-scheme` | 同 `data-theme` | 表单控件/滚动条原生配色 | 不变 |
| `meta[data-theme-color]` | dark→`#0e1412`，light→`#e8f1eb` | 浏览器 UI 着色 | 不变 |

首帧不变式（AC-023）：head 内联脚本与 site.js 对同一存储状态解析出相同 `data-theme`；已保存偏好的用户首帧即按偏好着色，无「先亮后暗」闪变。

## 4. localStorage 偏好契约

详见 `data-model.md`。摘要：键 `aicoglab-theme`（不变）；**写入取值收窄为 `light`/`dark`**（仅显式点选时写入）；读取兼容 `light`/`dark`/`system`（存量）与非法值/缺失（回退内部 system）；存储不可用时会话内降级，不抛错。

## 5. 模块函数行为契约（site.js 主题 IIFE，内部接口）

非导出模块接口，但行为对测试可见，约定如下（实现不得偏离）：

| 函数 | 输入 | 输出/副作用 | 错误路径 |
|---|---|---|---|
| `getMode()` | 无（读存储/dataset） | `'light'\|'dark'\|'system'`；存储合法值优先，其次 dataset.themeMode 的 light/dark，否则 `'system'` | 存储读取异常 → 吞错走回退（不变） |
| `resolveTheme(mode)` | mode | light/dark 原样返回；system → mql 解析（mql 缺失 → light） | 无抛错（不变） |
| `applyTheme(mode)` | mode | 写 §3 全部属性；按 **resolved** 同步全部 `[data-theme-set]` 的 aria-pressed/is-active | meta 缺失时跳过（不变） |
| `setMode(mode)` | 仅接受 `'light'\|'dark'` | 写存储（try/catch）+ applyTheme | 非法值直接 return；存储写入异常吞错仍 applyTheme |
| mql change 监听 | 系统偏好变化 | 仅 `getMode()==='system'` 时 applyTheme('system') | 兼容 addEventListener/addListener（不变） |

## 6. 校验、鉴权、幂等与版本约定

- **校验**：入口校验即 `setMode` 白名单与 `getMode`/head 脚本的合法值过滤（§5）；无用户输入表单，无其它校验面。
- **鉴权**：N/A——主题偏好为纯客户端本地状态，无服务端接口、无权限边界。
- **幂等**：重复点击同一图标按钮 → 重复写入同值、重应用同主题，无副作用累积（天然幂等）；页面刷新/重访恢复同一状态。
- **版本/兼容**：存储键与取值域向后兼容（存量 `system` 无需迁移，见 data-model §3）；DOM 契约中删除 system 按钮为**有意的 breaking change**（需求本身），无外部消费方依赖该按钮（站点无公开 API/嵌入 SDK）；`data-theme-mode` 取值集合不变，第三方若曾读取该属性不受破坏。
- **回滚**：revert 提交即恢复旧契约；旧代码读取新写入的 `light`/`dark` 值完全兼容（新值域是旧值域子集），无回滚数据风险。
