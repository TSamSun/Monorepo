# 部署说明（Nginx + Docker Compose）

目标环境：用户自有云服务器（Linux）。系统信息尚未确定，以下按常见 Linux 发行版（Ubuntu 22.04/24.04、Debian 12/13）编写。

## 1. 前置条件

### 服务器

- Linux x86_64 / arm64，建议至少 **2 核 4 GB 内存、40 GB 磁盘**（构建镜像时内存占用较高，可在 CI 构建后拉取镜像部署）。
- 已安装 **Docker Engine 24+** 与 **Docker Compose v2**（`docker compose version` 可用）。
- 安全组 / 防火墙放行：`80/tcp`（HTTP）、`443/tcp`（后续 HTTPS）。PostgreSQL、Payload、Astro 端口不对外暴露。
- 一个已解析到服务器公网 IP 的域名（A 记录）。中国大陆服务器需完成 ICP 备案；如需微信/支付宝回调，后续必须配置 HTTPS 公网域名。
- 服务器可访问代码仓库（或通过 GitHub Actions 推送镜像到 GHCR 后拉取）。

### 安装 Docker（Ubuntu / Debian 示例）

```bash
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker
docker --version && docker compose version
# 可选：让当前用户免 sudo 使用 docker
sudo usermod -aG docker "$USER" && newgrp docker
```

> 若使用国内云服务器且访问 Docker Hub 较慢，可在 `/etc/docker/daemon.json` 配置镜像加速器。

## 2. 部署步骤

```bash
# 1) 获取代码（或 git clone 你的仓库地址）
git clone <repo-url> personal-site && cd personal-site

# 2) 配置环境变量
cd deploy
cp .env.example .env
# 编辑 .env：
#   POSTGRES_PASSWORD  强密码（建议仅字母数字）
#   PAYLOAD_SECRET     至少 32 位随机串，例如：openssl rand -hex 32
#   SITE_URL           对外访问地址，例如 https://example.com
#   HTTP_PORT          默认 80

# 3) 构建并启动
docker compose up -d --build

# 4) 查看状态与日志
docker compose ps
docker compose logs -f --tail=100 cms web nginx
```

首次启动时 `cms` 容器会自动执行 `payload migrate` 建表；随后启动 Next.js 服务。

## 3. 验证

```bash
# 首页（静态产物，由 Nginx 直出）
curl -I http://127.0.0.1/
# SSR 占位页
curl -I http://127.0.0.1/blog
# 健康检查
curl http://127.0.0.1/healthz
curl http://127.0.0.1/api/health
# Payload 后台（应返回 200，首次访问引导创建管理员）
curl -I http://127.0.0.1/admin
```

浏览器访问：

- `http://<服务器 IP 或域名>/`：前端首页
- `http://<服务器 IP 或域名>/admin`：Payload 后台，首次访问创建管理员账号（M1 仅需邮箱与密码）
- `http://<服务器 IP 或域名>/blog`：Astro SSR 占位页

## 4. 架构与端口

```text
浏览器 → Nginx :80
  ├─ /                     → 静态产物（web 容器启动时写入 web-static 卷，Nginx 只读挂载）
  ├─ /blog /posts /search  → Astro Node SSR（web:4321，内网）
  ├─ /healthz              → Astro Node SSR（web:4321，内网）
  ├─ /admin /_next/        → Payload 3（cms:3000，内网）
  └─ /api                  → Payload 3 REST / GraphQL（cms:3000，内网）
PostgreSQL 17（postgres:5432，仅 internal 网络，数据卷 postgres-data）
```

- 仅 `nginx` 暴露宿主端口（默认 80）。
- `postgres`、`cms`、`web` 只在 Compose 内部网络通信。
- 媒体后续统一走腾讯 COS，不落服务器本地磁盘；当前 Compose 不包含 Meilisearch（M3 搜索阶段加入）。

## 5. 环境变量（deploy/.env）

| 变量 | 必填 | 说明 |
|---|---|---|
| `POSTGRES_DB` | 否 | 数据库名，默认 `site` |
| `POSTGRES_USER` | 否 | 数据库用户，默认 `site` |
| `POSTGRES_PASSWORD` | 是 | 数据库密码，建议仅字母数字 |
| `PAYLOAD_SECRET` | 是 | Payload 加密密钥，至少 32 位随机值 |
| `SITE_URL` | 否 | 对外访问地址，用于 CORS 等，默认 `http://localhost` |
| `HTTP_PORT` | 否 | Nginx 映射到宿主机的端口，默认 `80` |
| `CMS_IMAGE` / `WEB_IMAGE` | 否 | 指定后使用远程镜像（如 GHCR），不设置则本地构建 |

## 6. 更新发布

本地构建方式：

```bash
cd /path/to/personal-site
git pull --ff-only
cd deploy
docker compose up -d --build
```

GitHub Actions 镜像方式（M6 完善）：

- 推送 `v*` 标签或手动触发 `Build & Deploy` 工作流，CI 构建 `cms`、`web` 镜像并推送到 GHCR；
- 服务器 `deploy/.env` 配置 `CMS_IMAGE`、`WEB_IMAGE`；
- 工作流通过 SSH 在服务器执行 `docker compose pull cms web && docker compose up -d --no-build`。
- 需在 GitHub 仓库 Secrets 配置：`DEPLOY_HOST`、`DEPLOY_USER`、`DEPLOY_SSH_KEY`、`DEPLOY_PATH`。

## 7. HTTPS（上线前必须）

当前 `nginx.conf` 仅提供 HTTP。正式上线时（M6）二选一：

1. 在云厂商负载均衡 / CDN 层终止 HTTPS，回源到服务器 80；
2. 在 Nginx 增加 443 server 块并挂载证书（Let's Encrypt / 云厂商免费证书），HTTP 301 跳转 HTTPS。

微信支付 / 支付宝回调要求 HTTPS 公网域名与 IP 白名单，证书需在支付联调前配置完成。

## 8. 数据备份与迁移（M6 演练）

- 数据全部在 Docker 卷 `postgres-data` 中，自托管 PostgreSQL，不依赖云托管数据库。
- 备份示例：

```bash
cd deploy
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-site}" "${POSTGRES_DB:-site}" | gzip > backup-$(date +%F).sql.gz
```

- 换云迁移：新机安装 Docker → 拉取代码 + 复制 `deploy/.env` → 导入 `pg_dump` → COS 数据直接复用 → `docker compose up -d` → DNS 切换（提前调低 TTL）→ 重签 HTTPS 证书 → 更新支付回调 IP 白名单。
- 定时备份脚本、恢复演练与监控告警在 M6 补齐。

## 9. 常见问题

- **80 端口被占用**：修改 `deploy/.env` 中 `HTTP_PORT`（例如 `8080`），或停止占用服务。
- **`cms` 启动失败**：查看 `docker compose logs cms`；确认 `POSTGRES_PASSWORD`、`PAYLOAD_SECRET` 已设置，且数据库连接串中密码不含 `@ : /` 等特殊字符。
- **首页 404**：等待 `web` 容器启动完成（它会把静态产物复制到共享卷），再刷新；用 `docker compose ps` 确认 `web` 处于运行状态。
- **后台样式/脚本丢失**：确认 `nginx.conf` 中 `/_next/` 已反代到 `cms:3000`。
