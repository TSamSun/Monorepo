# FEAT-008 状态

- 功能标题：deploy 文档脱敏：移除仓库中的服务器指纹与存储桶标识（轻量变更工作区）
- 类型：变更 / 轻量修复（`/bug` 流程，跳过原型与方案阶段）
- 创建日期：2026-12-31
- 当前阶段：已完成（验收通过，收尾中）
- 当前建议命令：无（已关单）

## 阶段与确认

| 阶段 | 命令 | 负责代理 | 状态 | 确认人 / 日期 / 方式 | 主要产物 | 备注 |
|---|---|---|---|---|---|---|
| 0 修复方案确认 | `/bug` | lead | approved | 用户 / 2026-12-31 / 对话确认（「按推荐方案」） | `07-changes/CR-001.md` | Q-001 方案 A 当前文档脱敏（+加固清单由用户执行）；Q-002 含 docs/features 历史记录一并替换；Q-003 保留域名；Q-004 认可 AC-001～AC-004 |
| 1 原型（按需） | `/proto` | prototype-designer | waived | — | — | 仅文档脱敏，无 UI/接口变化 |
| 2 开发方案 | `/design` | architect | waived | — | — | 轻量修复走 CR-001 修复方案 |
| 3 开发与测试 | `/build` | fullstack-dev | in_progress | — | 文档、`05-delivery/T-001-report.md`、main 提交 | 无用户门禁；2026-12-31 已派发 T-001 |
| 4 用户验收与收尾 | `/accept` | lead + 用户 | approved | 用户 / 2026-12-31 / 对话确认（「FEAT-008 验收通过」） | `06-acceptance/uat-checklist.md`、`signoff.md` | 用户自己执行验收，不得代签；UAT-001～UAT-005 覆盖 AC-001～AC-004（+加固执行）；签收单由 lead 按用户指示代录 |

状态取值：`pending`（未开始）、`awaiting_user`（待用户确认）、`approved`（用户确认通过）、`changes_requested`（需返工）、`waived`（用户明确豁免或按需跳过，需备注原因）。

## 任务

| 任务 | 状态 | 报告 | 覆盖 AC | 提交 | 推送 | CI | 备注 |
|---|---|---|---|---|---|---|---|
| T-001 按确认方案执行 deploy 文档脱敏并验证 | done | `05-delivery/T-001-report.md` | AC-001～AC-004 | `457cd76`（deploy 6 文件）、`f7c77c6`（报告）、`93c8e32`（报告回填）、`f72dc6d`（报告自身去字面值） | 已推送 `main` | CI run `52940317566`（457cd76）查询时 in_progress（含 verify 的 compose 校验）；Build & Deploy run `52940317779` pending；报告提交因 `docs/**` 不触发 CI | 6 文件脱敏：`deploy/README.md`、`deploy/github-actions.md`、`deploy/media.md`、`deploy/.env.example`、根 `README.md`、根 `.env.example`（IP/SSH 用户/部署路径/桶名→占位符，新增脱敏说明与 SSH 加固提示；域名保留；`/opt/navalism` 保留）；lead 已完成 `docs/features/FEAT-004/**`、`FEAT-005/STATUS.md`、FEAT-008 文档自身脱敏（未追踪文件）；`docker compose config -q` 本机无 docker 未跑（由 CI verify 覆盖）；报告自身字面值已由 fullstack-dev 脱敏（`f72dc6d`，grep 0 命中） |

## 待确认问题（已确认，无阻塞）

- Q-001：**方案 A 当前文档脱敏已确认**（2026-12-31 对话确认「按推荐方案」）；不改历史、不 force push；服务器加固清单写入报告由用户自行执行。
- Q-002：**一并替换 `docs/features/FEAT-004`、`FEAT-005` 历史记录**中引用的 IP/路径/用户（不改结论）。
- Q-003：**保留域名 `aicoglab.com`**。
- Q-004：**认可 AC-001～AC-004**。

## 当前风险 / 阻塞

- **IP 已公开且可由 DNS 查询**（`aicoglab.com` A 记录）；历史提交中同样存在，只脱敏当前文件无法「隐藏服务器」。真正防护依赖服务器侧 SSH 加固（仅密钥、禁密码、fail2ban/防火墙）。
- 历史重写需用户自行执行（代理禁止 force push），且会改变全部提交哈希、使仓库内大量哈希/CI 链接引用失效。
- 功能文件（`nginx.conf`、`deploy.sh`、`docker-compose.yml`、`deploy.yml`）含域名且为功能必需，不脱敏。

## 收尾记录（验收通过后填写）

- 验收结论：通过（用户 / 2026-12-31 / 对话确认，原话「FEAT-008 验收通过」）；阶段 4 = approved。
- 交付摘要：FEAT-008 CR-001 方案 A 落地——`deploy/README.md`、`deploy/github-actions.md`、`deploy/media.md`、`deploy/.env.example`、根 `README.md`、根 `.env.example` 6 文件脱敏（真实 IP→`<SERVER_IP>`、SSH 用户→`<SSH_USER>`、部署路径→`<DEPLOY_PATH>`、COS 桶名→`<COS_BUCKET>`，域名保留），新增「脱敏 / 敏感信息说明」与 SSH 加固提示；`docs/features/FEAT-004/**`、`FEAT-005/STATUS.md` 历史记录与 FEAT-008 文档自身同步脱敏；功能文件（`nginx.conf`、`deploy.sh`、`docker-compose.yml`、`.github/**`）零改动。提交：`457cd76`、`f7c77c6`、`93c8e32`、`f72dc6d`。
- 遗留事项 / 后续建议：git 历史与公网 DNS 仍可查真实 IP（未重写历史、未 force push，属预期）；服务器侧 SSH 加固清单（报告 §5：仅密钥、禁密码、fail2ban/防火墙、密钥最小权限、`.env` 权限 600、可选更换 IP）由用户自行执行；`Dependabot Updates` 自动 workflow failure 非本次范围。

## 事件日志

- 2026-12-31：lead 历史扫描确认无真实凭据进入 git 历史，但 deploy 文档含真实公网 IP、SSH 用户、部署路径与 COS 桶名；用户要求处理。创建 FEAT-008 轻量工作区与 `07-changes/CR-001.md`（现状、关键事实、方案 A/B/C、AC-001～AC-004、T-001）。状态：修复方案确认 = awaiting_user，以输入框卡片等待用户确认。
- 2026-12-31：用户回复「按推荐方案」：Q-001 方案 A 当前文档脱敏（+加固清单由用户执行）、Q-002 含 docs/features 历史记录一并替换、Q-003 保留域名、Q-004 认可 AC。修复方案确认 = approved（用户 / 对话确认）；派发 fullstack-dev 实施 T-001（deploy 文档 6 文件脱敏 + 报告），lead 同步脱敏 docs/features 历史记录与 FEAT-008 文档自身中的真实值。本文件与 CR 中的真实值已替换为占位符（`<SERVER_IP>`、`<DEPLOY_PATH>`、`<COS_BUCKET>`）。
- 2026-12-31：fullstack-dev 完成 T-001 并推送（`457cd76`、`f7c77c6`、`93c8e32`）；lead 校验 `05-delivery/T-001-report.md` 与全仓 grep：6 个文件 0 命中（仅报告自身 §5 残留真实值，已续派同一会话脱敏并推送）；`docs/features/FEAT-004/**`、`FEAT-005/STATUS.md`、FEAT-008 文档已由 lead 脱敏。T-001 = done；阶段 4 待用户 `/accept FEAT-008`。
- 2026-12-31：用户执行 `/accept FEAT-008`；lead 起草 `06-acceptance/uat-checklist.md`（UAT-001～UAT-005，覆盖 AC-001～AC-004 + 服务器加固可选执行，实际结果/结论留空）与 `signoff.md`（未预填通过）；阶段 4 = awaiting_user，等待用户执行验收并回复通过/不通过。
- 2026-12-31：用户回复「FEAT-008 验收通过」；阶段 4 用户验收 = approved（确认人：用户 / 2026-12-31 / 对话确认）；`signoff.md` 按用户指示代录通过并注明；写入收尾记录；收尾文档提交由 fullstack-dev 完成。工作项关闭。残余事实：git 历史与 DNS 仍可查 IP；服务器加固清单见报告 §5，由用户自行执行。
