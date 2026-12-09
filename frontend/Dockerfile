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
# The image optimiser is disabled (next.config.ts), so sharp is dead weight in the trace.
RUN npm run build \
 && rm -rf .next/standalone/node_modules/@img .next/standalone/node_modules/sharp

# Runtime: plain Alpine plus only the Node.js binary and the two C++ runtime libraries
# it links against, copied from the same pinned node image. Leaves out npm, yarn and
# corepack (about 25 MB) that the server never uses (AC-S09-10: image under 250 MB).
FROM alpine:3.23.8 AS runtime
# Pick up OS security fixes released after the base image was built (Trivy gate, S12).
RUN apk upgrade --no-cache
LABEL org.opencontainers.image.source="https://github.com/carcruz/dx-content-platform" \
      org.opencontainers.image.description="Knowledge Hub frontend and API v1"
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /usr/lib/libstdc++.so.6* /usr/lib/libgcc_s.so.1 /usr/lib/
RUN addgroup -g 1000 node && adduser -u 1000 -G node -s /bin/sh -D node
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
