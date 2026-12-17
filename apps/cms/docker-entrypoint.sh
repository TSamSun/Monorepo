#!/bin/sh
set -eu

echo "[cms] 运行数据库迁移…"
./node_modules/.bin/payload migrate

echo "[cms] 启动 Payload（Next.js）…"
exec ./node_modules/.bin/next start -H 0.0.0.0 -p 3000
