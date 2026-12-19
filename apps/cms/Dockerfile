# syntax=docker/dockerfile:1
# Payload 3 CMS 镜像（Next.js 运行时）
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.12.4 --activate
WORKDIR /app

FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/cms/package.json apps/cms/package.json
COPY packages/shared/package.json packages/shared/package.json
# 服务器位于国内，使用 npmmirror 镜像加速构建并避免官方源慢速/超时
RUN npm_config_registry=https://registry.npmmirror.com pnpm install --frozen-lockfile --filter @site/cms...
COPY packages/shared packages/shared
COPY apps/cms apps/cms
# 构建阶段仅需占位值，真实密钥由运行时环境变量注入
ARG PAYLOAD_SECRET=build-time-placeholder-secret-0123456789
ARG DATABASE_URL=postgres://build:build@127.0.0.1:5432/build
ENV PAYLOAD_SECRET=$PAYLOAD_SECRET
ENV DATABASE_URL=$DATABASE_URL
RUN pnpm --filter @site/cms build

FROM base AS runtime
# SVG 转 PNG 需要中文字体，否则 AI 生成的 SVG 中文标签会渲染成方块或空白
RUN apt-get update \
  && apt-get install -y --no-install-recommends fontconfig fonts-noto-cjk \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/cms ./apps/cms
COPY apps/cms/docker-entrypoint.sh /usr/local/bin/cms-entrypoint.sh
RUN chmod +x /usr/local/bin/cms-entrypoint.sh
WORKDIR /app/apps/cms
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/cms-entrypoint.sh"]
