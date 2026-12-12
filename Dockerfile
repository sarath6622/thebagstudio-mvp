# The Bag Studio in Docker (docs/context/docker.md). Used by compose.yaml; Vercel doesn't use this file.
# Debian slim, not Alpine: Prisma's engine and sharp ship ready-made binaries for it.

FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Dependencies. --ignore-scripts: the "prepare" script installs git hooks (there's no git in here);
# Prisma's client is generated explicitly below instead of by "postinstall".
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# Tools image: database migrations (default command) and the sample-data seed.
FROM deps AS tools
COPY prisma ./prisma
COPY tsconfig.json ./
RUN npx prisma generate
CMD ["npx", "prisma", "migrate", "deploy"]

# Build the app as a standalone server (next.config.ts turns that on when DOCKER_BUILD=1).
FROM deps AS builder
COPY . .
RUN npx prisma generate && DOCKER_BUILD=1 npx next build

# What runs: only the standalone server, static files and public/, as the unprivileged "node" user.
FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Photos are saved here when there's no Vercel Blob token (compose mounts a volume on it).
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
