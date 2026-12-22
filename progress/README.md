# 项目进度看板维护说明

## 文件说明

- **唯一数据源**：`progress/progress-data.json`（包含 milestones、items、risks、decisions、nextSteps）。
- **GitHub 总览**：仓库根目录 `PROGRESS.md`，由生成脚本根据数据生成，可直接在 GitHub 阅读。
- **交互看板**：`progress/index.html`，单文件离线看板；页面只从唯一的 `<script id="progress-data" type="application/json">` 数据块读取数据，静态样式与交互脚本内联、无外部依赖。下载后用浏览器打开即可使用。

## 状态取值

工作项与里程碑的 `status` 只允许以下取值：

| 取值 | 含义 |
|---|---|
| `done` | 已完成 |
| `in_progress` | 进行中 |
| `todo` | 待办 |
| `blocked` | 阻塞 |

优先级取值为 `P0` / `P1` / `P2`。

## 每次任务交付必须更新

1. 在 `progress/progress-data.json` 中更新对应工作项的 `status`、`startedAt` / `completedAt`、`evidence`、`notes`；必要时同步更新里程碑、风险、决策与下一步。
2. 运行生成命令：
   ```bash
   pnpm progress:generate
   ```
3. 运行校验：
   ```bash
   pnpm progress:check
   ```
4. 提交 `progress/progress-data.json` + `PROGRESS.md` + `progress/index.html`（三者保持同步）。

> 不要手改 `PROGRESS.md` 与 `progress/index.html` 中的生成内容；交互看板的数据块由脚本替换。生成脚本在发现数据 JSON 缺少必填字段或 `status` / `priority` 非法时，会指出具体条目并以非零退出码结束。

## 自动同步机制

`.github/workflows/progress.yml` 会在以下时机运行：

- 手动 `workflow_dispatch`；
- 每天北京时间 09:00（UTC 01:00，`0 1 * * *`）；
- push 到 `main` 且变更路径包含 `progress/progress-data.json`、`progress/index.html` 或 `scripts/generate-progress.mjs`。

工作流使用 `permissions: contents: write` 和串行 `concurrency`：运行 `node scripts/generate-progress.mjs` 后，若 `PROGRESS.md` / `progress/index.html` 有差异，则由 `github-actions[bot]` 提交 `chore(progress): refresh dashboard [skip ci]` 并 push；无差异直接成功。

`Build & Deploy` 工作流的 `push` 触发已配置 `paths-ignore`，忽略 `PROGRESS.md`、`progress/**`、`scripts/generate-progress.mjs`、`.github/workflows/progress.yml`，因此进度提交不会触发主站部署。
