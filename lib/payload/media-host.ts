/**
 * Public origin of the media bucket — the Cloudflare custom domain that fronts
 * Cloudflare R2 (`docs/hosting/deployment-decision.md`, media row).
 *
 * This constant exists because `next.config.ts` needs the hostname at **build**
 * time (`images.remotePatterns`), while the runtime origin comes from
 * `S3_PUBLIC_URL`. The Dockerfile deliberately scrubs every `S3_*` variable
 * before `npm run build`, so `readRuntimeConfig()` is not available to the
 * config and the value cannot be derived from the environment.
 *
 * Consequences, both deliberate:
 *
 * - Changing the media host is a code change plus a redeploy, not an env-only
 *   change. That is the price of `next/image` refusing unconfigured hosts.
 * - `tests/architecture.test.ts` asserts that `.env.example` advertises this
 *   exact origin, so the two cannot drift apart silently.
 *
 * Keep this module dependency-free: `next.config.ts` imports it, and importing
 * the Payload storage config from a build-time config file would pull the whole
 * runtime contract (and its fail-closed throw) into `next build`.
 */

/** Hostname only, no scheme: what `images.remotePatterns` wants. */
export const MEDIA_PUBLIC_HOST = "media.hay2010.eguidar.com"

/** The absolute public origin, for docs, tests and `.env.example`. */
export const MEDIA_PUBLIC_ORIGIN = `https://${MEDIA_PUBLIC_HOST}`
