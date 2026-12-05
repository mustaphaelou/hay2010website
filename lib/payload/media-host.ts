/**
 * Public origin of the media bucket — the Cloudflare custom domain that fronts
 * Cloudflare R2 (`docs/hosting/deployment-decision.md`, media row).
 *
 * The runtime origin comes from `S3_PUBLIC_URL`; this build-time constant is the
 * one every artifact is pinned to, so a drift between the bucket's public URL,
 * the operator template and the documentation fails a structural test instead of
 * silently breaking images. It is no longer an `images.remotePatterns` entry:
 * media is kept out of the Next image optimizer on purpose (ADR-0004), and the
 * hero serves the stored derivative directly.
 *
 * Consequence, deliberate:
 *
 * - Changing the media host is a code change plus a redeploy, not an env-only
 *   change: `tests/architecture.test.ts` asserts that `.env.example` advertises
 *   this exact origin, so the two cannot drift apart silently.
 *
 * Keep this module dependency-free: importing the Payload storage config here
 * would pull the whole runtime contract (and its fail-closed throw) into any
 * build-time consumer.
 */

/** Hostname only, no scheme. */
export const MEDIA_PUBLIC_HOST = "media.hay2010.eguidar.com"

/** The absolute public origin, for docs, tests and `.env.example`. */
export const MEDIA_PUBLIC_ORIGIN = `https://${MEDIA_PUBLIC_HOST}`
