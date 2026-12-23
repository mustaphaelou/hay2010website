# syntax=docker/dockerfile:1
#
# Pinned Linux environment for the card browser gate and its visual baselines
# (ADR-0013). The same tag and digest runs as the CI `browser` job container.
# Chromium 161 / WebKit 27.2 are pre-installed at /ms-playwright; the repo's
# locked playwright-core 1.66.1 drives them. Ubuntu 24.04 (noble) base with
# the Playwright image's pinned fonts and browser dependencies.
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# The image's bundled Node runs the suite; the repo's locked dependencies are
# installed inside the image for Linux native binaries.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
