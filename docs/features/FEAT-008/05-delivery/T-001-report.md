# T-001 交付报告：deploy 文档脱敏（移除服务器指纹与存储桶标识）

- 功能 ID：FEAT-008（轻量修复 / `/bug` 流程，来源 `07-changes/CR-001.md`）
- 任务：T-001 按确认方案 A 执行 deploy 文档脱敏并验证
- 日期：2026-12-31
- 执行人：fullstack-dev
- 覆盖验收标准：AC-001、AC-002、AC-003、AC-004（范围限定为本任务授权的 6 个文件；`docs/features/FEAT-004`、`FEAT-005` 历史记录由 lead 另行处理，见「范围说明」）

## 1. 变更摘要与文件清单

只修改了以下 6 个文档/示例文件（无任何功能文件、测试文件改动）：

| 文件 | 改动摘要 |
|---|---|
| `deploy/README.md` | 顶部新增「## 0. 脱敏 / 敏感信息说明（请先阅读）」；`43.143.58.2` → `<SERVER_IP>`；原 `<服务器IP>` / `<SSH用户>` / `<服务器IP或域名>` 统一为 `<SERVER_IP>` / `<SSH_USER>` / `<SERVER_IP或域名>`；全部 `/opt/personal-site` → `<DEPLOY_PATH>`；`COS_BUCKET` 示例值改为 `<COS_BUCKET>`（并说明含 APPID、真实值见服务器 `deploy/.env`）；A 记录说明改为指向 `<SERVER_IP>`；域名 `aicoglab.com` / `www.aicoglab.com` / `navalism.aicoglab.com` 保留 |
| `deploy/github-actions.md` | 顶部新增脱敏说明 blockquote + 总览表改为占位符；`43.143.58.2` → `<SERVER_IP>`、`ubuntu@…` → `<SSH_USER>@<SERVER_IP>`、`ubuntu` 用户引用 → `<SSH_USER>`（含 `chown -R <SSH_USER>:<SSH_USER> <DEPLOY_PATH>`、`/home/<SSH_USER>/.ssh/authorized_keys`、`usermod -aG docker <SSH_USER>`、故障排查表）；`/opt/personal-site` → `<DEPLOY_PATH>`；Secrets 清单/`gh secret set` 示例/流水线示意图/回滚/安全说明同步占位符；COS 桶名与 public base url 改为 `<COS_BUCKET>` / `<COS_REGION>`；关键 `-p 22` 处补「以实际 `DEPLOY_PORT` 为准」提示；保留 `ubuntu-latest`（GitHub runner 镜像名）与域名 |
| `deploy/media.md` | 顶部加 1 行脱敏说明；桶名 `aicoglab-cos-media-1324854453` → `<COS_BUCKET>`，public base url / endpoint 改为 `https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com` / `https://cos.<COS_REGION>.myqcloud.com`；`/opt/personal-site/deploy` → `<DEPLOY_PATH>/deploy`；Secrets 表与 `.env` 示例同步；`ap-nanjing` 以「如 `ap-nanjing`」示例保留 |
| `deploy/.env.example` | `COS_BUCKET` / `COS_PUBLIC_BASE_URL` 示例改为 `<COS_BUCKET>` / `<COS_REGION>` 占位符并保留「含 APPID、真实值见服务器 `deploy/.env`」注释 |
| `README.md`（根） | 生产部署说明中 `/opt/personal-site` → `<DEPLOY_PATH>`（注明示例路径，真实值见 GitHub Secrets `DEPLOY_PATH`） |
| `.env.example`（根） | COS 桶名 / endpoint / public base url 示例改为占位符，注释保留说明 |

新增文件：`docs/features/FEAT-008/05-delivery/T-001-report.md`（本报告）。

### 占位符口径

- `<SERVER_IP>`：服务器公网 IP ↔ GitHub Secrets `DEPLOY_HOST` / `DEPLOY_KNOWN_HOSTS`
- `<SSH_USER>`：SSH 登录用户 ↔ GitHub Secrets `DEPLOY_USER`
- `<DEPLOY_PATH>`：部署目录（示例路径）↔ GitHub Secrets `DEPLOY_PATH`
- `<COS_BUCKET>`：COS 桶名（形如 `<bucket>-<APPID>`，含 APPID）↔ 服务器 `deploy/.env`
- `<COS_REGION>`：COS 地域（如 `ap-nanjing`），供推导 endpoint / public base url
- 保留未改：域名 `aicoglab.com`、`www.aicoglab.com`、`navalism.aicoglab.com`（Q-003）、`/opt/navalism`（子站功能挂载路径，非本次脱敏对象）、`ubuntu-latest`（GitHub runner 镜像名）、Ubuntu 操作系统名。

## 2. 验收标准对应证据

### AC-001（当前文档不再出现真实 IP / SSH 登录示例 / 部署路径 / COS 桶名，改用占位符且步骤可执行）

grep 复核（在以下 6 个文件上执行：`deploy/README.md`、`deploy/github-actions.md`、`deploy/media.md`、`deploy/.env.example`、`README.md`、`.env.example`）：

| 模式 | 命中数 |
|---|---|
| `43\.143\.58\.2` | 0 |
| `/opt/personal-site` | 0 |
| `aicoglab-cos-media-1324854453` | 0 |
| `ubuntu@` | 0 |
| `/home/ubuntu` | 0 |
| `服务器IP`（旧占位符残留） | 0 |
| `SSH用户`（旧占位符残留） | 0 |

域名保留确认（`aicoglab\.com` 命中）：`deploy/README.md` 23 处、`deploy/github-actions.md` 13 处、`deploy/media.md` 2 处、`deploy/.env.example` 2 处、`README.md` 2 处（均为预期保留的域名/证书/回调地址）。

剩余裸 `ubuntu` 字样仅剩：Ubuntu 操作系统名、`ubuntu-latest`（GitHub runner 镜像名）、`Deploy to Ubuntu Server`（job 名称）。

文档可读性抽查（占位符替换后命令成立）：

- `deploy/README.md` §3：替换后 `scp personal-site-m1.tar.gz <SSH_USER>@<SERVER_IP>:/tmp/` → `sudo mkdir -p <DEPLOY_PATH> && sudo chown "$USER":"$USER" <DEPLOY_PATH>` → `tar -xzf /tmp/personal-site-m1.tar.gz -C <DEPLOY_PATH> --strip-components=1` → `cd <DEPLOY_PATH>/deploy`，与 §5/§7/§8/§10/§12 的 `cd <DEPLOY_PATH>/deploy` 一致，路径前后统一。
- `deploy/github-actions.md` §3.3/§3.4/§4.1：`ssh -i "$HOME\.ssh\personal_site_deploy" -p 22 <SSH_USER>@<SERVER_IP> "…"`、`ssh-keyscan -p 22 -H <SERVER_IP>`、`sudo chown -R <SSH_USER>:<SSH_USER> <DEPLOY_PATH>`；替换占位符后与 §5 Secrets 值（`DEPLOY_HOST=<SERVER_IP>`、`DEPLOY_USER=<SSH_USER>`、`DEPLOY_PATH=<DEPLOY_PATH>`、`DEPLOY_PORT=22`）自洽，且 `-p 22` 处已注明以实际 `DEPLOY_PORT` 为准。
- `deploy/media.md` §2/§3：`COS_BUCKET=<COS_BUCKET>`、`COS_PUBLIC_BASE_URL=https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com` 与 `@payloadcms/storage-s3` 虚拟主机风格推导一致（同文已注明 `<bucket>.cos.<region>.myqcloud.com`），`cd <DEPLOY_PATH>/deploy` 可执行。
- 所有占位符在 Markdown 正文中均以反引号包裹，代码块内原样保留，渲染时不会被当作 HTML 标签吞掉。

### AC-002（功能文件零改动；compose 校验通过）

- `git diff --name-only -- deploy/nginx/nginx.conf deploy/deploy.sh deploy/docker-compose.yml .github/workflows/` 输出为空（零改动）。
- `git diff --stat` 仅包含上述 6 个文件（提交 `457cd76`），未触碰其它文件。
- **本机 `docker` CLI 不存在**（`Get-Command docker` 无结果，`C:\Program Files\Docker` 不存在），因此 `POSTGRES_PASSWORD=ci-password docker compose -f deploy/docker-compose.yml config -q` 在本机无法实际执行（非权限拒绝，是环境缺少 Docker）。替代静态核对：`deploy/docker-compose.yml` 零改动 + 用本地 `yaml@2.8.3` 解析成功（services: `postgres,cms,web,nginx`）+ `deploy/.env.example` 仅调整注释行（`docker-compose.yml` 的 env_file/env 引用未变）。该 compose 校验命令由 CI `verify` job 在推送后的 run 中执行（见第 4 节），请以 CI 结果为准。

### AC-003（新增「脱敏 / 敏感信息说明」并给出安全提示）

- `deploy/README.md` 新增 `## 0. 脱敏 / 敏感信息说明（请先阅读）`：逐项说明 `<SERVER_IP>`、`<SSH_USER>`、`<DEPLOY_PATH>`、`<COS_BUCKET>`、`<COS_REGION>` 的真实值来源（GitHub Secrets `DEPLOY_HOST` / `DEPLOY_USER` / `DEPLOY_PATH` / `DEPLOY_PORT` / `DEPLOY_KNOWN_HOSTS` 与服务器 `deploy/.env`，权限 600）；明确「仓库不写入真实主机 IP、SSH 用户、部署路径、COS 桶名（含 APPID）」；安全提示写明「服务器 IP 可通过公网 DNS 解析域名得到，安全不依赖隐藏 IP，依赖服务器侧 SSH 加固（仅密钥登录、禁用密码登录、fail2ban / 防火墙限制来源、部署密钥最小权限、`.env` 不入库）」。
- `deploy/github-actions.md` 顶部加脱敏说明 blockquote（1 段，含 Secrets 来源与安全提示，并链接 `README.md` 第 0 节）；`deploy/media.md` 顶部加 1 行脱敏说明。

### AC-004（不重写历史、不 force push；报告记录、遗留事实与加固清单）

- 未重写历史、未 force push，仅 `git push origin main` 的普通快进推送（`e6abca1..457cd76`）。
- 本报告的改动清单、校验命令与结果、提交哈希、推送与 CI 状态见第 1–4 节；遗留事实与服务器加固清单见第 5 节。
- 范围说明：按 lead 分派，`docs/features/FEAT-004`、`docs/features/FEAT-005` 历史记录中的 IP/路径/用户名由 lead 另行处理（不在 fullstack-dev 权限内），本任务未修改这两个目录。工作区中观察到 `docs/features/FEAT-004/05-delivery/T-002-main-site-report.md` 已有其他改动（非本次改动），未被本任务暂存或提交。

## 3. 测试与自查

本次为纯文档/示例文本脱敏，无新增或修改自动化测试文件（原因为纯文档改动，不改变运行时行为）；验证方式为 grep 复核、`git diff` 范围核对、compose 静态校验与文档可读性抽查。

| 命令 | 结果 |
|---|---|
| `Select-String` grep 6 个文件：`43\.143\.58\.2`、`/opt/personal-site`、`aicoglab-cos-media-1324854453`、`ubuntu@`、`/home/ubuntu`、`服务器IP`、`SSH用户` | 全部 0 命中（见 AC-001 表格） |
| `git diff --stat -- deploy/nginx/nginx.conf deploy/deploy.sh deploy/docker-compose.yml .github/workflows/` | 空输出（零改动） |
| `git diff --cached --name-only`（提交前） | 仅 `.env.example`、`README.md`、`deploy/.env.example`、`deploy/README.md`、`deploy/github-actions.md`、`deploy/media.md` 6 个文件 |
| `POSTGRES_PASSWORD=ci-password docker compose -f deploy/docker-compose.yml config -q` | **未执行成功**：本机无 `docker` 命令（环境缺少 Docker，非权限拒绝）；替代：yaml 解析 `deploy/docker-compose.yml` 成功（services: postgres,cms,web,nginx）；文件本身零改动；由 CI `verify` job 执行该命令 |
| 文档可读性抽查（占位符替换后命令成立） | 通过（见 AC-001 下方条目） |
| `pnpm typecheck` / `pnpm build` / `pnpm test` | 未运行：本次改动仅 `.md` 与 `.env.example` 注释文本，无 TS/源码/测试改动，不涉及类型、构建与 E2E 行为；由 CI 按路径过滤决定是否运行（`.env.example` 不在文档白名单内，CI 可能保守运行 E2E，见第 4 节） |

## 4. 提交、推送与 CI

- 代码/文档提交：`457cd76` — `docs(FEAT-008): redact server fingerprints from deploy docs [T-001]`
- 报告提交：`f7c77c6` — `docs(FEAT-008): add T-001 delivery report [T-001]`
- 推送：`git push origin main` 成功（`e6abca1..457cd76`，随后 `457cd76..f7c77c6`，均为普通快进，非 force push）；推送时远端提示 Dependabot 漏洞提醒（既有状态，与本任务无关）
- CI（推送 `457cd76` 后单次查询 `gh run list --branch main --workflow ci.yml --limit 3` 与 `gh run list --branch main --limit 3`）：
  - CI run [#52940317566](https://github.com/TSamSun/Monorepo/actions/runs/52940317566) — 状态 `in_progress`（对应 `457cd76`，未等待完成；最终结论请查看该链接）
  - Build & Deploy run [#52940317779](https://github.com/TSamSun/Monorepo/actions/runs/52940317779) — 状态 `pending`（`deploy.yml` 在 push `main` 时触发，属于仓库既有自动部署行为，非本任务改动导致）
  - 同时看到此前提交的 CI run 仍在 `in_progress`（#52938537997），并有旧 run 被 concurrency 取消（#52939323751）；本次改动因 `.env.example` 不在文档白名单内，按 FEAT-007 配置可能触发 `verify`（含 compose 配置校验）与 `admin-e2e`，实际以 run 链接为准，未轮询等待。
- 报告提交 `f7c77c6` 推送后的 CI run 在本次单次查询时尚未出现在列表中（队列/并发处理中）；未轮询等待（遵守「不本地轮询 CI」），可在 GitHub Actions 页面查看：<https://github.com/TSamSun/Monorepo/actions>。

## 5. 剩余风险与服务器加固清单（由用户自行执行）

### 仍可经历史与 DNS 查询的事实

- 本仓库为 public，**git 历史提交中仍包含真实 IP `43.143.58.2`、SSH 用户 `ubuntu`、部署路径 `/opt/personal-site`、COS 桶名**；只脱敏当前文件无法「隐藏服务器」，要彻底撤回只能重写历史并 force push（代理禁止，且会改变所有提交哈希、使仓库内大量哈希/CI 链接引用失效），需用户自行决定与执行。
- 服务器 IP 本身可通过公网 DNS 查询 `aicoglab.com` / `www.aicoglab.com` 的 A 记录直接得到，隐藏 IP 不是有效防线。
- `deploy/nginx/nginx.conf`、`deploy/docker-compose.yml`、`deploy/deploy.sh`、`.github/workflows/deploy.yml` 含域名 `aicoglab.com`、证书路径 `/etc/letsencrypt/live/aicoglab.com/...`、`/var/www/aicoglab.com`、`/opt/navalism` 等功能性内容，为功能必需未脱敏。

### 服务器侧加固清单（建议用户逐项核实/执行）

1. sshd：`PasswordAuthentication no`、`PermitRootLogin no`、`PubkeyAuthentication yes`，仅部署公钥 `DEPLOY_SSH_KEY` 对应公钥可登录（检查 `/home/<user>/.ssh/authorized_keys` 无多余旧公钥）。
2. 防火墙/安全组：仅放行 22 / 80 / 443；22 端口尽量限制来源（GitHub runner 为动态 IP 时可参考 `https://api.github.com/meta` 或评估改端口/自建 runner）；服务器 UFW 与云防火墙规则一致。
3. 安装/启用 `fail2ban` 保护 SSH（`sshd` jail）。
4. 部署密钥最小权限：私钥仅存本机与 GitHub Secrets；如曾外泄则轮换密钥并从 `authorized_keys` 移除旧公钥。
5. 确认服务器 `deploy/.env` 权限 600、未入库；核查 GitHub Secrets 与服务器 `.env` 中无多余旧密钥/临时 key，必要时轮换 COS 子账号密钥。
6. 可选：云厂商更换公网 IP（旧 IP 彻底失效），同步更新 DNS、`DEPLOY_HOST`、`DEPLOY_KNOWN_HOSTS`。
7. 可选（用户自行）：用 `git filter-repo` 等工具重写历史中的 IP/用户/路径/桶名后 force push（代理不执行；公开后可能已被抓取，效果不保证，默认不推荐）。

## 6. 偏差、已知限制与后续建议

- 偏差：
  - `deploy/README.md` 原有中文占位符 `<服务器IP>`、`<SSH用户>`、`<服务器IP或域名>` 按任务口径统一为 `<SERVER_IP>`、`<SSH_USER>`、`<SERVER_IP或域名>`，以免新旧占位符并存；`<服务器IP或域名>` 处占位符语义为「IP 或域名」。
  - 额外在 `deploy/media.md` 顶部加了 1 行脱敏说明（与 `deploy/github-actions.md` 顶部提示一致，便于单独阅读该文档）。
  - COS 桶名/地域相关示例统一使用 `<COS_BUCKET>` / `<COS_REGION>`，`ap-nanjing` 仅作为示例值保留在说明文字中（地域不属于本次脱敏对象）。
  - 子站宿主目录 `/opt/navalism` 未改（不在任务脱敏清单，且为 `deploy/docker-compose.yml` 挂载的功能路径）。
- 超出方案范围：无（未新增接口/数据模型/页面/权限/依赖；未触碰任何功能文件或 `.github/**`）。
- 已知限制：本机无 Docker，`docker compose config -q` 未在本地实际运行，需以 CI `verify` 结果为准；本次为文档改动，无自动化测试新增（人工验证见 AC-001 抽查）。
- 后续建议：lead 完成 `docs/features/FEAT-004`、`FEAT-005` 历史记录脱敏（Q-002）后，可在全仓再跑一次 grep 复核；用户按第 5 节清单完成服务器 SSH 加固；CI 最终结论以 run 链接为准。
