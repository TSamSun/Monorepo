# unslop-anything chart · FEAT-003 后台改版原型

> 项目永久上下文（替代仓库根 `.unslop-anything/`，按本仓库流程约定存放于 `02-prototype/unslop/`）。
> 后续对本原型的任何 UI 调整先读本文件，勿重复标记已接受例外。

- 平台：web（后台管理原型）；技术：纯静态 HTML/CSS/JS，无框架、无构建，`file://` 离线打开。
- 产物：`prototypes/FEAT-003/`（index.html + styles.css + data.js + app.js + views.js）。
- 定位：FEAT-003 阶段 1 设计意向稿（aicoglab.com/admin，Payload 3.93 后台改版），不是营销站，也不是生产页面。
- 首要任务：单人内容 desk —— 写/发布文章、补素材 alt、配置 AI/图库供应商；高频键盘操作。

## 品牌 / 设计决策（用户已确认，不得改动）

- 品牌青绿 Teal 主色 `#0f766e`（点缀 `#14b8a6`），微绿底灰中性阶（Q-003「品牌青绿轻改」）。
- 沿用 Payload 布局骨架：侧栏 + 顶栏 + 内容区；侧栏 **5 分组**（概览/内容/素材/配置/系统）+ 原型专属「设计与规划」分组 —— 用户已认可。
- 分期边界：第一期做 token/导航/Dashboard/列表编辑基础；媒体库与供应商深化在第二期（AC-006/007 口径）—— 用户已认可。
- Signature：页题前 8px 品牌方块（`.page-title::before`），全站唯一常规装饰件。
- 工作台密度：正文 14px；顶栏 52px；侧栏 248px；内容宽 1180px；圆角 3/5/8/12（无胶囊）；面板扁平 1px 边框；阴影只给浮层（`--shadow-pop/--shadow-modal`）。

## 已接受例外（勿再标记）

- `.dirty-dot`：脏状态 7px 圆点，CSS 内注释 `unslop-anything-ignore status-dot`，有文字「有未保存更改」备份。
- 媒体缩略图/上传示例的 CSS 渐变占位（离线不引远程图，页面已标注占位）。
- 沉浸写作深色覆盖层与右下角「原型工具（非设计范围）」深色面板：演示用途，均已显式标注。
- `data-ac="AC-xxx"` 标注与「示意」文案标注：验收映射与真实性要求，保留。
- `--fs-3xl` 预留层级未在页面使用：Token 视图如实标注「预留」。

## 禁区

- AC-001～AC-010 定义与 `data-ac` 映射；导航分组结构；与真实集合对齐的校验规则/状态机（AiProviders beforeChange、slug 正则、唯一默认等）。
- 离线自包含约束（无 CDN/在线字体/远程图片）；可访问性设施（skip-link、焦点管理、`aria-*`、`prefers-reduced-motion`）。

## 检测器

- 命令：`node .opencode/skills/unslop-anything/scripts/detect.js prototypes/FEAT-003 --platform web --json`
- 记录：返工前基线 15 findings；返工后 0；2026-12-29 viewTokens 同步后复跑仍 0（filesScanned 5）。
- 未验证项：浏览器渲染实测/截图、`record.js --check`（详见 design-notes.md §8.8）。
