# syntax=docker/dockerfile:1.7
# PLACEHOLDER (Wave 0): a minimal, healthy stand-in so the stack and the test
# harness can run before Next.js lands. Replaced entirely by spec S09
# (docs/specs/S09-frontend-browse.md).
FROM node:24.23.0-alpine3.23

LABEL org.opencontainers.image.source="https://github.com/carcruz/dx-content-platform" \
      org.opencontainers.image.description="Knowledge Hub frontend (placeholder)"

ENV NODE_ENV=production
WORKDIR /app
COPY --chown=root:root placeholder/server.mjs ./server.mjs

USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
  CMD wget -q --spider http://localhost:3000/api/health || exit 1
CMD ["node", "server.mjs"]
