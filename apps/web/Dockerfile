# syntax=docker/dockerfile:1
# Astro 前端镜像：构建静态产品页 + Node SSR 服务（首页、文章列表与文章页）
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.12.4 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/cms/package.json apps/cms/package.json
COPY packages/shared/package.json packages/shared/package.json
# 服务器位于国内，使用 npmmirror 镜像加速构建并避免官方源慢速/超时
RUN npm_config_registry=https://registry.npmmirror.com pnpm install --frozen-lockfile --filter @site/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @site/web build

FROM base AS runtime
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/web ./apps/web
COPY apps/web/docker-entrypoint.sh /usr/local/bin/web-entrypoint.sh
RUN chmod +x /usr/local/bin/web-entrypoint.sh
WORKDIR /app/apps/web
EXPOSE 4321
ENTRYPOINT ["/usr/local/bin/web-entrypoint.sh"]
