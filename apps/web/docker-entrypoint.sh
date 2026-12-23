#!/bin/sh
set -eu

# 将 Astro 构建出的静态产物同步到共享卷，由 Nginx 直接对外提供。
mkdir -p /srv/static
# 首页已改为 SSR；清理共享卷中历史构建遗留的静态首页，避免被直接访问到旧快照。
rm -f /srv/static/index.html
cp -a /app/apps/web/dist/client/. /srv/static/

exec node /app/apps/web/dist/server/entry.mjs
