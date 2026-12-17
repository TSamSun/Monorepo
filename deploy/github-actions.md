# GitHub Actions 自动部署指南（Ubuntu + Docker）

本文档说明如何把本仓库接入 GitHub，并通过 `.github/workflows/deploy.yml` 自动部署到已安装 Docker 的 Ubuntu 服务器。  
文中 `<owner>`、`<repo>`、`<服务器IP>`、`<SSH用户>` 等均为占位符；**项目不会生成或保存任何真实私钥**，部署密钥由你按第 3 步在本机生成。

## 1. 流水线方案

采用 **GHCR 构建镜像 + SSH 拉取部署**：

```text
push main / v* 标签 / 手动触发
        │
        ▼
[build-images]（ubuntu-latest）
  ├─ 构建 apps/cms 镜像 → ghcr.io/<owner>/<repo>/cms:<完整SHA> + :latest
  └─ 构建 apps/web 镜像 → ghcr.io/<owner>/<repo>/web:<完整SHA> + :latest
        │
        ▼
[deploy]（ubuntu-latest，environment: production，串行执行）
  ├─ 用 DEPLOY_SSH_KEY 连接服务器
  ├─ 通过 tar over SSH 上传 docker-compose.yml、deploy.sh、.env.example、nginx/nginx.conf
  ├─ 首次部署：若服务器无 deploy/.env，则用 Secrets 生成（权限 600）；已有则保留不覆盖
  ├─ 在服务器上用本次运行的 GITHUB_TOKEN 登录 ghcr.io（无需额外 PAT Secret）
  └─ 执行 CMS_IMAGE=... WEB_IMAGE=... ./deploy.sh --pull
       （docker compose pull → up -d --no-build → 健康检查）
```

特点：

- 服务器不需要 clone 仓库、不需要安装 Node/pnpm，也不需要本地构建镜像；
- 镜像标签使用提交完整 SHA，回滚时可直接指定旧标签；
- 只使用 GitHub 内置 `GITHUB_TOKEN` 拉取 GHCR 镜像，无需手工创建 PAT；
- 部署作业配置了 `concurrency: production-deploy`，多次触发会串行执行，避免并发覆盖；
- 触发方式：
  - push 到 `main` 分支：自动构建并部署；
  - push `v*` 标签：自动构建并部署；
  - 手动 `workflow_dispatch`：可填 `image_tag` 仅部署已有镜像（回滚用），留空则重新构建并部署。

## 2. 需要的 GitHub Secrets

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中添加（仓库级 Secrets 即可；若使用 Environment Secrets，请加到 `production` 环境）。

### 部署连接（必填）

| Secret | 必填 | 说明 |
|---|---|---|
| `DEPLOY_HOST` | 是 | 服务器 IP 或域名 |
| `DEPLOY_USER` | 是 | SSH 登录用户，需能免密登录且可执行 `docker` |
| `DEPLOY_SSH_KEY` | 是 | 部署私钥完整内容（含 `-----BEGIN ...-----` 与 `-----END ...-----`） |
| `DEPLOY_PATH` | 是 | 服务器部署目录，必须是绝对路径，仅含字母、数字、`.`、`_`、`-`、`/`，例如 `/opt/personal-site` |

### 部署连接（可选）

| Secret | 必填 | 说明 |
|---|---|---|
| `DEPLOY_PORT` | 否 | SSH 端口，默认 `22` |
| `DEPLOY_KNOWN_HOSTS` | 否（推荐） | `ssh-keyscan` 输出的服务器主机指纹；不配置时流水线会临时执行 `ssh-keyscan`（安全性略低） |

### 应用配置（首次部署必填；服务器已有 `deploy/.env` 时可留空）

| Secret | 必填 | 说明 |
|---|---|---|
| `SITE_URL` | 首次必填 | 对外访问地址，如 `http://<服务器IP>` 或 `https://<域名>` |
| `POSTGRES_PASSWORD` | 首次必填 | 数据库密码，仅允许字母、数字、`.`、`_`、`-` |
| `PAYLOAD_SECRET` | 首次必填 | Payload 加密密钥，至少 32 位且不含空白字符 |
| `HTTP_PORT` | 否 | Nginx 对外端口，默认 `80` |
| `POSTGRES_DB` | 否 | 数据库名，默认 `site`（仅字母、数字、下划线） |
| `POSTGRES_USER` | 否 | 数据库用户，默认 `site`（仅字母、数字、下划线） |

> 说明：
> - `GITHUB_TOKEN` 由 GitHub 自动提供，**不需要**手动添加 Secret；构建作业使用 `packages: write`，部署作业使用 `packages: read`。
> - 首次部署后 `.env` 保存在服务器 `$DEPLOY_PATH/deploy/.env`（权限 600），后续流水线不会覆盖它。修改数据库密码等配置时请登录服务器手动编辑 `.env` 再重新触发部署。
> - 仓库名无需写进任何 Secret：镜像前缀由 `github.repository` 自动转小写生成。

## 3. 首次接入步骤

### 第 1 步：创建 GitHub 仓库

在 GitHub 上新建一个空仓库（不要勾选初始化 README / .gitignore / License，避免与本地历史冲突），记下仓库地址，例如 `git@github.com:<owner>/<repo>.git`。

### 第 2 步：准备 Ubuntu 服务器

确认 Docker 与 Compose 可用，并准备部署目录（`DEPLOY_USER` 对该目录有写权限）：

```bash
# 登录服务器后执行
docker --version
docker compose version
docker info >/dev/null && echo "Docker 正常"

sudo mkdir -p /opt/personal-site
sudo chown -R "$USER":"$USER" /opt/personal-site
```

要求：

- `DEPLOY_USER` 能直接执行 `docker`（在 `docker` 组中，或直接使用 `root`）。可执行 `groups | grep docker` 确认；若刚加入 docker 组，需要重新登录 SSH 会话。
- 云安全组 / UFW 只放行 `22`（SSH，建议限来源 IP）、`80`、`443`；不要开放 `3000`、`4321`、`5432`。详见 [README.md](./README.md) 第 2 节。
- 部署目录 `DEPLOY_PATH` 建议用 `/opt/personal-site`；流水线会自动在其中创建 `deploy/` 并上传 compose、nginx 配置和 `deploy.sh`。

### 第 3 步：生成部署密钥并添加到服务器

在**你自己的本机**执行（不要在仓库目录生成，不要提交私钥）：

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/personal_site_deploy -N ""
```

生成两个文件：

- `~/.ssh/personal_site_deploy`：**私钥**，稍后粘贴到 GitHub Secret `DEPLOY_SSH_KEY`；
- `~/.ssh/personal_site_deploy.pub`：公钥，添加到服务器。

把公钥添加到服务器（任选其一）：

```bash
# 方式 A：ssh-copy-id
ssh-copy-id -i ~/.ssh/personal_site_deploy.pub <SSH用户>@<服务器IP>

# 方式 B：手动追加
cat ~/.ssh/personal_site_deploy.pub | ssh <SSH用户>@<服务器IP> \
  'mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys'
```

验证密钥登录与 Docker 权限：

```bash
ssh -i ~/.ssh/personal_site_deploy -p <SSH端口或22> <SSH用户>@<服务器IP> \
  'hostname && docker info >/dev/null && echo "Docker 可用"'
```

### 第 4 步：（可选，推荐）固定服务器主机指纹

```bash
ssh-keyscan -H <服务器IP>
# 若 SSH 端口不是 22：
ssh-keyscan -p <SSH端口> -H <服务器IP>
```

将输出完整保存为 GitHub Secret `DEPLOY_KNOWN_HOSTS`。未配置时流水线会自动执行 `ssh-keyscan`，但无法防止首次连接被中间人替换，生产环境建议配置。

### 第 5 步：配置 GitHub Secrets

在 GitHub 仓库 **Settings → Secrets and variables → Actions → New repository secret** 逐项添加，或用 `gh` CLI：

```bash
# 必填
gh secret set DEPLOY_HOST --body '<服务器IP或域名>'
gh secret set DEPLOY_USER --body '<SSH用户>'
gh secret set DEPLOY_SSH_KEY < ~/.ssh/personal_site_deploy
gh secret set DEPLOY_PATH --body '/opt/personal-site'

# 可选
gh secret set DEPLOY_PORT --body '22'
# ssh-keyscan -H <服务器IP> | gh secret set DEPLOY_KNOWN_HOSTS

# 应用配置（首次部署必填）
gh secret set SITE_URL --body 'http://<服务器IP或域名>'
gh secret set POSTGRES_PASSWORD --body '<强密码，仅字母数字._->'
gh secret set PAYLOAD_SECRET --body "$(openssl rand -hex 32)"
# 可选：HTTP_PORT、POSTGRES_DB、POSTGRES_USER
```

检查清单：`DEPLOY_HOST`、`DEPLOY_USER`、`DEPLOY_SSH_KEY`、`DEPLOY_PATH` 必填；首次部署还需要 `SITE_URL`、`POSTGRES_PASSWORD`、`PAYLOAD_SECRET`。

### 第 6 步：首次推送并触发部署

在本地仓库根目录执行（当前分支应为 `main`）：

```bash
git remote add origin git@github.com:<owner>/<repo>.git
git push -u origin main
```

推送 `main` 会自动触发 `Build & Deploy`。也可以不推送标签，直接在 GitHub **Actions → Build & Deploy → Run workflow** 手动触发（`image_tag` 留空）。

首次运行流程：

1. `Build & Push Images (GHCR)`：构建并推送 `cms`、`web` 镜像；
2. `Deploy to Ubuntu Server`：上传部署文件 → 服务器无 `.env` 时按 Secrets 生成 → 登录 GHCR → 执行 `./deploy.sh --pull` 拉取镜像、启动容器并做健康检查。

> 如果先推送了代码、后配置 Secrets：首次 `deploy` 作业会在校验 Secrets 时失败，配置完成后在 Actions 页面 **Re-run failed jobs** 或手动 `Run workflow` 即可。

### 第 7 步：验证

1. GitHub Actions 中 `Build & Deploy` 两个作业均为绿色，部署日志末尾出现「部署完成，全部健康检查通过」。
2. 登录服务器检查：

```bash
cd /opt/personal-site/deploy
docker compose ps
docker compose images
curl -s http://127.0.0.1/healthz     # {"ok":true,"service":"web"}
curl -s http://127.0.0.1/api/health  # {"ok":true,"service":"cms"}
ss -ltnp | grep -E ':(80|443|3000|4321|5432)\b'
```

3. 浏览器访问：
   - `http://<服务器IP或域名>/`：首页，点击「运行检测」应显示 Web 与 CMS 均「正常」；
   - `http://<服务器IP或域名>/admin`：首次访问引导创建管理员（创建后进入 Dashboard）；
   - `http://<服务器IP或域名>/blog`：SSR 占位页。
4. 确认 `deploy/.env` 权限为 `600`，且未进入 Git 仓库。

## 4. 回滚

镜像以完整提交 SHA 作为标签，回滚无需重新构建：

1. 在本地找到要回滚到的提交完整 SHA：

```bash
git log --format='%H %s' -n 10
```

2. GitHub **Actions → Build & Deploy → Run workflow**：
   - 分支选 `main`；
   - `image_tag` 填旧提交的完整 SHA（例如 `abc123...`，必须 40 位或已有标签名）；
   - 运行后 `build-images` 会跳过，`deploy` 直接拉取旧标签镜像并重启，健康检查通过即完成回滚。

3. 也可以在服务器手动回滚：

```bash
cd /opt/personal-site/deploy
CMS_IMAGE='ghcr.io/<owner>/<repo>/cms:<旧SHA>' \
WEB_IMAGE='ghcr.io/<owner>/<repo>/web:<旧SHA>' \
./deploy.sh --pull
```

注意：

- 旧标签镜像必须仍存在于 GHCR（`latest` 会随新构建移动，回滚请用 SHA 标签）。
- 回滚只切换应用镜像，**不会自动回滚数据库迁移**。M1 仅有初始迁移；后续新增迁移应保持向后兼容，或按需手动执行 `payload migrate:down`。

## 5. 排错

| 现象 | 排查与处理 |
|---|---|
| `缺少 GitHub Secrets：...` | 按第 5 步补齐；Secret 名称区分大小写 |
| SSH `Permission denied` | 确认 `DEPLOY_USER` / `DEPLOY_PORT`；服务器 `~/.ssh/authorized_keys` 含对应公钥；`~/.ssh` 权限 700、`authorized_keys` 600；用第 3 步的 `ssh -i` 命令自测 |
| `Host key verification failed` | 服务器重装或更换 IP 后指纹变化；重新执行 `ssh-keyscan` 更新 `DEPLOY_KNOWN_HOSTS` |
| `permission denied ... docker.sock` | `DEPLOY_USER` 未加入 docker 组或会话未刷新；`sudo usermod -aG docker <用户>` 后重新登录，确认 `ssh ... groups` 含 `docker` |
| GHCR `denied` / `unauthorized` | 确认仓库 Packages 中已生成 `cms`、`web` 包且与仓库关联；构建作业需 `packages: write`、部署作业需 `packages: read`（workflow 已配置）；镜像名由仓库名转小写，无需手工设置 |
| 服务器无 `deploy/.env` 且缺少应用 Secrets | 配置 `SITE_URL`、`POSTGRES_PASSWORD`、`PAYLOAD_SECRET` 后重跑；或登录服务器手动创建 `deploy/.env`（参考 `deploy/.env.example`，权限 600） |
| `deploy.sh` 健康检查超时 | 登录服务器 `cd /opt/personal-site/deploy && docker compose logs --tail=200 cms web nginx`；检查 80 端口占用、内存是否充足、`.env` 值是否合法；首次启动需等待迁移与 Next.js 启动 |
| 修改 `.env` 后不生效 | 流水线只在 `.env` 不存在时生成；登录服务器编辑 `$DEPLOY_PATH/deploy/.env` 后重新触发部署（或手动 `./deploy.sh --pull`） |
| 服务器是 ARM64 架构 | 当前 workflow 默认构建 `linux/amd64` 镜像；若服务器为 arm64，需在 `build-images` 中增加 QEMU 与 `platforms: linux/amd64,linux/arm64` 后重新构建 |
| 服务器拉取镜像失败（网络） | 确认服务器可访问 `ghcr.io`；必要时为 Docker 配置代理或镜像加速 |

## 6. 安全说明

- 本仓库不包含、也不会生成任何真实私钥；`~/.ssh/personal_site_deploy` 仅保存在你本机，私钥只粘贴到 GitHub Secrets。
- `.env` 只存在于服务器（权限 600），不进入 Git，也不随源码包分发。
- 流水线使用的 `GITHUB_TOKEN` 为当次运行临时令牌；部署时会在服务器执行 `docker login ghcr.io` 保存登录态，如需清理可在服务器执行 `docker logout ghcr.io`。
- 建议在 GitHub 仓库设置中限制 `main` 分支保护，并为 `production` 环境按需开启部署审批。
