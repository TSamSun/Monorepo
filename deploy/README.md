# 部署说明（Ubuntu + Docker Compose）

目标环境：**Ubuntu 22.04 / 24.04 LTS，已安装 Docker**。  
下文以 `<SERVER_IP>`、`<SSH_USER>`、`<DEPLOY_PATH>`、`<COS_BUCKET>`、`<域名>` 作为占位符，请替换为实际值；域名与 SSH 信息未做假设。

## 0. 脱敏 / 敏感信息说明（请先阅读）

- 本仓库为公开仓库，**不写入真实主机 IP、SSH 用户、部署路径、COS 桶名（含 APPID）等基础设施标识**。文档中的占位符与真实值来源对应如下：
  - `<SERVER_IP>`：服务器公网 IP，真实值见 GitHub Secrets `DEPLOY_HOST`（与 `DEPLOY_KNOWN_HOSTS`）；
  - `<SSH_USER>`：SSH 登录用户，真实值见 GitHub Secrets `DEPLOY_USER`（SSH 端口以实际 `DEPLOY_PORT` 为准，文中 `-p 22` 仅为默认端口示例）；
  - `<DEPLOY_PATH>`：服务器部署目录（仅示例路径，非固定值），真实值见 GitHub Secrets `DEPLOY_PATH`；
  - `<COS_BUCKET>`：腾讯云 COS 桶名（形如 `<bucket>-<APPID>`，桶名含 APPID），真实值见服务器 `deploy/.env`；
  - `<COS_REGION>`：COS 地域（如 `ap-nanjing`），按桶实际所在地域填写。
- 复制本文命令执行前，请先把占位符替换为你的实际值；真实值只保存在 GitHub Secrets 与服务器 `deploy/.env`（权限 600）中，不提交到仓库。完整接入步骤见 [github-actions.md](./github-actions.md)，媒体库配置见 [media.md](./media.md)。
- 安全提示：服务器 IP 本身可通过公网 DNS 解析域名得到，**安全不依赖隐藏 IP**，而依赖服务器侧 SSH 加固（仅密钥登录、禁用密码登录、fail2ban / 防火墙限制来源、部署密钥最小权限、`.env` 不入库）。

## 1. 前置条件与环境检查

### 服务器

- Ubuntu 22.04 / 24.04 LTS（x86_64 / arm64），建议 **2 核 4 GB 内存、40 GB 磁盘**以上。
- 具备 `sudo` 权限；服务器可访问 Docker Hub 镜像源（GitHub Actions 部署时由服务器本地构建，无需访问代码仓库）。
- 已安装 **Docker Engine 24+** 与 **Docker Compose v2**。

在服务器上确认：

```bash
docker --version
docker compose version
docker info >/dev/null && echo "Docker 正常"
```

若 Docker 未启动或当前用户无权限：

```bash
sudo systemctl enable --now docker
# 可选：把当前用户加入 docker 组（重新登录后生效）
sudo usermod -aG docker "$USER"
# 未加入 docker 组时，部署脚本前加 sudo 执行
```

> 尚未安装 Docker 时，可使用 Docker 官方脚本安装：
> `curl -fsSL https://get.docker.com | sudo sh`

### 需要开放的端口

| 端口 | 协议 | 来源 | 用途 |
|---|---|---|---|
| 22 | TCP | 建议仅自己的管理 IP | SSH 运维 |
| 80 | TCP | 0.0.0.0/0 | HTTP 入口（ACME 验证 + 301 跳转 HTTPS） |
| 443 | TCP | 0.0.0.0/0 | HTTPS 入口（aicoglab.com / www.aicoglab.com） |

**不要开放** `3000`（Payload）、`4321`（Astro）、`5432`（PostgreSQL）：Compose 中这些服务只在内部网络通信，仅 `nginx` 映射宿主机端口。

## 2. 安全组与防火墙（只放 80 / 443）

### 云服务器安全组

在云厂商控制台的安全组入方向规则中：

1. 保留/添加 `22/tcp`（SSH，来源限制为自己的 IP）；
2. 放行 `80/tcp`，来源 `0.0.0.0/0`（HTTP 跳转与 ACME 续期验证）；
3. 放行 `443/tcp`，来源 `0.0.0.0/0`（HTTPS 访问）；
4. 删除或不要添加 `3000`、`4321`、`5432` 等端口规则。

### 主机防火墙（UFW）

Ubuntu 默认可能启用 UFW，按需执行：

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

部署完成后检查监听端口：

```bash
ss -ltnp | grep -E ':(22|80|443|3000|4321|5432)\b'
```

预期：只有 `22`（SSH）、`80` 和 `443`（Docker 发布的 nginx）监听在公网接口；`3000`、`4321`、`5432` 不应出现在宿主机对外监听中（PostgreSQL 仅容器内网）。

> 说明：Docker 发布的端口会绕过 UFW，因此安全性依赖 Compose 只发布 nginx 的 80/443 端口，不要自行给 `cms`、`web`、`postgres` 添加 `ports`。

## 3. 上传并解压源码包

在本地（源码包所在机器）上传：

```bash
scp personal-site-m1.tar.gz <SSH_USER>@<SERVER_IP>:/tmp/
```

登录服务器后解压（源码包已排除 `node_modules`、`.pgdata`、构建产物、`.env` 等）：

```bash
sudo mkdir -p <DEPLOY_PATH>
sudo chown "$USER":"$USER" <DEPLOY_PATH>
tar -xzf /tmp/personal-site-m1.tar.gz -C <DEPLOY_PATH> --strip-components=1
cd <DEPLOY_PATH>/deploy
ls -la
```

应能看到：`deploy.sh`、`docker-compose.yml`、`.env.example`、`nginx/nginx.conf` 等。

## 4. 配置 .env（必填项）

`deploy/.env` 不入库、不随源码包分发。两种方式任选其一：

- **推荐**：直接运行 `./deploy.sh`，首次运行会自动从 `.env.example` 生成 `.env`（权限 600），并在交互终端中提示填写必填项（直接回车可自动生成安全随机值）。
- **手动**：`cp .env.example .env && chmod 600 .env`，编辑 `.env` 后再执行 `./deploy.sh`。

必填项：

| 变量 | 必填 | 说明 |
|---|---|---|
| `POSTGRES_PASSWORD` | 是 | 数据库密码；脚本仅接受字母、数字、`.`、`_`、`-`，避免连接串转义问题 |
| `PAYLOAD_SECRET` | 是 | Payload 加密密钥，至少 32 位；可用 `openssl rand -hex 32` 生成 |
| `SITE_URL` | 是 | 对外访问地址；生产环境为 `https://aicoglab.com`（HTTPS 模式下脚本会校验证书并检查 301 跳转） |

可选配置：

| 变量 | 默认 | 说明 |
|---|---|---|
| `HTTP_PORT` | `80` | Nginx 映射到宿主机的 HTTP 端口 |
| `HTTPS_PORT` | `443` | Nginx 映射到宿主机的 HTTPS 端口 |
| `POSTGRES_DB` | `site` | 数据库名 |
| `POSTGRES_USER` | `site` | 数据库用户 |
| `CMS_IMAGE` / `WEB_IMAGE` | 本地构建 | 指定后使用预构建/远程镜像 |
| `COS_SECRET_ID` / `COS_SECRET_KEY` | 无 | 腾讯云 COS 密钥（生产媒体库必填，详见 [media.md](./media.md)） |
| `COS_BUCKET` / `COS_REGION` | 无 | `<COS_BUCKET>`（含 APPID 的真实桶名，见服务器 `deploy/.env`） / `<COS_REGION>`（如 `ap-nanjing`） |
| `COS_ENDPOINT` / `COS_PUBLIC_BASE_URL` | 按桶名/地域推导 | COS S3 Endpoint 与公有读访问域名 |
| `PEXELS_API_KEY` / `UNSPLASH_ACCESS_KEY` / `PIXABAY_API_KEY` | 无 | 免费图库 API Key（可选，仅管理员使用） |

> 非交互环境（如 `ssh host '...'`、CI）不会弹出输入提示，请先手动写好 `deploy/.env` 再执行脚本。

## 5. 一键部署

在 `deploy/` 目录执行：

```bash
cd <DEPLOY_PATH>/deploy
./deploy.sh
```

脚本可重复执行，流程为：

1. 检查 `docker`、Docker 守护进程与 `docker compose`；
2. 按需从 `.env.example` 生成 `.env`（权限 600），校验/提示必填项；
3. 执行 `docker compose up -d --build` 构建并启动 `postgres`、`cms`、`web`、`nginx`；
4. 轮询健康检查：`/`、`/blog`、`/healthz`、`/api/health`、`/admin`；
5. 输出容器状态与访问地址；失败时打印最近日志并非零退出。

常用参数：

```bash
./deploy.sh --help    # 查看说明
./deploy.sh --pull    # 不本地构建，拉取 CMS_IMAGE / WEB_IMAGE 指定的远程镜像后启动
./deploy.sh --no-pull # 不拉取不构建，使用服务器上已导入的远程镜像启动
```

不通过脚本手动部署也可以：

```bash
cd <DEPLOY_PATH>/deploy
docker compose up -d --build
docker compose ps
```

首次构建镜像需要几分钟；`cms` 容器启动时会自动执行 `payload migrate` 建表。

## 6. 首次启动后创建管理员

1. 浏览器访问 `http://<SERVER_IP或域名>/admin`；
2. 空数据库首次访问会跳转到 `/admin/create-first-user`（创建首个管理员）；
3. 填写管理员邮箱与强密码并提交，创建成功后进入 Dashboard；
4. 之后访问 `/admin` 会显示登录页。

说明：

- 源码包不包含任何默认账号；管理员数据保存在 `postgres-data` 卷中。
- M1 未接入邮件服务，忘记密码无法走邮件找回，请妥善保管密码；必要时可在服务器上通过 Payload CLI 或重建数据卷处理（重建卷会清空数据，谨慎操作）。

## 7. 健康检查与验证命令

`./deploy.sh` 会自动完成健康检查。手动验证：

```bash
cd <DEPLOY_PATH>/deploy

# 1) 容器状态（postgres 应为 healthy，其余 running）
docker compose ps

# 2) 首页（Astro SSR，Nginx 反代；与 /blog 实时一致）
curl -i http://127.0.0.1/

# 3) Astro SSR 文章列表
curl -I http://127.0.0.1/blog

# 4) 健康检查接口
curl -s http://127.0.0.1/healthz     # {"ok":true,"service":"web"}
curl -s http://127.0.0.1/api/health  # {"ok":true,"service":"cms"}

# 5) Payload 后台（应返回登录页 / 创建管理员页）
curl -I http://127.0.0.1/admin

# 6) 日志
docker compose logs -f --tail=100 cms web nginx
```

浏览器验证：

- `http://<SERVER_IP或域名>/`：前端首页，点击「运行检测」应显示 Astro Web 与 Payload CMS 均「正常」；
- `http://<SERVER_IP或域名>/admin`：后台登录或创建管理员；
- `http://<SERVER_IP或域名>/blog`：SSR 占位页。

## 8. 更新与发布

本地/服务器拉取代码后重复执行脚本即可（可重复执行）：

```bash
cd <DEPLOY_PATH>
git pull --ff-only
cd deploy
./deploy.sh
```

GitHub Actions 自动部署（推荐，完整接入步骤见 [github-actions.md](./github-actions.md)）：

- 推送 `main` 分支、`v*` 标签或手动触发 `Build & Deploy`，工作流通过 SSH 用 `git archive` 上传源码到服务器 `<DEPLOY_PATH>`（约 130 KB，不含 `.git` / `node_modules` / `.env`）；
- 首次部署按 Secrets 生成服务器 `.env`（已有则保留），随后在服务器执行 `./deploy.sh`（Docker Compose 本地构建并启动，含健康检查）；服务器无需直接访问 GitHub/GHCR；
- 所需 Secrets：`DEPLOY_HOST`、`DEPLOY_USER`、`DEPLOY_SSH_KEY`、`DEPLOY_PATH`（可选 `DEPLOY_PORT`、`DEPLOY_KNOWN_HOSTS`）；首次部署还需 `SITE_URL`、`POSTGRES_PASSWORD`、`PAYLOAD_SECRET`（可选 `HTTP_PORT`、`POSTGRES_DB`、`POSTGRES_USER`）；
- 回滚：手动触发工作流并填写旧提交 SHA 作为 `git_ref`。

## 9. HTTPS（aicoglab.com）

当前生产已启用 HTTPS：

- 域名：`aicoglab.com`、`www.aicoglab.com` 的 A 记录均指向服务器公网 IP `<SERVER_IP>`；
- 证书：Let's Encrypt（ECDSA，HTTP-01 webroot 签发），SAN 包含 `aicoglab.com` 与 `www.aicoglab.com`；
- 证书路径：`/etc/letsencrypt/live/aicoglab.com/{fullchain,privkey}.pem`，Compose 只读挂载 `/etc/letsencrypt` 到 nginx；
- ACME webroot：`/var/www/aicoglab.com`（nginx 只暴露 `/.well-known/acme-challenge/`，Compose 只读挂载）；
- `nginx.conf`：80 端口保留 ACME challenge，其余 301 跳转 `https://aicoglab.com`；443 服务主域名，`www.aicoglab.com` 301 跳转到主域名；
- `deploy/.env`：`SITE_URL=https://aicoglab.com`，`HTTPS_PORT=443`。

### 续期与 Nginx reload

- 系统已安装 `certbot` 并启用 `certbot.timer`（每日两次检查续期，`renew_before_expiry = 30 days`）；
- 续期认证方式：`webroot`，webroot 路径 `/var/www/aicoglab.com`；
- 续期部署钩子：`/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`，证书更新后自动执行 `docker compose exec -T nginx nginx -s reload`。

验证续期（不消耗签发额度）：

```bash
sudo certbot renew --dry-run
sudo certbot certificates
sudo systemctl list-timers certbot.timer
```

查看证书到期时间：

```bash
sudo openssl x509 -enddate -noout -in /etc/letsencrypt/live/aicoglab.com/fullchain.pem
```

### 新服务器首次签发证书

`nginx.conf` 默认按 `aicoglab.com` 证书路径配置。新服务器需先准备 webroot 并签发证书，再执行 `./deploy.sh`：

```bash
sudo apt-get update && sudo apt-get install -y certbot
sudo mkdir -p /var/www/aicoglab.com
sudo certbot certonly --webroot -w /var/www/aicoglab.com \
  -d aicoglab.com -d www.aicoglab.com \
  --agree-tos --register-unsafely-without-email
```

首次签发时若 nginx 尚未运行，可临时用 `certbot certonly --standalone`（需先停掉占用 80 端口的服务），签发后配置 webroot 续期并创建上面的 reload 钩子。若更换域名，需同步修改 `deploy/nginx/nginx.conf` 中的 `server_name` 与证书路径。

> 微信支付 / 支付宝回调要求 HTTPS 公网域名与 IP 白名单，域名与证书已就绪，支付联调前仍需在支付平台配置回调地址。

## 10. 数据备份与迁移

- 数据在 Docker 卷 `postgres-data` 中（自托管 PostgreSQL，不依赖云托管数据库）。
- 备份示例：

```bash
cd <DEPLOY_PATH>/deploy
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-site}" "${POSTGRES_DB:-site}" | gzip > backup-$(date +%F).sql.gz
```

- 换云迁移：新机装 Docker → 解压源码包 + 复制 `deploy/.env` → 启动数据库并导入 `pg_dump` → COS 数据直接复用 → `./deploy.sh` → DNS 切换（提前调低 TTL）→ 重签 HTTPS 证书 → 更新支付回调 IP 白名单。
- 定时备份、恢复演练与监控告警在 M6 补齐。

## 11. 常见问题

- **脚本提示 Docker 守护进程不可用**：`sudo systemctl start docker`；或将用户加入 `docker` 组后重新登录，或使用 `sudo ./deploy.sh`。
- **脚本提示必填项未配置**：编辑 `deploy/.env` 填写 `POSTGRES_PASSWORD`、`PAYLOAD_SECRET`、`SITE_URL` 后重试（交互终端直接运行会自动提示）。
- **80 端口被占用**：修改 `deploy/.env` 的 `HTTP_PORT`（如 `8080`），并同步放行对应端口（仅测试用，正式环境建议 80）。
- **健康检查超时**：执行 `docker compose logs --tail=200 cms web nginx` 查看原因；首次启动需等待 `cms` 完成迁移与 Next.js 启动。
- **首页 404**：确认 `web` 容器已运行、Nginx 配置包含 `location = /` 反代（首页为 SSR），并确认 `web` 启动时已把静态资源复制到共享卷；稍等几秒刷新。
- **后台样式/脚本丢失**：确认 `nginx.conf` 中 `/_next/` 已反代到 `cms:3000`。

## 12. 子站接入（FEAT-004 / navalism）

子站 `https://navalism.aicoglab.com` 为独立静态站（独立仓库维护），复用本服务器与共享 Nginx：主站仅通过 include 目录加载子站 vhost，不改动主站 server/location 逻辑。

### 宿主机目录与容器挂载

```text
/opt/navalism/
├─ releases/<sha>/          # 每次部署的完整静态产物（dist 内容）
├─ site -> releases/<sha>   # 当前发布（符号链接，原子切换，nginx 请求时解析，切换无需 reload）
└─ nginx/navalism.conf      # 子站 vhost（由子站部署脚本幂等安装到 include 目录）
```

`deploy/docker-compose.yml` 中 nginx 服务只读挂载：

| 宿主机路径 | 容器路径 | 用途 |
|---|---|---|
| `/opt/navalism` | `/opt/navalism:ro` | 子站静态产物（vhost `root /opt/navalism/site`） |
| `/opt/navalism/nginx` | `/etc/nginx/sites-enabled:ro` | 共享 vhost include 目录，由 `nginx.conf` 的 `include /etc/nginx/sites-enabled/*.conf;` 加载 |

- 宿主机目录不存在时 Docker 会自动创建挂载目录（root 属主），include 通配无匹配合法，**目录为空或不存在时主站不受影响**；子站写入前需按子站部署手册创建目录并 `chown` 给部署用户。
- 子站证书独立签发：`/etc/letsencrypt/live/navalism.aicoglab.com/`（已由 `/etc/letsencrypt` 整体只读挂载）。
- 子站 vhost 放在 `/opt/navalism/nginx/*.conf`，新建/修改后需 `docker compose exec -T nginx nginx -t` 通过再 `nginx -s reload` 生效。

### 启用顺序

1. **主站 include 挂载上线**（本仓库改动部署并确认主站正常）：重启 nginx 容器使挂载与 `include` 生效；须先于子站 vhost 启用，避免主站后续重新部署丢挂载导致子站掉线。
2. **DNS**：为 `navalism` 添加 A 记录指向服务器公网 IP（与主站一致），`dig navalism.aicoglab.com` 验证生效。
3. **签发证书**：复用主站 ACME webroot `/var/www/aicoglab.com`（80 端口 `default_server` 已暴露 `/.well-known/acme-challenge/`，无需新增挂载）：

   ```bash
   sudo certbot certonly --webroot -w /var/www/aicoglab.com \
     -d navalism.aicoglab.com --agree-tos --register-unsafely-without-email
   sudo certbot renew --dry-run   # 验证新证书纳入续期
   ```

4. **子站首次部署安装 vhost**：部署脚本先确认宿主机证书 `/etc/letsencrypt/live/navalism.aicoglab.com/fullchain.pem` 存在（不存在则不安装 conf 并报错退出），再复制 `navalism.conf` 到 `/opt/navalism/nginx/`，执行 `docker compose exec -T nginx nginx -t`，通过后 `docker compose exec -T nginx nginx -s reload`。
5. **HTTPS 验证**：`curl -I https://navalism.aicoglab.com/` 返回 200、HTTP 301 跳转 HTTPS、证书有效；同时确认主站 `https://aicoglab.com/` 与 `/products` 正常。

### 回滚 / 紧急下线

子站下线不影响主站，任选其一：

```bash
cd <DEPLOY_PATH>/deploy
# 移除或重命名 vhost（二选一）
sudo mv /opt/navalism/nginx/navalism.conf /opt/navalism/nginx/navalism.conf.disabled
# 或：sudo rm /opt/navalism/nginx/navalism.conf
docker compose exec -T nginx nginx -t
docker compose exec -T nginx nginx -s reload
```

主站自身回滚仍按 §8 处理；子站版本回滚由子站仓库部署流程（切换 `site` 符号链接 / 重跑旧提交部署）负责。
