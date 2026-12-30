# unslop visit · 2026-12-29 · FEAT-003 原型返工（treat，收尾）

- 范围：`prototypes/FEAT-003/`（登录页、Dashboard、列表/编辑外壳、供应商、Token 视图）。
- 主任务：写/发布文章、补 alt、配置供应商（单人 desk，键盘优先）。
- 前序会话完成 `treat` 主体（诊断 15 findings → 返工 → 0）；本次为中断后收尾：
  1. `views.js` viewTokens 数值与 `styles.css :root` 全量同步（字号 26/22/19/16/14/13/12、行高 1.55、圆角 sm 3px 标签、中性态徽标色 #eef2f0/#dbe4e0、映射表 `--r-lg: 8px`；「页面大标题（登录 Hero）」样张删除，改为按实际用途标注，3xl 如实标「预留」）。
  2. 清除徽标死 `dot` 标记（views.js statusRow、app.js 顶栏只读徽标）。
  3. 修复 Dashboard `#/posts?status=draft` 深链路由解析（否则与规格承诺的「直达带筛选列表」不符）。
  4. 文档同步：design-notes.md（token 表、登录/Dashboard 取舍、§8 返工记录）、interaction-spec.md（登录/仪表盘/供应商/Token 视图）、flow.md（§2/§3.2/§3.3 Dashboard 路径）。
- 检测器：`node .opencode/skills/unslop-anything/scripts/detect.js prototypes/FEAT-003 --platform web --json` → `{filesScanned:5, findings:[]}`（收尾改动后复跑）。
- 未检查项（Not checked）：浏览器渲染/截图（Playwright 不可用于 file://，无启动服务权限）、`record.js --check`（无 wiring.json 基线，权限仅检测器命令）、性能（未剖析，静态审查）。
- 结论：0 findings；视觉判断以用户浏览器打开为准。详情见 `../../design-notes.md` §8。
