# GitHub Actions 自动部署接入指南（TSamSun/Monorepo → 43.143.58.2）

本文档按当前已确认的信息编写，可照步骤执行：

| 项目 | 当前值 |
|---|---|
| GitHub 仓库 | `https://github.com/TSamSun/Monorepo`（空仓库，尚未推送） |
| 服务器 | 腾讯云轻量应用服务器，Ubuntu，已安装 Docker |
| 公网 IP | `43.143.58.2` |
| SSH 用户 / 端口 | `ubuntu` / `22` |
| 部署目录 | `/opt/personal-site` |
| 对外访问地址 | `http://43.143.58.2` |
| 镜像前缀（自动生成） | `ghcr.io/tsamsun/monorepo/cms`、`ghcr.io/tsamsun/monorepo/web` |

> 安全约束：本文档不包含任何真实私钥或密码。部署私钥只保存在你的本机并粘贴到 GitHub Secrets；数据库密码与 Payload 密钥用下文命令生成后直接写入 GitHub Secrets，不要写进仓库或文档。

## 1. 流水线方案

采用 **GHCR 构建镜像 + runner 拉取后通过 SSH 流式导入服务器**（服务器无需直接访问 GHCR）：

```text
push main / v* 标签 / 手动触发
        │
        ▼
[build-images]（ubuntu-latest）
  ├─ 构建 apps/cms → ghcr.io/tsamsun/monorepo/cms:<完整SHA> + :latest
  └─ 构建 apps/web → ghcr.io/tsamsun/monorepo/web:<完整SHA> + :latest
        │
        ▼
[deploy]（ubuntu-latest，environment: production，串行执行）
  ├─ 用 DEPLOY_SSH_KEY 以 ubuntu 登录 43.143.58.2
  ├─ tar over SSH 上传 docker-compose.yml、deploy.sh、.env.example、nginx/nginx.conf 到 /opt/personal-site/deploy
  ├─ 首次部署：若服务器无 deploy/.env，用 Secrets 生成（权限 600）；已有则保留不覆盖
  ├─ 在 runner 用当次运行的 GITHUB_TOKEN 登录 ghcr.io 并 docker pull 两个镜像（无需额外 PAT）
  ├─ 通过 SSH 流式导入服务器：docker save | gzip -1 | ssh deploy-target "docker load"
  └─ 执行 CMS_IMAGE=... WEB_IMAGE=... ./deploy.sh --no-pull
       （不拉取不构建 → docker compose up -d --no-build → 5 项健康检查）
```

- 服务器不需要 clone 仓库、不需要安装 Node/pnpm、也不需要直接访问 `ghcr.io`；只需要 Docker、SSH 和目录写权限。
- 触发方式：push 到 `main`、push `v*` 标签，或 GitHub Actions 页面手动 `Run workflow`。
- 回滚：手动触发并填写旧提交完整 SHA 作为 `image_tag`，跳过构建直接部署旧镜像（旧镜像由 runner 拉取并传输到服务器）。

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

### 3.2 把公钥追加到服务器 ubuntu 用户

PowerShell（首次连接会提示确认主机指纹，输入 `yes`；若提示 ubuntu 密码则输入一次）：

```powershell
$pub = (Get-Content "$HOME\.ssh\personal_site_deploy.pub" -Raw).Trim()
$pub | ssh ubuntu@43.143.58.2 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

也可以在 Git Bash / WSL 中执行：

```bash
ssh-copy-id -i ~/.ssh/personal_site_deploy.pub ubuntu@43.143.58.2
```

或登录服务器后手动把 `.pub` 内容追加到 `/home/ubuntu/.ssh/authorized_keys`（确保 `~/.ssh` 为 700、`authorized_keys` 为 600）。

### 3.3 验证密钥登录与 Docker 权限

```powershell
ssh -i "$HOME\.ssh\personal_site_deploy" -p 22 ubuntu@43.143.58.2 "hostname && docker info --format '{{.ServerVersion}}' && groups"
```

预期输出：服务器主机名、Docker 版本号、`groups` 中包含 `docker`。  
如果仍然提示输入密码，说明公钥未正确写入 `authorized_keys`；如果提示 `permission denied ... docker.sock`，按第 4.1 节把 `ubuntu` 加入 `docker` 组。

### 3.4 固定服务器主机指纹（推荐）

```powershell
ssh-keyscan -p 22 -H 43.143.58.2
```

把完整输出保存为 GitHub Secret `DEPLOY_KNOWN_HOSTS`。不配置时工作流会临时执行 `ssh-keyscan`，安全性略低；服务器重装后需重新生成。

## 4. 服务器侧准备

### 4.1 目录创建与权限

```bash
ssh ubuntu@43.143.58.2

sudo mkdir -p /opt/personal-site
sudo chown -R ubuntu:ubuntu /opt/personal-site
ls -ld /opt/personal-site

# 验证 Docker 可用（无需 sudo）
docker info --format '{{.ServerVersion}}'
groups | grep docker
```

若 `docker info` 报权限错误：

```bash
sudo usermod -aG docker ubuntu
# 退出 SSH 重新登录使组权限生效
exit
ssh -i "$HOME\.ssh\personal_site_deploy" ubuntu@43.143.58.2 "docker info >/dev/null && echo 'Docker 可用'"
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
| TCP 80 | `0.0.0.0/0` | Nginx HTTP 入口 |
| TCP 443 | `0.0.0.0/0` | HTTPS 预留 |

不要放行 `3000`、`4321`、`5432`；Compose 只把 nginx 的 80 端口映射到宿主机。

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
- 推荐做法：轻量防火墙对 22 端口放行 `0.0.0.0/0`，同时服务器 sshd 仅允许密钥登录（`PasswordAuthentication no`）、使用非 root 的 `ubuntu` 用户，必要时启用 fail2ban。若希望限制来源，可参考 GitHub 公布的 `actions` IP 段（`https://api.github.com/meta`），但网段较多且会变化，维护成本高；也可改用自建 runner 或堡垒机。
- 首次部署后可在服务器查看 SSH 日志确认连接来源：`sudo journalctl -u ssh -n 50`。
- 不需要把 GitHub 的 IP 写进 `authorized_keys`，认证由 `DEPLOY_SSH_KEY` 完成。
- 仓库设置了 `environment: production`；默认仓库 Secrets 即可用。若在环境上开启了审批，部署作业会等待批准后执行。

## 5. Secrets 清单与建议值

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加（仓库级 Secrets 即可）：

| Secret | 建议值 / 获取方式 |
|---|---|
| `DEPLOY_HOST` | `43.143.58.2` |
| `DEPLOY_USER` | `ubuntu` |
| `DEPLOY_SSH_KEY` | 本机 `~/.ssh/personal_site_deploy` 私钥完整内容（含 BEGIN/END 行），只粘贴到 Secrets |
| `DEPLOY_PATH` | `/opt/personal-site` |
| `DEPLOY_PORT` | `22`（可选，默认 22） |
| `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan -p 22 -H 43.143.58.2` 的完整输出（可选但推荐） |
| `SITE_URL` | `http://43.143.58.2` |
| `POSTGRES_PASSWORD` | 用下方命令生成 32 位十六进制随机串 |
| `PAYLOAD_SECRET` | 用下方命令生成 64 位十六进制随机串 |
| `HTTP_PORT` | `80`（可选） |
| `POSTGRES_DB` | `site`（可选） |
| `POSTGRES_USER` | `site`（可选） |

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

> 生成的密码只保存在终端变量/密码管理器中，不要写入仓库、脚本或文档。首次部署后 `.env` 会保留在服务器，后续流水线不会覆盖；请妥善保存，若之后仅修改 GitHub Secret 不会同步到已有 `.env`。

### 5.2 配置方式

GitHub 网页：**Settings → Secrets and variables → Actions → New repository secret**，逐项粘贴。  
或使用 `gh` CLI（PowerShell）：

```powershell
gh secret set DEPLOY_HOST --body "43.143.58.2"
gh secret set DEPLOY_USER --body "ubuntu"
gh secret set DEPLOY_PORT --body "22"
gh secret set DEPLOY_PATH --body "/opt/personal-site"
Get-Content "$HOME\.ssh\personal_site_deploy" -Raw | gh secret set DEPLOY_SSH_KEY
ssh-keyscan -p 22 -H 43.143.58.2 | gh secret set DEPLOY_KNOWN_HOSTS
gh secret set SITE_URL --body "http://43.143.58.2"
gh secret set POSTGRES_PASSWORD --body $pgPassword
gh secret set PAYLOAD_SECRET --body $payloadSecret

# 可选
gh secret set HTTP_PORT --body "80"
gh secret set POSTGRES_DB --body "site"
gh secret set POSTGRES_USER --body "site"
```

## 6. 首次触发与验证

1. 按第 2.2 节执行 `git push -u origin main`，或在 GitHub **Actions → Build & Deploy → Run workflow** 手动触发（`image_tag` 留空）。
2. 首次运行：
   - `Build & Push Images (GHCR)` 构建并推送 `ghcr.io/tsamsun/monorepo/cms:<SHA>`、`/web:<SHA>`；
   - `Deploy to Ubuntu Server` 上传部署文件、生成 `/opt/personal-site/deploy/.env`（600），在 runner 拉取镜像后通过 SSH 流式导入服务器，执行 `./deploy.sh --no-pull` 并完成健康检查。
3. 在服务器验证：

```bash
ssh -i "$HOME\.ssh\personal_site_deploy" ubuntu@43.143.58.2

cd /opt/personal-site/deploy
ls -la .env          # 应为 -rw-------，权限 600
docker compose ps    # postgres healthy，其余 running
docker compose images
curl -s http://127.0.0.1/healthz     # {"ok":true,"service":"web"}
curl -s http://127.0.0.1/api/health  # {"ok":true,"service":"cms"}
curl -I http://127.0.0.1/admin
sudo ss -ltnp | grep -E ':(80|443|3000|4321|5432)\b'
```

4. 浏览器验证：
   - `http://43.143.58.2/`：首页正常，点击「运行检测」应显示 Astro Web 与 Payload CMS 均「正常」；
   - `http://43.143.58.2/admin`：首次访问引导创建管理员，创建后进入 Dashboard；
   - `http://43.143.58.2/blog`：SSR 占位页；
   - `http://43.143.58.2/api/health` 返回 JSON。
5. 安全确认：`3000`、`4321`、`5432` 未在公网监听；`deploy/.env` 未进入 Git 仓库。

## 7. 回滚

镜像以完整提交 SHA 为标签，回滚不需要重新构建：

1. 本地查看历史提交：

```powershell
git log --format="%H %s" -n 10
```

2. GitHub **Actions → Build & Deploy → Run workflow**：分支选 `main`，`image_tag` 填要回滚到的完整 40 位 SHA，运行后 `build-images` 跳过，`deploy` 由 runner 拉取旧镜像、传输到服务器并重启、做健康检查。
3. 或登录服务器手动回滚（旧镜像需已在服务器或服务器可访问 GHCR）：

```bash
cd /opt/personal-site/deploy
CMS_IMAGE='ghcr.io/tsamsun/monorepo/cms:<旧SHA>' \
WEB_IMAGE='ghcr.io/tsamsun/monorepo/web:<旧SHA>' \
./deploy.sh --pull
```

注意：回滚只切换应用镜像，不会自动回滚数据库迁移；M1 仅初始迁移，后续迁移需保持向后兼容或手动处理。

## 8. 常见失败排查

| 现象 | 排查与处理 |
|---|---|
| 部署作业报「缺少 GitHub Secrets」 | 按第 5 节补齐；Secret 名称区分大小写 |
| `ssh: connect to host 43.143.58.2 port 22: Connection timed out` | 轻量控制台防火墙未放行 22，或 22 仅放行了本机 IP 导致 GitHub runner 被拒；检查防火墙规则、`sudo ss -ltnp \| grep :22`、`sudo journalctl -u ssh -n 50` |
| `Permission denied (publickey)` | 公钥未写入 `/home/ubuntu/.ssh/authorized_keys` 或权限不对（`~/.ssh` 700、`authorized_keys` 600、属主 ubuntu）；先用第 3.3 节命令本地自测 |
| `Host key verification failed` | 服务器重装或 IP 变化；重新执行 `ssh-keyscan -p 22 -H 43.143.58.2` 更新 `DEPLOY_KNOWN_HOSTS` |
| `permission denied while trying to connect to the Docker daemon socket` | `ubuntu` 未加入 `docker` 组或会话未刷新；`sudo usermod -aG docker ubuntu` 后重新登录，确认 `groups` 含 `docker` |
| 构建作业推送 GHCR 报 `denied` / `permission_denied` | 检查仓库 Settings → Actions → General → Workflow permissions 是否允许写权限；确认工作流 `packages: write` 未被组织策略限制 |
| 部署作业在 `Pull images on runner` 拉取 GHCR 超时 / `EOF` | 属 GitHub runner 侧网络问题，重跑失败作业即可（无需重新构建）；若持续失败检查 GHCR 包是否存在、`GITHUB_TOKEN` 的 `packages: read` 权限 |
| `Transfer images to server` 超时或 SSH 断开 | 镜像传输较大，依赖 runner→服务器带宽；确认服务器入站正常、磁盘充足（`df -h`），必要时重跑失败作业。若长期慢，见第 9 节离线导入方案 |
| `deploy.sh` 健康检查超时 | 登录服务器执行 `cd /opt/personal-site/deploy && docker compose logs --tail=200 cms web nginx`；检查 80 端口是否被占用、内存是否足够、`.env` 值是否合法；首次启动需等待迁移与 Next.js 就绪 |
| `Bind for 0.0.0.0:80 failed: port is already allocated` | 宿主机已有服务占用 80；`sudo ss -ltnp \| grep :80` 找到并停止，或修改 `HTTP_PORT` 后重跑 |
| 修改 GitHub Secret 后不生效 | 流水线只在服务器没有 `.env` 时生成；登录服务器编辑 `/opt/personal-site/deploy/.env` 后重新触发部署（或 `./deploy.sh --no-pull`） |
| Windows 推送后 `deploy.sh` 报 `\r` 错误 | 确认已包含 `.gitattributes` 且 `git config core.autocrlf false`；工作流也会 `chmod +x`，如仍异常检查文件换行 |
| `environment: production` 部署一直等待 | 仓库为该环境启用了必需审批；在 Actions 页面批准，或移除环境的 protection rules |

## 9. 镜像传输慢或失败时的备选方案

当前流水线由 GitHub runner 拉取 GHCR 镜像，再通过 SSH 流式导入服务器，**服务器本身不需要直接访问 `ghcr.io`**（此前国内服务器直接 `docker compose pull` 极慢的问题已由此规避）。如果 runner 到服务器的传输仍慢或中断，可参考以下方案：

### 方案 A：应急离线导入镜像（推荐）

在能访问 GHCR 的机器上导出镜像（镜像前缀为 `ghcr.io/tsamsun/monorepo`，标签为提交完整 SHA）：

```bash
docker pull ghcr.io/tsamsun/monorepo/cms:<SHA>
docker pull ghcr.io/tsamsun/monorepo/web:<SHA>
docker save ghcr.io/tsamsun/monorepo/cms:<SHA> ghcr.io/tsamsun/monorepo/web:<SHA> \
  | gzip -1 > site-images-<SHA>.tar.gz
scp site-images-<SHA>.tar.gz ubuntu@43.143.58.2:/tmp/
```

在服务器导入并启动（不拉取、不构建）：

```bash
gunzip -c /tmp/site-images-<SHA>.tar.gz | docker load
cd /opt/personal-site/deploy
CMS_IMAGE='ghcr.io/tsamsun/monorepo/cms:<SHA>' \
WEB_IMAGE='ghcr.io/tsamsun/monorepo/web:<SHA>' \
./deploy.sh --no-pull
curl -fsS http://127.0.0.1/healthz && curl -fsS http://127.0.0.1/api/health
```

注意：首次部署还需要 `postgres:17-alpine` 与 `nginx:1.27-alpine` 基础镜像（当前服务器已拉取）；若换新机且 Docker Hub 也受限，提前 `docker pull` 后 `docker save`/`load` 导入。

### 方案 B：给服务器 Docker 配置代理（仅当希望服务器直接拉取时）

需要一台腾讯云服务器可访问的 HTTP/HTTPS 代理（需符合网络与合规要求）：

```bash
sudo mkdir -p /etc/systemd/system/docker.service.d
sudo tee /etc/systemd/system/docker.service.d/http-proxy.conf >/dev/null <<'EOF'
[Service]
Environment="HTTP_PROXY=http://<代理地址>:<端口>"
Environment="HTTPS_PROXY=http://<代理地址>:<端口>"
Environment="NO_PROXY=localhost,127.0.0.1"
EOF
sudo systemctl daemon-reload
sudo systemctl restart docker
curl -I --max-time 10 https://ghcr.io/v2/
```

说明：重启 Docker 会短暂停止容器；配置后也可手动在服务器执行 `./deploy.sh --pull`。代理同时可加速拉取 Docker Hub 基础镜像。

### 方案 C：使用腾讯云 TCR 作为长期国内镜像源

1. 在腾讯云容器镜像服务 TCR 创建命名空间（如 `personal-site`）与镜像仓库 `cms`、`web`，获取 registry 地址与访问凭证；
2. 在能访问 GHCR 的机器（或后续在 CI 中增加同步步骤）把镜像转推到 TCR：

```bash
docker login <TCR_REGISTRY> -u <TCR_USERNAME>
docker pull ghcr.io/tsamsun/monorepo/cms:<SHA>
docker tag ghcr.io/tsamsun/monorepo/cms:<SHA> <TCR_REGISTRY>/personal-site/cms:<SHA>
docker push <TCR_REGISTRY>/personal-site/cms:<SHA>
# web 同理
```

3. 在服务器登录 TCR 并部署：

```bash
docker login <TCR_REGISTRY> -u <TCR_USERNAME>
cd /opt/personal-site/deploy
CMS_IMAGE='<TCR_REGISTRY>/personal-site/cms:<SHA>' \
WEB_IMAGE='<TCR_REGISTRY>/personal-site/web:<SHA>' \
./deploy.sh --pull
```

4. 若希望完全自动化，可在 `.github/workflows/deploy.yml` 中增加可选 Secrets（`TCR_REGISTRY`、`TCR_NAMESPACE`、`TCR_USERNAME`、`TCR_PASSWORD`）与镜像同步步骤；当前流水线默认只推送 GHCR。使用腾讯云同地域内网地址可显著提升拉取速度。

## 10. 安全说明

- 本仓库不包含、也不会生成真实私钥或密码；部署私钥仅保存在你本机，只粘贴到 GitHub Secrets。
- `.env` 只存在于服务器 `/opt/personal-site/deploy/.env`（权限 600），不进入 Git、不随源码包分发。
- 流水线使用当次运行的内置 `GITHUB_TOKEN`；服务器不再保存 GHCR 登录态（镜像由 runner 拉取后通过 SSH 导入）。
- 建议为 `main` 开启分支保护，并为 `production` 环境按需开启部署审批。
