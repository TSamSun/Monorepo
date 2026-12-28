# FEAT-001 首页元素标注与改动备注

- 记录日期：2026-12-28（2026-12-28 按用户澄清更新）
- 页面：`http://localhost:4321/`（本地 dev，Astro Web 首页）
- 方式：用户使用 OpenCode 内置浏览器选中元素并逐条备注；delivery-lead 原样记录
- 源文件对照：`apps/web/src/pages/index.astro`、`apps/web/src/components/SiteHeader.astro`、`apps/web/src/components/SiteFooter.astro`、`apps/web/src/styles/style-07b.css`、`apps/web/src/styles/style-07b-extra.css`

## 标注清单（8 条有效 + 1 条用户撤回）

| 编号 | 元素（浏览器选中） | 当前文字/内容 | 用户备注（原话/澄清） | 源码位置 |
|---|---|---|---|---|
| A-01 | `header.site-header > div.container.header-inner > div.header-actions > div.theme-switch`（role=group，aria-label「主题切换」） | 按钮文字「亮」「暗」「系统」 | 用月亮、太阳的图标，不用文字；澄清（2026-12-28）：参考主流站的图标切换亮/暗主题，不需要文字，系统项直接去除；移动端一块改 | `apps/web/src/components/SiteHeader.astro` L44–48（桌面）与 L78–85（移动端 `.mobile-theme-switch .theme-switch`）；样式 `style-07b-extra.css` L2095 起 `.theme-switch`、L2124 起 `.mobile-theme-switch` |
| A-02 | `section.hero > div.container.hero-inner > div.hero-topline > span.hero-topline-right` | `INK & CIRCUIT` | 去掉 | `apps/web/src/pages/index.astro` L70 |
| A-03 | `section.hero > div.container.hero-inner > div.hero-topline > span.hero-topline-mid` | `Build. Share. Compound.` | 去掉 | `apps/web/src/pages/index.astro` L69 |
| A-04 | `section.hero > div.container.hero-inner > div.hero-topline > span:nth-of-type(1)` | `AICOGLAB // 个人站` | 去掉 | `apps/web/src/pages/index.astro` L68 |
| A-02～A-04 补充 | `section.hero > div.container.hero-inner > div.hero-topline`（外层容器） | 上边框与留白（`.hero-topline` 样式） | 澄清（2026-12-28）：**不保留**——3 个 span 去掉后，外层 `.hero-topline` 的边框/留白不保留 | `style-07b.css` L150–153；响应式 L613–614 |
| A-05 | `section#products > div.container > div.section-head > p` | 「人文定其方向，技术成其形状。每一件都本地优先，长期维护。」 | 去掉 | `apps/web/src/pages/index.astro`（`section#products` 的 `.section-head > p`） |
| A-06 | `section#about > div.container.about-grid > div.about-statement > p.about-by` | `— AICOGLAB / 站点自述` | 去掉 | `apps/web/src/pages/index.astro` L303 |
| A-07 | `section#about > div.container.about-grid > div.about-copy > dl.about-facts` | `FOCUS 本地优先软件、知识工具、长文写作` / `STACK Astro · Payload · PostgreSQL` / `CONTENT 文章与产品` / `COMMENTS …` | 去掉 | `apps/web/src/pages/index.astro` L313 起 |
| A-08 | `section#about > div.container.about-grid > div.about-newsletter > div.newsletter-meta` | `NO SPAM` `1 / MONTH` `UNSUBSCRIBE ANYTIME` | 去掉 | `apps/web/src/pages/index.astro` L325 |
| ~~A-09~~ | ~~`footer.site-footer > div.container.footer-grid > div.footer-col > p.footer-note`~~ | ~~「Astro + Payload + PostgreSQL。 本地优先，静态优先，不追踪读者。」~~ | **用户撤回（2026-12-28）**：footer-note 在 SiteFooter 里，是全站页脚共用，先不用改了，不要影响所有页面 | `apps/web/src/components/SiteFooter.astro` L56 |

## 用户澄清结论（2026-12-28）

1. `.hero-topline` 外层边框与留白**不保留**（连同 3 个 span 一起去掉）。
2. 主题切换改为**图标按钮**（太阳=亮色、月亮=暗色），**不要文字**；**去除「系统/跟随系统」项**；**桌面端与移动端一并修改**。
3. `footer-note`（全站页脚共用）**不改**，避免影响其它页面；A-09 撤回。

## 仍待 `/req` 确认的观察点（来自源码核对，非用户原话）

- A-01：图标按钮的悬停/选中态、`aria-label`/`title` 文案、移动端 `.mobile-theme-label`「主题」文字是否保留，以及现有 `data-theme-set="system"` 的初始化逻辑（如 `style-07b-extra.css`/脚本可能读取系统偏好）在移除系统项后的处理。
- A-05～A-08：去掉元素后相邻元素的间距/边框/响应式样式是否同步清理（涉及 `style-07b.css`、`style-07b-extra.css` 中 `.about-facts`、`.newsletter-meta`、`.about-by` 等规则）。
- A-02～A-04：`hero-topline` 移除后 `hero-inner`/`hero-grid` 的上方间距是否需调整。
