#!/bin/sh
set -eu

# 将 Astro 构建出的静态产物同步到共享卷，由 Nginx 直接对外提供。
mkdir -p /srv/static
cp -a /app/apps/web/dist/client/. /srv/static/

exec node /app/apps/web/dist/server/entry.mjs
