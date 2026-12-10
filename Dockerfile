FROM node:22-alpine AS base
RUN npm install -g corepack@latest && corepack prepare pnpm@11.24.0 --activate

# Install dependencies
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ ./patches/
RUN corepack pnpm install --frozen-lockfile

# Build both client (vite) and server (esbuild)
# vite builds React into dist/public, esbuild compiles Express into dist/index.js
# VITE_* must be present at build time; Railway injects them via railway.toml [build.buildArgs].
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG VITE_APP_ID
ARG VITE_APP_TITLE
ARG VITE_APP_LOGO
ARG VITE_GOOGLE_MAPS_API_KEY
ARG VITE_STRIPE_PUBLISHABLE_KEY
ENV VITE_APP_ID=$VITE_APP_ID \
    VITE_APP_TITLE=$VITE_APP_TITLE \
    VITE_APP_LOGO=$VITE_APP_LOGO \
    VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY \
    VITE_STRIPE_PUBLISHABLE_KEY=$VITE_STRIPE_PUBLISHABLE_KEY
RUN NODE_ENV=production corepack pnpm build

# Production runtime
FROM node:22-alpine AS runner
RUN npm install -g corepack@latest && corepack prepare pnpm@11.24.0 --activate
# Studio request-scoped MP4/clip rendering and persistent subtitle fonts.
# Existing build, dependencies, runtime settings and launch command are retained.
RUN apk add --no-cache ffmpeg fontconfig font-dejavu font-liberation
# Enforce bounded FFmpeg resource usage; fail image build if prlimit is absent.
RUN apk add --no-cache util-linux && command -v prlimit
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ ./patches/
RUN corepack pnpm install --frozen-lockfile --prod
COPY --from=builder /app/dist ./dist
# One-time Manus storage copy (run by setting MANUS_STORAGE_MIGRATION; see docs/LEAVING_MANUS.md)
COPY scripts/migrate-manus-storage.mjs ./scripts/migrate-manus-storage.mjs
# One-time Manus database copy (run by setting MANUS_DB_COPY; see docs/LEAVING_MANUS.md)
COPY scripts/copy-manus-database.mjs ./scripts/copy-manus-database.mjs
# Full schema used by the one-time Manus import page (/__manus-import)
COPY server/lib/course360-full-schema.sql ./server/lib/course360-full-schema.sql
EXPOSE 3000
CMD ["node", "dist/index.js"]
