# GitHub Actions 自动部署接入指南（TSamSun/Monorepo → `<SERVER_IP>`）

> 脱敏说明：本文以 `<SERVER_IP>`、`<SSH_USER>`、`<DEPLOY_PATH>`、`<COS_BUCKET>`、`<COS_REGION>` 作为占位符，仓库不写入真实主机 IP、SSH 用户、部署路径与 COS 桶名；真实值见 GitHub Secrets（`DEPLOY_HOST` / `DEPLOY_USER` / `DEPLOY_PATH` / `DEPLOY_PORT` / `DEPLOY_KNOWN_HOSTS`）与服务器 `deploy/.env`。服务器 IP 可通过公网 DNS 解析域名得到，安全依赖服务器侧 SSH 加固（详见 [README.md](./README.md) 第 0 节「脱敏 / 敏感信息说明」）。

本文档按当前已确认的信息编写，可照步骤执行（执行前先把占位符替换为实际值）：

| 项目 | 当前值 |
|---|---|
| GitHub 仓库 | `https://github.com/TSamSun/Monorepo`（空仓库，尚未推送） |
| 服务器 | 腾讯云轻量应用服务器，Ubuntu，已安装 Docker |
| 公网 IP | `<SERVER_IP>`（真实值见 GitHub Secret `DEPLOY_HOST`） |
| SSH 用户 / 端口 | `<SSH_USER>` / `22`（端口以实际 `DEPLOY_PORT` 为准） |
| 部署目录 | `<DEPLOY_PATH>`（示例路径，真实值见 GitHub Secret `DEPLOY_PATH`） |
| 域名 | `aicoglab.com`、`www.aicoglab.com`（A 记录指向 `<SERVER_IP>`） |
| 对外访问地址 | `https://aicoglab.com` |
| 部署方式 | GitHub Actions 上传源码 → 服务器本地 Docker Compose 构建并启动 |

> 安全约束：本文档不包含任何真实私钥或密码。部署私钥只保存在你的本机并粘贴到 GitHub Secrets；数据库密码与 Payload 密钥用下文命令生成后直接写入 GitHub Secrets，不要写进仓库或文档。

## 1. 流水线方案

采用 **源码包上传服务器 + 服务器本地 Docker Compose 构建部署**：

```text
push main / v* 标签 / 手动触发（可填 git_ref 回滚）
        │
        ▼
[Deploy to Ubuntu Server]（ubuntu-latest，environment: production，串行执行）
  ├─ 用 DEPLOY_SSH_KEY 以 <SSH_USER> 登录 <SERVER_IP>
  ├─ git archive 源码（约 130 KB，不含 .git / node_modules / .env）
  │    | ssh deploy-target "tar -xzf - -C <DEPLOY_PATH>"
  ├─ 首次部署：若服务器无 deploy/.env，用 Secrets 生成（权限 600）；已有则保留不覆盖
  └─ 执行 cd <DEPLOY_PATH>/deploy && ./deploy.sh
       （docker compose up -d --build → 5 项健康检查）
```

- 服务器不需要 clone 仓库、不需要安装 Node/pnpm（构建在容器内完成）、不需要访问 GHCR；只需要 Docker、SSH 和目录写权限。
- 采用服务器本地构建的原因：实测该腾讯云服务器直连 GHCR 约 60 KB/s、GitHub runner 直传镜像约 15 KB/s，而上传源码仅约 130 KB 且国内访问 Docker Hub 镜像源正常；服务器构建首次约 5～8 分钟，后续有 Docker 层缓存会更快。
- 触发方式：push 到 `main`、push `v*` 标签，或 GitHub Actions 页面手动 `Run workflow`。
- 回滚：手动触发并填写旧提交完整 SHA 作为 `git_ref`，工作流会 checkout 该提交并重新上传源码、在服务器构建部署。

## 2. 源码包结构与 Windows PowerShell 首次推送

### 2.1 源码包结构

当前源码包 `personal-site-m1.tar.gz`（位于工作区 `/workspace`）：

- 顶层目录：`personal-site/`
- 包含：`apps/`、`packages/`、`deploy/`、`scripts/`、`.github/workflows/`、`.gitattributes`、`.gitignore`、`.env.example`、`README.md`、`pnpm-lock.yaml` 等；
- **不包含 `.git/`**（由 `git archive` 打包，无历史记录），也不包含 `node_modules/`、`.pgdata/`、`dist/`、`.next/`、`.astro/`、`.env`；
- 解压后需要执行 `git init`、首次提交、设置 remote 再推送；`.gitattributes` 已统一文本文件为 LF，避免 Windows 换行符破坏 shell 脚本。

### 2.2 Windows PowerShell 命令（解压 → 首次提交 → 推送）

将 `personal-site-m1.tar.gz` 下载到本机后，打开 PowerShell 执行（按实际路径调整）：

```powershell
# 1) 准备目录并解压（Windows 10/11 自带 tar；也可用 7-Zip 解压）
New-Item -ItemType Directory -Force C:\dev | Out-Null
Set-Location C:\dev
# 假设源码包已放在 C:\dev\personal-site-m1.tar.gz
tar -xzf .\personal-site-m1.tar.gz
Set-Location .\personal-site

# 确认顶层结构：应看到 apps、deploy、packages、.github 等，且没有 .git
Get-ChildItem -Force

# 2) 初始化仓库并首次提交
git init -b main
git config core.autocrlf false
git config user.name "<你的 GitHub 用户名>"
git config user.email "<你的 GitHub 邮箱>"
git add -A
git status --short
git commit -m "chore: 初始化个人站 M1 骨架"

# 3) 设置远端并推送
git remote add origin https://github.com/TSamSun/Monorepo.git
git remote -v
git push -u origin main
```

说明：

- 若本机已全局配置 `user.name` / `user.email`，可跳过两行 `git config`。
- HTTPS 推送需要 GitHub 身份验证：Git for Windows 自带 Git Credential Manager 会弹出浏览器登录；也可用 GitHub Personal Access Token 作为密码，或先执行 `gh auth login`。
- 若你的 GitHub 账号已配置 SSH key，也可用 SSH 地址：`git remote add origin git@github.com:TSamSun/Monorepo.git`（这是你个人账号的 GitHub 认证，与第 3 步的服务器部署密钥无关）。
- 推送 `main` 会自动触发首次部署；建议先完成第 3～5 步（密钥、服务器、Secrets）再推送。若先推送导致 `deploy` 作业失败，配置完成后在 Actions 页面 **Re-run failed jobs** 或手动 `Run workflow` 即可。
- Windows 不保留 Unix 可执行位，`deploy.sh` 在 Windows 上提交后可能为 `100644`；工作流上传后会自动执行 `chmod +x`，不影响部署。

## 3. 生成部署密钥并添加到服务器

部署密钥用于 **GitHub Actions runner → 服务器** 的 SSH 登录。  
不要把这里的公钥添加到 GitHub 仓库的 Deploy Keys（那是给服务器拉 GitHub 代码用的，方向相反）。

### 3.1 本机生成 ed25519 密钥（Windows PowerShell）

```powershell
ssh-keygen -t ed25519 -C "github-actions-deploy" -f "$HOME\.ssh\personal_site_deploy"
# 提示 Enter passphrase 时直接回车两次（空口令，供 Actions 无人值守使用）
Get-Content "$HOME\.ssh\personal_site_deploy.pub"
```

生成文件：

- `%USERPROFILE%\.ssh\personal_site_deploy`：**私钥**，只粘贴到 GitHub Secret `DEPLOY_SSH_KEY`；
- `%USERPROFILE%\.ssh\personal_site_deploy.pub`：公钥，下一步添加到服务器。

### 3.2 把公钥追加到服务器 `<SSH_USER>` 用户

PowerShell（首次连接会提示确认主机指纹，输入 `yes`；若提示 `<SSH_USER>` 密码则输入一次；SSH 端口以实际 `DEPLOY_PORT` 为准）：

```powershell
$pub = (Get-Content "$HOME\.ssh\personal_site_deploy.pub" -Raw).Trim()
$pub | ssh <SSH_USER>@<SERVER_IP> "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

也可以在 Git Bash / WSL 中执行：

```bash
ssh-copy-id -i ~/.ssh/personal_site_deploy.pub <SSH_USER>@<SERVER_IP>
```

或登录服务器后手动把 `.pub` 内容追加到 `/home/<SSH_USER>/.ssh/authorized_keys`（确保 `~/.ssh` 为 700、`authorized_keys` 为 600）。

### 3.3 验证密钥登录与 Docker 权限

```powershell
ssh -i "$HOME\.ssh\personal_site_deploy" -p 22 <SSH_USER>@<SERVER_IP> "hostname && docker info --format '{{.ServerVersion}}' && groups"
```

预期输出：服务器主机名、Docker 版本号、`groups` 中包含 `docker`。  
如果仍然提示输入密码，说明公钥未正确写入 `authorized_keys`；如果提示 `permission denied ... docker.sock`，按第 4.1 节把 `<SSH_USER>` 加入 `docker` 组。  
`-p 22` 为默认端口示例，若修改过 SSH 端口请以实际 `DEPLOY_PORT` 为准。

### 3.4 固定服务器主机指纹（推荐）

```powershell
ssh-keyscan -p 22 -H <SERVER_IP>
```

（`-p 22` 以实际 `DEPLOY_PORT` 为准。）把完整输出保存为 GitHub Secret `DEPLOY_KNOWN_HOSTS`。不配置时工作流会临时执行 `ssh-keyscan`，安全性略低；服务器重装后需重新生成。

## 4. 服务器侧准备

### 4.1 目录创建与权限

```bash
ssh <SSH_USER>@<SERVER_IP>

sudo mkdir -p <DEPLOY_PATH>
sudo chown -R <SSH_USER>:<SSH_USER> <DEPLOY_PATH>
ls -ld <DEPLOY_PATH>

# 验证 Docker 可用（无需 sudo）
docker info --format '{{.ServerVersion}}'
groups | grep docker
```

若 `docker info` 报权限错误：

```bash
sudo usermod -aG docker <SSH_USER>
# 退出 SSH 重新登录使组权限生效
exit
ssh -i "$HOME\.ssh\personal_site_deploy" <SSH_USER>@<SERVER_IP> "docker info >/dev/null && echo 'Docker 可用'"
```

检查 80 端口是否被占用（轻量服务器镜像可能自带 nginx/apache）：

```bash
sudo ss -ltnp | grep -E ':(80|443)\b' || echo '80/443 空闲'
```

若已被占用，停止对应服务（如 `sudo systemctl disable --now nginx`）或调整 `HTTP_PORT`。

### 4.2 安全组 / 防火墙（只放 22 / 80 / 443）

**腾讯云轻量应用服务器控制台 → 防火墙**添加入站规则：

| 协议/端口 | 来源 | 用途 |
|---|---|---|
| TCP 22 | `0.0.0.0/0`（见下方 GitHub Actions 说明） | SSH 运维与 Actions 部署 |
| TCP 80 | `0.0.0.0/0` | Nginx HTTP 入口（ACME 验证 + 301 跳转 HTTPS） |
| TCP 443 | `0.0.0.0/0` | Nginx HTTPS 入口（已启用） |

不要放行 `3000`、`4321`、`5432`；Compose 只把 nginx 的 80/443 端口映射到宿主机。

服务器 UFW（若启用）：

```bash
sudo ufw status
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

> 先 `allow OpenSSH` 再 `enable`，避免把自己锁在外面。Docker 发布的端口会绕过 UFW，因此**腾讯云防火墙是主要边界**，不要给 `cms`、`web`、`postgres` 添加 `ports`。

### 4.3 GitHub Actions runner 访问 SSH 的注意事项

- GitHub 托管 runner（`ubuntu-latest`）使用**动态公网 IP**，无法只放行你本机的固定 IP。若把 22 端口来源限制为家庭/办公 IP，`deploy` 作业会连接超时。
- 推荐做法：轻量防火墙对 22 端口放行 `0.0.0.0/0`，同时服务器 sshd 仅允许密钥登录（`PasswordAuthentication no`）、使用非 root 的 `<SSH_USER>` 用户，必要时启用 fail2ban。若希望限制来源，可参考 GitHub 公布的 `actions` IP 段（`https://api.github.com/meta`），但网段较多且会变化，维护成本高；也可改用自建 runner 或堡垒机。
- 首次部署后可在服务器查看 SSH 日志确认连接来源：`sudo journalctl -u ssh -n 50`。
- 不需要把 GitHub 的 IP 写进 `authorized_keys`，认证由 `DEPLOY_SSH_KEY` 完成。
- 仓库设置了 `environment: production`；默认仓库 Secrets 即可用。若在环境上开启了审批，部署作业会等待批准后执行。

## 5. Secrets 清单与建议值

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加（仓库级 Secrets 即可）：

| Secret | 建议值 / 获取方式 |
|---|---|
| `DEPLOY_HOST` | `<SERVER_IP>`（真实服务器公网 IP，不写入仓库） |
| `DEPLOY_USER` | `<SSH_USER>`（真实 SSH 登录用户，不写入仓库） |
| `DEPLOY_SSH_KEY` | 本机 `~/.ssh/personal_site_deploy` 私钥完整内容（含 BEGIN/END 行），只粘贴到 Secrets |
| `DEPLOY_PATH` | `<DEPLOY_PATH>`（示例路径，按实际部署目录填写，不写入仓库） |
| `DEPLOY_PORT` | `22`（可选，默认 22） |
| `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan -p 22 -H <SERVER_IP>` 的完整输出（可选但推荐；`-p 22` 以实际 `DEPLOY_PORT` 为准） |
| `SITE_URL` | `https://aicoglab.com` |
| `POSTGRES_PASSWORD` | 用下方命令生成 32 位十六进制随机串 |
| `PAYLOAD_SECRET` | 用下方命令生成 64 位十六进制随机串 |
| `HTTP_PORT` | `80`（可选） |
| `POSTGRES_DB` | `site`（可选） |
| `POSTGRES_USER` | `site`（可选） |
| `COS_SECRET_ID` / `COS_SECRET_KEY` | 腾讯云 COS 密钥（可选；仅首次生成服务器 `.env` 时写入，详见 [media.md](./media.md)） |
| `COS_BUCKET` / `COS_REGION` | `<COS_BUCKET>` / `<COS_REGION>`（如 `ap-nanjing`；桶名含 APPID，真实值见服务器 `deploy/.env`，可选） |
| `COS_ENDPOINT` / `COS_PUBLIC_BASE_URL` | `https://cos.<COS_REGION>.myqcloud.com` / `https://<COS_BUCKET>.cos.<COS_REGION>.myqcloud.com`（可选） |
| `PEXELS_API_KEY` / `UNSPLASH_ACCESS_KEY` / `PIXABAY_API_KEY` | 免费图库 API Key（可选） |
| `AI_TEXT_BASE_URL` / `AI_TEXT_API_KEY` / `AI_TEXT_MODEL` | AI 文本元数据生成（OpenAI-compatible；可选；仅首次生成服务器 `.env` 时写入，已有服务器直接编辑 `<DEPLOY_PATH>/deploy/.env` 后重启 `cms`） |
| `NAPKIN_API_KEY` | Napkin AI 配图（可选；仅服务端读取；仅首次生成服务器 `.env` 时写入，已有服务器直接编辑 `<DEPLOY_PATH>/deploy/.env` 后重启 `cms`） |

`GITHUB_TOKEN` 由 GitHub 自动提供，无需配置。

### 5.1 生成密码 / 密钥（不落盘）

PowerShell（Windows PowerShell 5.1 / PowerShell 7 均可用）：

```powershell
function New-HexSecret([int]$ByteCount) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] $ByteCount
  $rng.GetBytes($bytes)
  return (($bytes | ForEach-Object { $_.ToString('x2') }) -join '')
}

$pgPassword = New-HexSecret 16     # 32 位十六进制 → POSTGRES_PASSWORD
$payloadSecret = New-HexSecret 32  # 64 位十六进制 → PAYLOAD_SECRET
```

服务器 / Linux / Git Bash 也可用：

```bash
openssl rand -hex 16   # POSTGRES_PASSWORD
openssl rand -hex 32   # PAYLOAD_SECRET
```

> 生成的密码只保存在终端变量/密码管理器中，不要写入仓库、脚本或文档。首次部署后 `.env` 会保留在服务器，后续流水线不会覆盖；请妥善保存，若之后仅修改 GitHub Secret 不会同步到已有 `.env`。媒体库 `COS_*`、图库 key、AI 文本 `AI_TEXT_*` 等变量同理：已有服务器请先备份 `<DEPLOY_PATH>/deploy/.env`（权限 600），直接编辑该文件后重启 `cms` 容器。

### 5.2 配置方式

GitHub 网页：**Settings → Secrets and variables → Actions → New repository secret**，逐项粘贴。  
或使用 `gh` CLI（PowerShell）：

```powershell
# 先把 <SERVER_IP> / <SSH_USER> / <DEPLOY_PATH> 替换为真实值再执行
gh secret set DEPLOY_HOST --body "<SERVER_IP>"
gh secret set DEPLOY_USER --body "<SSH_USER>"
gh secret set DEPLOY_PORT --body "22"
gh secret set DEPLOY_PATH --body "<DEPLOY_PATH>"
Get-Content "$HOME\.ssh\personal_site_deploy" -Raw | gh secret set DEPLOY_SSH_KEY
ssh-keyscan -p 22 -H <SERVER_IP> | gh secret set DEPLOY_KNOWN_HOSTS
gh secret set SITE_URL --body "https://aicoglab.com"
gh secret set POSTGRES_PASSWORD --body $pgPassword
gh secret set PAYLOAD_SECRET --body $payloadSecret

# 可选
gh secret set HTTP_PORT --body "80"
gh secret set POSTGRES_DB --body "site"
gh secret set POSTGRES_USER --body "site"
```

## 6. 首次触发与验证

1. 按第 2.2 节执行 `git push -u origin main`，或在 GitHub **Actions → Build & Deploy → Run workflow** 手动触发（`git_ref` 留空）。
2. 首次运行（单个 `Deploy to Ubuntu Server` 作业）：
   - checkout 触发提交，通过 SSH 用 `git archive` 上传源码到 `<DEPLOY_PATH>`（约 130 KB）；
   - 首次部署生成 `<DEPLOY_PATH>/deploy/.env`（600），已有则保留；
   - 在服务器执行 `./deploy.sh`，由 Docker Compose 构建 `cms`、`web` 镜像并启动，完成 5 项健康检查；首次构建约 5～8 分钟，后续有 Docker 层缓存会更快。
3. 在服务器验证：

```bash
ssh -i "$HOME\.ssh\personal_site_deploy" <SSH_USER>@<SERVER_IP>

cd <DEPLOY_PATH>/deploy
ls -la .env          # 应为 -rw-------，权限 600
docker compose ps    # postgres healthy，其余 running
docker compose images
curl -fsS --resolve aicoglab.com:443:127.0.0.1 https://aicoglab.com/healthz     # {"ok":true,"service":"web"}
curl -fsS --resolve aicoglab.com:443:127.0.0.1 https://aicoglab.com/api/health  # {"ok":true,"service":"cms"}
curl -I --resolve aicoglab.com:443:127.0.0.1 https://aicoglab.com/admin
curl -I http://aicoglab.com/   # 301 → https://aicoglab.com/
sudo ss -ltnp | grep -E ':(80|443|3000|4321|5432)\b'
```

4. 浏览器验证：
   - `https://aicoglab.com/`：首页正常，点击「运行检测」应显示 Astro Web 与 Payload CMS 均「正常」；
   - `https://aicoglab.com/admin`：后台登录 / 创建管理员；
   - `https://aicoglab.com/blog`：SSR 占位页；
   - `https://aicoglab.com/api/health` 返回 JSON；
   - `http://aicoglab.com/` 与 `http://www.aicoglab.com/` 应 301 跳转到 `https://aicoglab.com/`。
5. 安全确认：`3000`、`4321`、`5432` 未在公网监听；`deploy/.env` 未进入 Git 仓库；HTTPS 证书与续期说明见 [README.md](./README.md) 第 9 节。

## 7. 回滚

服务器按源码构建，回滚即部署旧提交的源码：

1. 本地查看历史提交：

```powershell
git log --format="%H %s" -n 10
```

2. GitHub **Actions → Build & Deploy → Run workflow**：分支选 `main`，`git_ref` 填要回滚到的完整 40 位 SHA（或标签/分支名）。工作流会 checkout 该提交、上传旧源码到服务器并重新构建、启动、做健康检查。
3. 手动回滚：在服务器 `<DEPLOY_PATH>` 解压旧版本源码包后执行：

```bash
cd <DEPLOY_PATH>/deploy
./deploy.sh
```

注意：回滚只切换应用源码，不会自动回滚数据库迁移；M1 仅初始迁移，后续迁移需保持向后兼容或手动处理。

## 8. 常见失败排查

| 现象 | 排查与处理 |
|---|---|
| 部署作业报「缺少 GitHub Secrets」 | 按第 5 节补齐；Secret 名称区分大小写 |
| `ssh: connect to host <SERVER_IP> port 22: Connection timed out` | 轻量控制台防火墙未放行 22，或 22 仅放行了本机 IP 导致 GitHub runner 被拒；检查防火墙规则、`sudo ss -ltnp \| grep :22`、`sudo journalctl -u ssh -n 50` |
| `Permission denied (publickey)` | 公钥未写入 `/home/<SSH_USER>/.ssh/authorized_keys` 或权限不对（`~/.ssh` 700、`authorized_keys` 600、属主 `<SSH_USER>`）；先用第 3.3 节命令本地自测 |
| `Host key verification failed` | 服务器重装或 IP 变化；重新执行 `ssh-keyscan -p 22 -H <SERVER_IP>`（`-p` 以实际 `DEPLOY_PORT` 为准）更新 `DEPLOY_KNOWN_HOSTS` |
| `permission denied while trying to connect to the Docker daemon socket` | `<SSH_USER>` 未加入 `docker` 组或会话未刷新；`sudo usermod -aG docker <SSH_USER>` 后重新登录，确认 `groups` 含 `docker` |
| `Upload source to server` 失败 | 确认 `<DEPLOY_PATH>` 存在且属主为 `<SSH_USER>`（`sudo mkdir -p <DEPLOY_PATH> && sudo chown -R <SSH_USER>:<SSH_USER> <DEPLOY_PATH>`）；检查服务器磁盘（`df -h`）与 SSH 连通性 |
| `Build and deploy on server` 构建失败 / 内存不足 | 登录服务器查看 `free -h`、`docker compose logs --tail=200 cms web nginx`、`docker images`；首次构建建议 2C4G 以上并配置 2G swap；Actions 日志会输出 `docker compose up -d --build` 的完整构建日志 |
| 构建时拉取 `node:22-bookworm-slim` 慢或失败 | 检查 `/etc/docker/daemon.json` 的 `registry-mirrors`（当前已配置腾讯云/DaoCloud 镜像源）；可手动 `docker pull node:22-bookworm-slim` 验证 |
| `pnpm install` 依赖下载很慢 | 服务器访问 npmjs 偶发慢；可在 Dockerfile base 阶段设置 `ENV npm_config_registry=https://registry.npmmirror.com` 后重试（见第 9 节） |
| `deploy.sh` 健康检查超时 | 登录服务器执行 `cd <DEPLOY_PATH>/deploy && docker compose logs --tail=200 cms web nginx`；检查 80 端口是否被占用、内存是否足够、`.env` 值是否合法；首次启动需等待迁移与 Next.js 就绪 |
| `Bind for 0.0.0.0:80 failed: port is already allocated` | 宿主机已有服务占用 80；`sudo ss -ltnp \| grep :80` 找到并停止，或修改 `HTTP_PORT` 后重跑 |
| 修改 GitHub Secret 后不生效 | 流水线只在服务器没有 `.env` 时生成；登录服务器编辑 `<DEPLOY_PATH>/deploy/.env` 后重新触发部署（或 `./deploy.sh`） |
| Windows 推送后 `deploy.sh` 报 `\r` 错误 | 确认已包含 `.gitattributes` 且 `git config core.autocrlf false`；工作流也会 `chmod +x`，如仍异常检查文件换行 |
| `environment: production` 部署一直等待 | 仓库为该环境启用了必需审批；在 Actions 页面批准，或移除环境的 protection rules |

## 9. 服务器构建说明与网络优化

### 为什么在服务器构建

- 实测（`<SERVER_IP>`）：服务器直连 GHCR 约 60 KB/s，GitHub runner 直传镜像约 15 KB/s；源码包仅约 130 KB，上传秒级完成；服务器访问国内镜像/软件源可达 100 MB/s 以上。
- 因此流水线采用「上传源码 + 服务器 `./deploy.sh` 构建」：不需要 GHCR 登录、不需要跨境传输镜像，也不需要额外的镜像仓库账号。
- 构建在容器内完成，服务器无需安装 Node/pnpm，只需 Docker 与 Docker Compose。

### 服务器要求与缓存

- 当前服务器：Ubuntu、Docker 29 / Compose 2.40、3.6 GiB 内存 + 1.9 GiB swap、48 GB 可用磁盘，满足构建要求；建议至少 2 核 4 GB 内存并配置 2 GB swap。
- Docker 构建层缓存在服务器本地：`pnpm install` 层仅在 `package.json` / `pnpm-lock.yaml` 变化时重跑，后续部署通常 1～3 分钟；首次约 5～8 分钟。
- 磁盘不足时在服务器执行 `docker system prune -f`（不会删除运行中容器与卷）或 `docker builder prune`。
- 首次构建会拉取 `node:22-bookworm-slim`、`postgres:17-alpine`、`nginx:1.27-alpine`；服务器 `/etc/docker/daemon.json` 已配置 `registry-mirrors`（腾讯云 + DaoCloud），拉取速度正常。

### 可选优化

- 依赖下载慢：可在 `apps/cms/Dockerfile` 与 `apps/web/Dockerfile` 的 `base` 阶段加入 `ENV npm_config_registry=https://registry.npmmirror.com`（如需同时加速 corepack 下载 pnpm，可加 `ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com`），提交后重新部署。
- 若未来改用预构建镜像 / 腾讯云 TCR：`deploy/deploy.sh` 仍保留 `--pull`、`--no-pull` 与 `CMS_IMAGE` / `WEB_IMAGE` 能力，可在服务器导入镜像或配置 TCR 后使用；当前工作流默认使用服务器本地构建，不依赖这些变量。

## 10. 安全说明

- 本仓库不包含、也不会生成真实私钥或密码；部署私钥仅保存在你本机，只粘贴到 GitHub Secrets。
- `.env` 只存在于服务器 `<DEPLOY_PATH>/deploy/.env`（权限 600），不进入 Git、不随源码包分发；工作流上传源码不会覆盖已有 `.env`。
- 流水线只使用仓库 Secrets 中的 SSH 凭据与首次部署配置；不使用 GHCR / `GITHUB_TOKEN` 推送或拉取镜像，服务器不保存镜像仓库登录态。
- 建议为 `main` 开启分支保护，并为 `production` 环境按需开启部署审批。
