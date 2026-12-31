#!/usr/bin/env bash
# 个人站一键部署脚本（Ubuntu + Docker Compose）
#
# 功能：
#   1. 检查 Docker 与 Docker Compose 是否可用
#   2. 按需从 .env.example 生成 .env（权限 600），并检查/引导填写必填项
#   3. 执行 docker compose up -d --build（或 --pull 模式：拉取远程镜像后启动）
#   4. 等待服务就绪并执行健康检查
#
# 用法：
#   ./deploy.sh           # 本地构建并部署或更新（可重复执行）
#   ./deploy.sh --pull    # 不本地构建，拉取 CMS_IMAGE / WEB_IMAGE 指定的远程镜像并启动
#   ./deploy.sh --no-pull # 不构建也不拉取，直接使用服务器上已导入的 CMS_IMAGE / WEB_IMAGE 镜像启动
#   ./deploy.sh --help    # 查看帮助
#
# 说明：
#   - 交互终端下，若必填项仍为占位值会提示输入（直接回车自动生成安全随机值）。
#   - 非交互环境（如 ssh 远程执行、CI）请先手动编辑 deploy/.env 再运行本脚本。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

ENV_FILE=".env"
ENV_EXAMPLE=".env.example"

log() {
  printf '[deploy] %s\n' "$*"
}

warn() {
  printf '[deploy] 警告: %s\n' "$*" >&2
}

fail() {
  printf '[deploy] 错误: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
用法: ./deploy.sh [--pull | --no-pull] [--help]

在 deploy/ 目录下执行：
  1. 检查 Docker / Docker Compose
  2. 按需从 .env.example 生成 .env，并校验必填项
  3. 构建并启动（默认 docker compose up -d --build）
     或 --pull：拉取 CMS_IMAGE / WEB_IMAGE 指定的远程镜像后 docker compose up -d --no-build
     或 --no-pull：不拉取不构建，直接使用服务器上已导入的镜像执行 docker compose up -d --no-build
  4. 等待并检查首页、/blog、/admin、/healthz、/api/health

必填项（deploy/.env）：
  POSTGRES_PASSWORD  数据库密码（建议仅字母数字）
  PAYLOAD_SECRET     Payload 加密密钥（至少 32 位）
  SITE_URL           对外访问地址（如 http://服务器IP 或 https://域名）

可选：
  HTTP_PORT          对外 HTTP 端口，默认 80
  HTTPS_PORT         对外 HTTPS 端口，默认 443
  CMS_IMAGE / WEB_IMAGE  使用远程镜像时设置（默认本地构建）

HTTPS 说明：
  SITE_URL=https://... 时，脚本会校验 /etc/letsencrypt/live/<域名>/ 证书存在，
  并通过本地 443 端口验证 HTTPS 健康检查与 HTTP→HTTPS 301 跳转。

参数：
  --pull             不本地构建，直接拉取远程镜像并启动
  --no-pull          不拉取也不构建，使用服务器上已导入的远程镜像启动
  --help             显示本帮助
EOF
}

PULL_MODE=0
NO_PULL_MODE=0
for arg in "$@"; do
  case "$arg" in
    -h | --help)
      usage
      exit 0
      ;;
    --pull)
      PULL_MODE=1
      ;;
    --no-pull)
      NO_PULL_MODE=1
      ;;
    *)
      fail "未知参数: $arg（使用 --help 查看用法）"
      ;;
  esac
done
if [ "$PULL_MODE" -eq 1 ] && [ "$NO_PULL_MODE" -eq 1 ]; then
  fail "--pull 与 --no-pull 不能同时使用。"
fi

# ---------------------------------------------------------------------------
# 1. 检查 Docker 环境
# ---------------------------------------------------------------------------
command -v docker >/dev/null 2>&1 || fail "未检测到 docker，请先安装 Docker Engine。"

if ! docker info >/dev/null 2>&1; then
  fail "Docker 守护进程不可用：请确认 Docker 已启动（sudo systemctl start docker），且当前用户在 docker 组或使用 sudo 运行本脚本。"
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  fail "未检测到 Docker Compose v2（docker compose version 执行失败）。"
fi

log "Docker 环境正常：$("${COMPOSE[@]}" version 2>/dev/null | head -n 1)"

[ -f "docker-compose.yml" ] || fail "未找到 docker-compose.yml，请在 deploy/ 目录下执行本脚本。"
[ -f "$ENV_EXAMPLE" ] || fail "未找到 $ENV_EXAMPLE。"

# ---------------------------------------------------------------------------
# 2. 准备 .env 并校验必填项
# ---------------------------------------------------------------------------
if [ ! -f "$ENV_FILE" ]; then
  cp "$ENV_EXAMPLE" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  log "已从 $ENV_EXAMPLE 生成 $ENV_FILE（权限 600）"
fi

get_env() {
  local key="$1" line
  line="$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 || true)"
  printf '%s' "${line#*=}"
}

set_env() {
  local key="$1" value="$2" tmp="${ENV_FILE}.tmp"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    index($0, k "=") == 1 { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' "$ENV_FILE" >"$tmp"
  mv "$tmp" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
}

random_hex() {
  local bytes="${1:-32}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    od -An -N "$bytes" -tx1 /dev/urandom | tr -d ' \n'
  fi
}

is_placeholder() {
  local value="$1"
  [ -z "$value" ] && return 0
  case "$value" in
    *change-me* | *CHANGE_ME* | *replace-me* | *REPLACE_ME*) return 0 ;;
    *) return 1 ;;
  esac
}

need_pg=0
need_secret=0
is_placeholder "$(get_env POSTGRES_PASSWORD)" && need_pg=1
is_placeholder "$(get_env PAYLOAD_SECRET)" && need_secret=1

if [ "$need_pg" -eq 1 ] || [ "$need_secret" -eq 1 ]; then
  if [ -t 0 ]; then
    echo
    log "检测到 .env 中仍有必填项待填写（直接回车可自动生成安全随机值）："
    if [ "$need_pg" -eq 1 ]; then
      read -r -p "  POSTGRES_PASSWORD（建议仅字母数字）: " input_pg
      if [ -z "$input_pg" ]; then
        input_pg="$(random_hex 16)"
        log "  已自动生成 POSTGRES_PASSWORD"
      fi
      set_env POSTGRES_PASSWORD "$input_pg"
    fi
    if [ "$need_secret" -eq 1 ]; then
      read -r -p "  PAYLOAD_SECRET（至少 32 位）: " input_secret
      if [ -z "$input_secret" ]; then
        input_secret="$(random_hex 32)"
        log "  已自动生成 PAYLOAD_SECRET"
      fi
      set_env PAYLOAD_SECRET "$input_secret"
    fi
    site_url="$(get_env SITE_URL)"
    if [ -z "$site_url" ] || [ "$site_url" = "http://localhost" ]; then
      read -r -p "  SITE_URL（如 http://服务器IP 或 https://域名，留空保持 http://localhost）: " input_url
      if [ -n "$input_url" ]; then
        set_env SITE_URL "$input_url"
      fi
    fi
    log "已更新 $ENV_FILE 必填项"
  else
    missing=""
    [ "$need_pg" -eq 1 ] && missing="$missing POSTGRES_PASSWORD"
    [ "$need_secret" -eq 1 ] && missing="$missing PAYLOAD_SECRET"
    fail "以下必填项尚未配置：${missing# }。请先编辑 $ENV_FILE 后重新执行（非交互模式不会提示输入）。"
  fi
fi

PG_PASSWORD="$(get_env POSTGRES_PASSWORD)"
PAYLOAD_SECRET_VALUE="$(get_env PAYLOAD_SECRET)"
SITE_URL="$(get_env SITE_URL)"
HTTP_PORT="$(get_env HTTP_PORT)"
HTTP_PORT="${HTTP_PORT:-80}"
HTTPS_PORT="$(get_env HTTPS_PORT)"
HTTPS_PORT="${HTTPS_PORT:-443}"

is_placeholder "$PG_PASSWORD" && fail "POSTGRES_PASSWORD 未设置或仍为占位值。"
if ! [[ "$PG_PASSWORD" =~ ^[A-Za-z0-9._-]+$ ]]; then
  fail "POSTGRES_PASSWORD 含特殊字符（仅支持字母、数字、点、下划线、连字符），避免连接串解析异常。"
fi

is_placeholder "$PAYLOAD_SECRET_VALUE" && fail "PAYLOAD_SECRET 未设置或仍为占位值。"
if [[ "$PAYLOAD_SECRET_VALUE" =~ [[:space:]] ]]; then
  fail "PAYLOAD_SECRET 不能包含空白字符。"
fi
if [ "${#PAYLOAD_SECRET_VALUE}" -lt 32 ]; then
  fail "PAYLOAD_SECRET 长度不足 32 位（当前 ${#PAYLOAD_SECRET_VALUE} 位）。"
fi

[ -z "$SITE_URL" ] && fail "SITE_URL 不能为空。"
if ! [[ "$HTTP_PORT" =~ ^[0-9]+$ ]] || [ "$HTTP_PORT" -lt 1 ] || [ "$HTTP_PORT" -gt 65535 ]; then
  fail "HTTP_PORT 无效：$HTTP_PORT（应为 1-65535）。"
fi
if ! [[ "$HTTPS_PORT" =~ ^[0-9]+$ ]] || [ "$HTTPS_PORT" -lt 1 ] || [ "$HTTPS_PORT" -gt 65535 ]; then
  fail "HTTPS_PORT 无效：$HTTPS_PORT（应为 1-65535）。"
fi
if [ "$SITE_URL" = "http://localhost" ]; then
  warn "SITE_URL 仍为 http://localhost，正式环境请改为服务器 IP 或域名。"
fi

SITE_SCHEME=""
SITE_HOST=""
if [[ "$SITE_URL" == https://* ]]; then
  SITE_SCHEME="https"
  SITE_HOST="${SITE_URL#https://}"
elif [[ "$SITE_URL" == http://* ]]; then
  SITE_SCHEME="http"
  SITE_HOST="${SITE_URL#http://}"
else
  fail "SITE_URL 必须以 http:// 或 https:// 开头：$SITE_URL"
fi
SITE_HOST="${SITE_HOST%%/*}"
SITE_HOST="${SITE_HOST%%:*}"
[ -z "$SITE_HOST" ] && fail "SITE_URL 缺少主机名：$SITE_URL"

if [ "$SITE_SCHEME" = "https" ]; then
  CERT_DIR="/etc/letsencrypt/live/${SITE_HOST}"
  # /etc/letsencrypt/live 通常为 root 700，使用 nginx 镜像以 root 身份校验只读挂载的证书
  if ! "${COMPOSE[@]}" run --rm --no-deps -T nginx sh -c "test -f '${CERT_DIR}/fullchain.pem' && test -f '${CERT_DIR}/privkey.pem'" >/dev/null 2>&1; then
    fail "未找到证书 ${CERT_DIR}/fullchain.pem（或 privkey.pem）。请先用 certbot 签发证书，见 deploy/README.md 的 HTTPS 章节。"
  fi
fi

log "环境变量校验通过（.env 权限 $(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo 600)）"

# ---------------------------------------------------------------------------
# 3. 构建并启动（或 --pull 模式拉取远程镜像）
# ---------------------------------------------------------------------------
if [ "$PULL_MODE" -eq 1 ] || [ "$NO_PULL_MODE" -eq 1 ]; then
  if [ -z "${CMS_IMAGE:-}" ] && [ -z "$(get_env CMS_IMAGE)" ]; then
    fail "远程镜像模式需要设置 CMS_IMAGE（例如 ghcr.io/owner/repo/cms:<sha>），可在环境变量或 .env 中配置。"
  fi
  if [ -z "${WEB_IMAGE:-}" ] && [ -z "$(get_env WEB_IMAGE)" ]; then
    fail "远程镜像模式需要设置 WEB_IMAGE（例如 ghcr.io/owner/repo/web:<sha>），可在环境变量或 .env 中配置。"
  fi
  if [ "$PULL_MODE" -eq 1 ]; then
    log "拉取远程镜像并启动服务（--pull 模式，不在服务器本地构建）…"
    "${COMPOSE[@]}" pull
  else
    log "使用服务器上已导入的镜像启动服务（--no-pull 模式，不拉取、不构建）…"
  fi
  "${COMPOSE[@]}" up -d --no-build
else
  log "启动数据库与 CMS，准备构建内容快照…"
  "${COMPOSE[@]}" up -d --build postgres cms
  cms_ready=0
  for _ in $(seq 1 60); do
    if "${COMPOSE[@]}" exec -T cms node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
      cms_ready=1
      break
    fi
    sleep 2
  done
  SNAPSHOT_FILE="../apps/web/src/data/content.snapshot.json"
  mkdir -p "$(dirname "$SNAPSHOT_FILE")"
  if [ "$cms_ready" -eq 1 ]; then
    log "生成构建快照（作品 SSG 与 CMS 不可用时的 SSR 兜底）…"
    if "${COMPOSE[@]}" exec -T cms node -e "(async()=>{const base='http://127.0.0.1:3000';const get=async(p)=>{const r=await fetch(base+p);if(!r.ok)throw new Error('HTTP '+r.status);return r.json()};const p=new URLSearchParams({'where[_status][equals]':'published',sort:'-publishedAt',limit:'100',depth:'1',locale:'zh'});const [products,posts,siteSettings]=await Promise.all([get('/api/products?'+p.toString()),get('/api/posts?'+p.toString()),get('/api/globals/site-settings?depth=0&locale=zh')]);process.stdout.write(JSON.stringify({generatedAt:new Date().toISOString(),products:products.docs||[],posts:posts.docs||[],siteSettings:siteSettings||{}}))})().catch(e=>{console.error(e);process.exit(1)})" > "$SNAPSHOT_FILE.tmp"; then
      mv "$SNAPSHOT_FILE.tmp" "$SNAPSHOT_FILE"
      log "构建快照已生成"
    else
      rm -f "$SNAPSHOT_FILE.tmp"
      warn "生成构建快照失败，将沿用已有快照或空数据继续构建。"
    fi
  else
    warn "CMS 未在预期时间内就绪，跳过构建快照。"
  fi
  log "开始构建并启动服务（首次构建需要几分钟）…"
  "${COMPOSE[@]}" up -d --build
fi

# nginx 配置为单文件 bind mount，文件替换后容器需重启才能加载最新配置
"${COMPOSE[@]}" restart nginx >/dev/null 2>&1 || warn "重启 nginx 失败，请手动执行 docker compose restart nginx"

# ---------------------------------------------------------------------------
# 4. 健康检查
# ---------------------------------------------------------------------------
if [ "$SITE_SCHEME" = "https" ]; then
  BASE_URL="https://${SITE_HOST}:${HTTPS_PORT}"
  CURL_RESOLVE=(--resolve "${SITE_HOST}:${HTTPS_PORT}:127.0.0.1")
else
  BASE_URL="http://127.0.0.1:${HTTP_PORT}"
  CURL_RESOLVE=()
fi

fetch_body() {
  local path="$1"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -m 5 "${CURL_RESOLVE[@]}" "${BASE_URL}${path}" 2>/dev/null || true
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O - --timeout=5 "${BASE_URL}${path}" 2>/dev/null || true
  else
    # 宿主机无 curl/wget 时，退回到 nginx 容器内部探测（仍会经过全部上游）
    if [ "$SITE_SCHEME" = "https" ]; then
      "${COMPOSE[@]}" exec -T nginx wget -q -O - --no-check-certificate "https://127.0.0.1${path}" 2>/dev/null || true
    else
      "${COMPOSE[@]}" exec -T nginx wget -q -O - "http://127.0.0.1${path}" 2>/dev/null || true
    fi
  fi
}

wait_for() {
  local path="$1" expect="$2" label="$3" body
  for _ in $(seq 1 60); do
    body="$(fetch_body "$path")"
    if [ -n "$body" ] && printf '%s' "$body" | grep -q -- "$expect"; then
      log "健康检查通过：${label}（${path}）"
      return 0
    fi
    sleep 2
  done
  warn "健康检查超时：${label}（${path}），期望包含：${expect}"
  return 1
}

log "等待服务就绪并执行健康检查…"
health_ok=1
wait_for "/" "左手人文" "前端首页" || health_ok=0
wait_for "/blog" "WRITING" "Astro SSR 文章列表" || health_ok=0
wait_for "/works" "WORKS" "作品静态页" || health_ok=0
wait_for "/about" "ABOUT" "关于页" || health_ok=0
wait_for "/healthz" '"service":"web"' "Astro 健康检查" || health_ok=0
wait_for "/api/health" '"service":"cms"' "Payload 健康检查" || health_ok=0
wait_for "/admin" "Payload" "Payload 后台" || health_ok=0

if [ "$SITE_SCHEME" = "https" ]; then
  log "检查 HTTP 自动跳转 HTTPS…"
  redirect_ok=0
  redirect_code=""
  redirect_location=""
  for _ in $(seq 1 30); do
    redirect_code="$(curl -s -o /dev/null -w '%{http_code}' -m 5 -H "Host: ${SITE_HOST}" "http://127.0.0.1:${HTTP_PORT}/" 2>/dev/null || true)"
    redirect_location="$(curl -s -o /dev/null -D - -m 5 -H "Host: ${SITE_HOST}" "http://127.0.0.1:${HTTP_PORT}/" 2>/dev/null | awk 'tolower($1)=="location:"{print $2}' | tr -d '\r' | tail -n 1 || true)"
    if [ "$redirect_code" = "301" ] && [ "$redirect_location" = "https://${SITE_HOST}/" ]; then
      log "HTTP 跳转检查通过：301 → https://${SITE_HOST}/"
      redirect_ok=1
      break
    fi
    sleep 2
  done
  if [ "$redirect_ok" -ne 1 ]; then
    warn "HTTP 跳转检查失败：期望 301 → https://${SITE_HOST}/（实际 code=${redirect_code:-?} location=${redirect_location:-?}）"
    health_ok=0
  fi
fi

if [ "$health_ok" -ne 1 ]; then
  warn "部分健康检查未通过，输出最近日志："
  "${COMPOSE[@]}" logs --tail=80 cms web nginx || true
  exit 1
fi

echo
PUBLIC_BASE="${SITE_URL%/}"
log "部署完成，全部健康检查通过。"
log "前端首页：${PUBLIC_BASE}/"
log "后台入口：${PUBLIC_BASE}/admin （首次访问会引导创建管理员）"
echo
"${COMPOSE[@]}" ps
