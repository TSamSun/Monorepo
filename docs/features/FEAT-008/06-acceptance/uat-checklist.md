# FEAT-008 用户验收清单（UAT）：deploy 文档脱敏

- 功能 ID：FEAT-008（`/bug` 轻量修复，来源 `07-changes/CR-001.md`，方案 A）
- 交付版本：`main` 最新（关键提交 `457cd76` 6 文件脱敏、`f7c77c6`/`93c8e32` 报告、`f72dc6d` 报告自身去字面值）
- 验收人：用户（由你本人执行并填写「实际结果 / 结论」；lead 不代填）
- 环境：GitHub 网页 `https://github.com/TSamSun/Monorepo`（已 public）+ 本地仓库 `D:\Monorepo`

## AC → UAT 对照

| UAT | 覆盖 AC | 检查内容 | 前置条件 | 操作步骤 | 预期结果 | 实际结果 | 结论 | 备注 |
|---|---|---|---|---|---|---|---|---|
| UAT-001 | AC-001 | 6 个文件不再出现真实 IP、SSH 用户、部署路径、COS 桶名 | 本地仓库（或 GitHub 代码搜索） | 1) 在 GitHub 仓库搜索框分别搜索 `43.143.58.2`、`/opt/personal-site`、`aicoglab-cos-media-1324854453`、`ubuntu@`（或本地对 `deploy/README.md`、`deploy/github-actions.md`、`deploy/media.md`、`deploy/.env.example`、`README.md`、`.env.example` 做 grep）；2) 打开 `deploy/README.md`、`deploy/github-actions.md`，确认使用 `<SERVER_IP>`、`<SSH_USER>`、`<DEPLOY_PATH>`、`<COS_BUCKET>` 占位符且步骤可读可执行；3) 确认域名 `aicoglab.com` 仍保留（预期） | 上述真实值在这些文件中 0 命中（注：GitHub 搜索若命中**历史提交**属预期，见 UAT-004）；占位符与步骤清晰；域名保留 |  | 通过 / 不通过 / 阻塞 | 仓库公开历史仍含真实值（已记录，不改写） |
| UAT-002 | AC-002 | 功能文件零改动；compose 校验通过 | 能访问 Actions 页面 | 1) 本地查看 `git show --stat 457cd76`：仅 6 个文档/示例文件；`git diff 457cd76~1 457cd76 -- deploy/nginx/nginx.conf deploy/deploy.sh deploy/docker-compose.yml .github/workflows/` 为空；2) 打开 CI run `https://github.com/TSamSun/Monorepo/actions/runs/52940317566`（`457cd76` 触发），查看 `Typecheck & Build` job 中 `Validate docker compose config` 步骤结果 | 功能文件未改；compose 配置校验通过（以该 run 结论为准；若该 run 失败请如实记录） |  | 通过 / 不通过 / 阻塞 | 本机无 docker，compose 校验由 CI 覆盖 |
| UAT-003 | AC-003 | 新增「脱敏 / 敏感信息说明」与安全提示 | 本地仓库 | 打开 `deploy/README.md` 顶部「## 0. 脱敏 / 敏感信息说明（请先阅读）」与 `deploy/github-actions.md` 顶部说明：应写明真实主机 IP / SSH 用户 / 部署路径 / COS 桶名不写入仓库（真实值见 GitHub Secrets 与服务器 `deploy/.env`），并提示 IP 可由 DNS 公开查询、安全依赖 SSH 加固（仅密钥、禁密码、fail2ban/防火墙） | 说明与安全提示存在且内容正确 |  | 通过 / 不通过 / 阻塞 |  |
| UAT-004 | AC-004 | 未重写历史/未 force push；历史记录已脱敏；报告含残余事实与加固清单 | 本地仓库 | 1) 打开 `docs/features/FEAT-008/05-delivery/T-001-report.md` §5：确认列出「git 历史仍含真实值、DNS 可查 IP」与服务器加固清单；2) 本地对 `docs/features/FEAT-004`、`docs/features/FEAT-005` grep `43.143.58.2|/opt/personal-site|/opt/navalism|ubuntu@|lhins-|aicoglab-cos-media-1324854453`（如这些目录已提交到仓库则同样检查）：应为 0 命中或仅占位符；3) 在 GitHub 仓库提交历史中确认无 force push 改写（提交连续、旧提交哈希仍在） | 历史未被改写；历史记录文档已替换为占位符且结论不变；报告含残余事实与加固清单 |  | 通过 / 不通过 / 阻塞 | 真实 IP 仍可通过 DNS 查询（`aicoglab.com` A 记录），属公开信息 |
| UAT-005 | AC-003 补充（加固执行，由用户自行操作） | 服务器侧 SSH 加固 | 能登录服务器 | 按报告 §5 清单核实：`PasswordAuthentication no`、`PermitRootLogin no`、仅部署公钥可登录；防火墙仅放行 22/80/443；启用 fail2ban；`deploy/.env` 权限 600 且未入库；可选更换公网 IP | 加固项完成（或记录哪些未做） |  | 通过 / 不通过 / 阻塞 | 可选但推荐；不阻塞文档脱敏验收 |

## 冒烟 / 回归项

- **冒烟-1**：`https://aicoglab.com/`、`https://aicoglab.com/admin` 正常（本次未改功能文件，不应受影响）。
- **冒烟-2**：按脱敏后的 `deploy/github-actions.md` 流程阅读，替换占位符后 SSH/上传/部署命令语义仍成立（抽查 1–2 条命令即可）。
- **探索性检查建议**：在 GitHub 仓库「Code」搜索里搜 `43.143.58.2`，应只出现在历史提交（如 GitHub 搜索显式返回 commits）而不出现在当前树；如需彻底清除需自行重写历史（不推荐）。

## 验收结论（由用户填写）

- 总体结论（通过 / 有条件通过 / 不通过）：通过（用户对话确认「FEAT-008 验收通过」，lead 按用户指示代录）
- 未关闭问题：无
- 验收日期：2026-12-31
- 验收人：用户
