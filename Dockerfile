# syntax=docker/dockerfile:1
#
# HAY2010 — production image.
#
# Decision: docs/hosting/deployment-decision.md §5. One ARM64 image, built in CI
# on `ubuntu-24.04-arm` (no QEMU, never `--platform=linux/amd64`), pushed to GHCR
# and pulled by Coolify. This file is architecture-neutral: it builds natively for
# whatever architecture the builder runs. `REQUIRE_ARM64=1` (set by CI) fails the
# build when the runner is not arm64, so a mislabelled runner cannot publish an
# amd64 image for an ARM64 host.
#
# Base image: node:22-bookworm-slim, pinned by manifest-list digest. On
# 2026-12-19 that digest resolved to Node 22.24.0 and npm 10.9.9. Payload 3
# requires Node >= 22.23.5: `package.json` engines keeps that floor, and
# `.nvmrc` / CI use the exact resolved version — move all three with the digest.
# Debian/glibc, not Alpine, so the prebuilt `sharp`/`@tailwindcss/oxide`/
# `@next/swc` binaries are used.

# ---------------------------------------------------------------------------
# Dependencies — full install (build needs devDependencies: TypeScript/Tailwind).
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

# ---------------------------------------------------------------------------
# Build — emits .next/standalone (only because NEXT_STANDALONE=1 is set).
#
# Hermetic by construction (#80): every public route is request-time
# (`force-dynamic`), so `npm run build` never reads a content provider, a
# database or the site origin. Runtime-only variables are deliberately NOT
# declared as ARG/ENV here — Coolify exposes application variables to the image
# build, and a `NEXT_PUBLIC_SERVER_URL` or `APP_VERSION` ARG would both leak
# runtime values into compilation and bust the build cache whenever the origin
# or the commit SHA changes.
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_STANDALONE=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Guard against a mislabelled runner publishing an amd64 image for an arm64 host.
ARG REQUIRE_ARM64=0
# Second layer of defence after the dynamic-rendering seam: scrub every
# runtime-only variable around `npm run build`, so a variable Coolify injects
# into the build cannot reach Next.js compilation. Secrets never enter an image
# layer; only the local build environment of this RUN is cleaned.
RUN set -eu; \
    unset CONTENT_SOURCE CONTENT_SCENARIO DATABASE_URL PAYLOAD_SECRET \
          BETTER_AUTH_SECRET CLIENT_PORTAL_SOURCE CLIENT_AUTH_SECRET \
          ODOO_URL ODOO_DATABASE ODOO_API_KEY \
          GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET \
          LINKEDIN_CLIENT_ID LINKEDIN_CLIENT_SECRET FACEBOOK_CLIENT_ID \
          FACEBOOK_CLIENT_SECRET \
          NEXT_PUBLIC_SERVER_URL SITE_ENV FORMS_ENABLED \
          S3_BUCKET S3_ENDPOINT S3_REGION S3_ACCESS_KEY_ID \
          S3_SECRET_ACCESS_KEY S3_PUBLIC_URL; \
    node -e "if (process.env.REQUIRE_ARM64 === '1' && process.arch !== 'arm64') { console.error('expected arm64, got ' + process.arch); process.exit(1) }"; \
    npm run build

# ---------------------------------------------------------------------------
# Migrator — NOT part of the runtime image.
#
# With `output: "standalone"` the deployed image contains only traced runtime
# files: no Payload CLI, no `payload.config.ts`, no migration files. So Payload
# migrations cannot run in the app image and must never run on app start
# (decision §6 item 3). When #29/#30 land, build this stage as a separate tag and run
# it once before the new app container takes traffic:
#
#   docker build --target migrator -t <image>:<sha>-migrate .
#   docker run --rm --env-file … <image>:<sha>-migrate node node_modules/payload/bin.js migrate
#
# Based directly on `deps`, not `builder` (#80): building this target never
# compiles Next.js, never waits on `next build` and takes zero build arguments,
# so a migration image stays decoupled from the release and the site origin.
#
# Keep it before the runtime stage: the last stage is the default build target.
# ---------------------------------------------------------------------------
FROM deps AS migrator
WORKDIR /app
COPY . .
ENV NODE_ENV=production
# The migrator runs `node node_modules/payload/bin.js migrate` directly, so it
# needs neither the base image's bundled npm/corepack/yarn trees (whose nested
# dependencies carry CVEs such as cross-spawn 7.0.6) nor the legacy esbuild
# 0.25.12 (Go 1.23.12) binaries nested under drizzle-kit and
# @esbuild-kit/core-utils. Top-level esbuild stays intact for tsx when loading
# migrations/*.ts; local dev and builder still keep the full deps stage.
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-v* \
           /app/node_modules/drizzle-kit/node_modules/esbuild \
           /app/node_modules/drizzle-kit/node_modules/@esbuild \
           /app/node_modules/@esbuild-kit/core-utils/node_modules/esbuild \
           /app/node_modules/@esbuild-kit/core-utils/node_modules/@esbuild \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
          /usr/local/bin/yarn /usr/local/bin/yarnpkg
CMD ["node", "node_modules/payload/bin.js", "migrate"]

# ---------------------------------------------------------------------------
# Runtime — non-root, standalone server only, no build toolchain.
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN groupadd --system --gid 1001 nodejs \
 && useradd --system --uid 1001 --gid nodejs --home-dir /app nextjs \
 && mkdir -p /app/.next/cache \
 && chown -R nextjs:nodejs /app \
 && rm -rf /usr/local/lib/node_modules /opt/yarn-v* \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
          /usr/local/bin/yarn /usr/local/bin/yarnpkg

# The runtime command is `node server.js`: no package manager is invoked here.
# Removing the base image's bundled npm/corepack/yarn trees keeps their
# dependency CVEs and unused binaries out of the shipped runtime image.

# standalone output = server.js + traced node_modules. Next does not copy
# .next/static or public into it, so they are added here.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Release metadata belongs after the copied build outputs: bumping the commit
# SHA must invalidate nothing but this last layer, so the standalone/static/
# public layers stay cached across deploys. `/api/health` reads it at runtime.
ARG APP_VERSION="dev"
ENV APP_VERSION=${APP_VERSION}

USER nextjs
EXPOSE 3000

# The runtime image has no curl/wget, so the probe uses node's fetch.
# Either keep Coolify's dashboard health check disabled (Docker then uses this
# HEALTHCHECK) or configure a Coolify CMD check with the same command.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server.js"]
