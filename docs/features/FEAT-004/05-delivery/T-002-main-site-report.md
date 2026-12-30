# FEAT-004 T-002（主站侧一次性改动）交付报告

- 任务：T-002 主站侧共享 Nginx include 接入（原 T-002 中属于本 Monorepo 的部分；原 T-001 已取消，未触碰 Products 相关代码/迁移/前端/夹具）
- 覆盖 AC：AC-006（子域名 HTTPS 可访问的基础设施前置：共享 Nginx include 挂载与配置；证书/部署由子站新仓库与用户操作完成）
- 日期：2026-12-30
- 分支：`main`（单人模式）
- 依据：`docs/features/FEAT-004/04-handoff/new-repo/docs/DEPLOYMENT.md` §3、`03-design/plan.md` §3.3、`03-design/details.md` §7.3
- 代码提交：`0ad718f` `feat(FEAT-004): add shared nginx include for navalism subdomain [T-002]`

## 1. 变更摘要与文件清单

| 文件 | 类型 | 说明 |
|---|---|---|
| `deploy/docker-compose.yml` | 修改（+3 行） | nginx 服务 `volumes` 追加只读挂载：`/opt/navalism:/opt/navalism:ro`（子站静态产物）与 `/opt/navalism/nginx:/etc/nginx/sites-enabled:ro`（共享 vhost include 目录），附一行中文注释 |
| `deploy/nginx/nginx.conf` | 修改（+3 行） | `http` 块末尾（`www.aicoglab.com` server 块之后、`http` 结束 `}` 之前）追加注释与 `include /etc/nginx/sites-enabled/*.conf;`；主站既有 server/location 未改 |
| `deploy/README.md` | 修改（+54 行） | 末尾新增「12. 子站接入（FEAT-004 / navalism）」：宿主机目录与容器挂载关系、vhost 位置与 include 机制、启用顺序（主站 include 上线 → DNS A 记录 → certbot 复用 `/var/www/aicoglab.com` webroot 签发 → 子站部署安装 vhost（证书存在才安装，先 `nginx -t` 再 reload）→ HTTPS 验证）、回滚/紧急下线、目录为空/不存在时主站不受影响说明 |
| `docs/features/FEAT-004/05-delivery/T-002-main-site-report.md` | 新增 | 本报告 |

未改（越界检查确认）：`apps/cms/src/collections/Products.ts`、`apps/cms/src/migrations/**`、`packages/shared/**`、`apps/web/**`、`tests/**`（含 `tests/fixtures/cms/products.json`）、`.github/**`、`.opencode/**`、`AGENTS.md`、`opencode.jsonc`、`docs/features/FEAT-004/{00-intake,01-research,02-prototype,03-design,04-handoff,STATUS.md}` 及子站交接内容均未改动。工作区中原有的 `AGENTS.md` / `.opencode/agents/lead.md` 修改与其他未跟踪文档属于 lead，未纳入本任务提交。

## 2. 测试说明（纯部署配置改动）

本任务为纯部署配置与文档改动，不涉及生产代码逻辑，无可用 E2E 断言点，未新增自动化测试。验证方式为静态结构检查 + 仓库既有 CI 的 compose 校验（`.github/workflows/ci.yml` 中 `Validate docker compose config`：`POSTGRES_PASSWORD=ci-password docker compose -f deploy/docker-compose.yml config -q`）+ 服务器部署后的运行时验证（见 §5 未验证项）。

## 3. 验证命令与结果

| 命令/检查 | 结果 | 摘要 |
|---|---|---|
| `git diff --check` | 通过（exit 0） | 无空白/冲突标记问题；改动文件均为 LF、无 BOM、末尾换行正常 |
| `git diff --stat -- deploy` | 通过 | `deploy/README.md` +54、`deploy/docker-compose.yml` +3、`deploy/nginx/nginx.conf` +3，无其他改动 |
| Node + 本地 `js-yaml`（`node_modules/.pnpm/js-yaml@4.3.3`）解析 `deploy/docker-compose.yml` | 通过 | YAML 解析成功；`services.nginx.volumes` 含原有 4 项 + 新增 `/opt/navalism:/opt/navalism:ro`、`/opt/navalism/nginx:/etc/nginx/sites-enabled:ro` |
| Node 脚本核对 `deploy/nginx/nginx.conf` 括号平衡与 include 位置 | 通过 | `finalDepth=0`；`http {` 第 10 行；`include /etc/nginx/sites-enabled/*.conf;` 第 193 行（全文 195 行），位于 `www` server 块之后、`http` 结束 `}` 之前 |
| `docker --version` / `docker compose version` | 不可用 | 本机未安装 Docker（命令不存在），无法本地执行 `docker compose -f deploy/docker-compose.yml config` 与 `nginx -t`；由 CI `verify` 的 compose 校验与服务器部署后 `docker compose exec -T nginx nginx -t` 覆盖 |
| `pnpm typecheck` / `pnpm build` / `pnpm test` | 未运行 | 本次未改动任何 TS/前端/测试代码与依赖，按任务要求不需要；由 CI `verify` 照常执行覆盖主站回归 |

## 4. 偏差与超范围说明

- 偏差：无。改动与 `DEPLOYMENT.md` §3、`details.md` §7.3 完全一致（README 小节编号为 §12，内容覆盖 §3.3 要求的目录、证书路径、启用顺序、回滚、空目录安全）。
- 超出方案范围：无。未新增依赖、未改 `.github`、未改 T-001 相关文件。

## 5. 已知限制与未验证项

- 本地无 Docker，`docker compose config` 与 `nginx -t` 未在本机执行；已用 YAML 解析与括号/位置脚本检查替代，实际 compose 校验交由 CI `verify`，容器内 `nginx -t` 待服务器部署时确认。
- 运行时效果（挂载生效、空目录下主站正常、`/opt/navalism/nginx/*.conf` 被加载）需在主站部署上线后按 `deploy/README.md` §12 在服务器验证：`docker compose exec nginx nginx -t`、`https://aicoglab.com/` 与 `/products` 正常。
- 挂载目录 `/opt/navalism`、`/opt/navalism/nginx` 在宿主机不存在时由 Docker 自动创建（root 属主）；子站写入需用户按交接文档创建并 `chown` 给部署用户（Docker 自动创建的空目录不影响主站 include）。

## 6. 风险与回滚

- 风险：`include /etc/nginx/sites-enabled/*.conf;` 在目录为空时通配无匹配，nginx 合法接受，不影响主站；一旦 `/opt/navalism/nginx/` 存在未就绪的 vhost（如证书缺失），会导致 `nginx -t`/reload 失败 — 已由子站部署脚本「证书存在才安装 + 先 `nginx -t` 再 reload」与 README 启用顺序约束缓解。
- 回滚：恢复 `deploy/docker-compose.yml` 与 `deploy/nginx/nginx.conf` 本次 3+3 行改动并重新部署即可；子站单独下线只需移除/重命名 `/opt/navalism/nginx/navalism.conf` → `docker compose exec -T nginx nginx -t` → `nginx -s reload`，主站不受影响。

## 7. 提交、推送与 CI 状态

- 提交：`0ad718f` `feat(FEAT-004): add shared nginx include for navalism subdomain [T-002]`（3 个 deploy 文件，+60 行）
- 推送：`git push origin main` 成功（`7c08a5c..0ad718f`）；未 force push、未切分支/建 PR。
- CI：push 后查询 `gh run list --branch main --limit 4`（不轮询）：
  - `0ad718f`（代码提交）对应 CI run [52728135085](https://github.com/TSamSun/Monorepo/actions/runs/52728135085)：**in_progress**（含 compose 校验 `verify` job）；同提交 `Build & Deploy` run [52728135117](https://github.com/TSamSun/Monorepo/actions/runs/52728135117)：**in_progress**（主站部署将随该 workflow 上线，重启 nginx 使新挂载/`include` 生效）。最终结论待 GitHub Actions 页面查看：<https://github.com/TSamSun/Monorepo/actions/workflows/ci.yml>。
  - 前一次 `7c08a5c` 的 CI run [52708663819](https://github.com/TSamSun/Monorepo/actions/runs/52708663819)：success（基线）。
- 本报告提交：`docs(FEAT-004): add T-002 main-site delivery report [T-002]`（见 `git log`）；仅含文档，按同一 workflow 预期不影响 CI 结论。
