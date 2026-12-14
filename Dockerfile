# syntax=docker/dockerfile:1.7
FROM node:24.20.0-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV COREPACK_HOME=/corepack
ENV PATH=$PNPM_HOME:$PATH
RUN mkdir -p "$PNPM_HOME" "$COREPACK_HOME" \
  && corepack enable \
  && corepack prepare pnpm@10.33.0 --activate \
  && chmod -R a+rX "$PNPM_HOME" "$COREPACK_HOME"
WORKDIR /app

FROM base AS dependencies
COPY package.json pnpm-lock.yaml .npmrc .pnpmfile.cjs ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS development
ENV NODE_ENV=development
COPY . .
EXPOSE 3000
CMD ["pnpm", "dev", "--hostname", "0.0.0.0"]

FROM dependencies AS builder
COPY . .
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=mysql://build:build@127.0.0.1:3306/build
ENV BETTER_AUTH_SECRET=build-only-secret-not-used-at-runtime-32chars
ENV BETTER_AUTH_URL=http://localhost:3000
ENV SMTP_HOST=localhost
ENV SMTP_FROM=build@polo.local
ENV S3_ENDPOINT=http://localhost:9000
ENV S3_BUCKET=polo-desk-build
ENV S3_ACCESS_KEY=build
ENV S3_SECRET_KEY=build-only
ENV CLAMAV_ENABLED=true
ENV CLAMAV_REQUIRED=true
RUN pnpm build

FROM node:24.20.0-bookworm-slim AS production
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
CMD ["node", "server.js"]

FROM dependencies AS task-runtime
RUN groupadd --system --gid 1002 polo && useradd --system --create-home --uid 1002 --gid polo polo
COPY --chown=polo:polo . .
ENV NODE_ENV=production
USER polo

FROM task-runtime AS worker
CMD ["pnpm", "worker"]

FROM task-runtime AS migrator
CMD ["pnpm", "db:migrate"]
