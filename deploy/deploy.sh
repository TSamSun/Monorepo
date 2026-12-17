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
  HTTP_PORT          对外端口，默认 80
  CMS_IMAGE / WEB_IMAGE  使用远程镜像时设置（默认本地构建）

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
if [ "$SITE_URL" = "http://localhost" ]; then
  warn "SITE_URL 仍为 http://localhost，正式环境请改为服务器 IP 或域名。"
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
  log "开始构建并启动服务（首次构建需要几分钟）…"
  "${COMPOSE[@]}" up -d --build
fi

# ---------------------------------------------------------------------------
# 4. 健康检查
# ---------------------------------------------------------------------------
BASE_URL="http://127.0.0.1:${HTTP_PORT}"

fetch_body() {
  local path="$1"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -m 5 "${BASE_URL}${path}" 2>/dev/null || true
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O - --timeout=5 "${BASE_URL}${path}" 2>/dev/null || true
  else
    # 宿主机无 curl/wget 时，退回到 nginx 容器内部探测（仍会经过全部上游）
    "${COMPOSE[@]}" exec -T nginx wget -q -O - "http://127.0.0.1${path}" 2>/dev/null || true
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
wait_for "/" "个人站" "前端首页" || health_ok=0
wait_for "/blog" "博客模块" "Astro SSR 占位页" || health_ok=0
wait_for "/healthz" '"service":"web"' "Astro 健康检查" || health_ok=0
wait_for "/api/health" '"service":"cms"' "Payload 健康检查" || health_ok=0
wait_for "/admin" "Payload" "Payload 后台" || health_ok=0

if [ "$health_ok" -ne 1 ]; then
  warn "部分健康检查未通过，输出最近日志："
  "${COMPOSE[@]}" logs --tail=80 cms web nginx || true
  exit 1
fi

echo
if [ "$HTTP_PORT" = "80" ]; then
  PUBLIC_BASE="http://<服务器IP或域名>"
else
  PUBLIC_BASE="http://<服务器IP或域名>:${HTTP_PORT}"
fi
log "部署完成，全部健康检查通过。"
log "前端首页：${PUBLIC_BASE}/ （SITE_URL=${SITE_URL}）"
log "后台入口：${PUBLIC_BASE}/admin （首次访问会引导创建管理员）"
echo
"${COMPOSE[@]}" ps
