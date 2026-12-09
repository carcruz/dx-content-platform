# syntax=docker/dockerfile:1.7
# Next.js frontend + /api/v1 backend-for-frontend (specs S07, S09).
# Three stages: install deps, build standalone output, minimal non-root runtime.

FROM node:24.23.0-alpine3.23 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

FROM node:24.23.0-alpine3.23 AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24.23.0-alpine3.23 AS runtime
LABEL org.opencontainers.image.source="https://github.com/carcruz/dx-content-platform" \
      org.opencontainers.image.description="Knowledge Hub frontend and API v1"
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -q --spider http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
