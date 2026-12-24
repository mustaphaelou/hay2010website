/**
 * The single door to content (spec: "Single content seam").
 *
 * Every page, the header, the drawer, the footer, the sitemap and metadata call
 * `getContentSource()` and never import a provider or a CMS client directly.
 * Ticket #29 adds the `cms` branch; the fixture provider stays the default so
 * the build gate needs no database.
 */
import {
  PRODUCTION_PUBLICATION_POLICIES,
  type PublicationPolicySet,
} from "@/lib/content/publication-policies"
import type { PublicationPolicy } from "@/lib/content/publication-decision"
import {
  getFixtureContentSource,
  getFixturePublicationPolicySet,
} from "@/lib/content/providers/fixture"
import type { ContentSource } from "@/lib/content/types"
import { readRuntimeConfig, type ContentMode } from "@/lib/runtime-config"

export {
  PRODUCTION_PUBLICATION_POLICIES,
  type PublicationPolicySet,
} from "@/lib/content/publication-policies"
export { getFixturePublicationPolicySet } from "@/lib/content/providers/fixture"

/** Provider selection: `fixture` (default) or `cms` (#29). */
export type ContentProviderName = ContentMode

/**
 * The effective provider. Runtime Config owns `CONTENT_SOURCE`, the unknown
 * value rule and the build-phase tolerance; this adapter only names the
 * configured result. There is deliberately no build-phase downgrade (#80): a
 * build renders no content, so the configured source is always the source.
 */
export function getContentProviderName(): ContentProviderName {
  return readRuntimeConfig().content.mode
}

/**
 * The active five-family Publication policy set.
 *
 * Production uses the fixed production declarations. Fixture mode selects the
 * fixture adapter's single scenario policy-set builder (ADR-0008): a fixture
 * scenario gate can simulate a later phase or a closed gate without weakening
 * production. This resolves from the provider name alone: it never initialises
 * the CMS client and never reads publication state, so the database-free proxy
 * can ask it on every request.
 */
export function getPublicationPolicySet(): PublicationPolicySet {
  return getContentProviderName() === "fixture"
    ? getFixturePublicationPolicySet()
    : PRODUCTION_PUBLICATION_POLICIES
}

/**
 * Compatibility per-family getter, retained until callers migrate to
 * `getPublicationPolicySet()` (#205–#208).
 */
export function getRubriquePublicationPolicy(): PublicationPolicy {
  return getPublicationPolicySet().rubrique
}

/**
 * Compatibility per-family getter, retained until callers migrate to
 * `getPublicationPolicySet()` (#205–#208).
 */
export function getRealisationPublicationPolicy(): PublicationPolicy {
  return getPublicationPolicySet().realisation
}

/**
 * Compatibility per-family getter, retained until callers migrate to
 * `getPublicationPolicySet()` (#205–#208).
 */
export function getDomainePublicationPolicy(): PublicationPolicy {
  return getPublicationPolicySet().domaine
}

/**
 * Compatibility per-family getter, retained until callers migrate to
 * `getPublicationPolicySet()` (#205–#208).
 */
export function getOffreEmploiPublicationPolicy(): PublicationPolicy {
  return getPublicationPolicySet()["offre-emploi"]
}

/**
 * Compatibility per-family getter, retained until callers migrate to
 * `getPublicationPolicySet()` (#205–#208).
 */
export function getActualitePublicationPolicy(): PublicationPolicy {
  return getPublicationPolicySet().actualite
}

let sourcePromise: Promise<ContentSource> | null = null

/**
 * Resolve the active content source once per process.
 *
 * The CMS provider is loaded through a dynamic `import()` on purpose: the
 * fixture build must never pull Payload, a database driver or `payload.config`
 * into the server bundle, and `npm test` must build without Postgres.
 */
export function getContentSource(): Promise<ContentSource> {
  sourcePromise ??= createContentSource()
  return sourcePromise
}

async function createContentSource(): Promise<ContentSource> {
  if (getContentProviderName() === "fixture") return getFixtureContentSource()

  const { getCmsContentSource } = await import("@/lib/content/providers/cms")
  return getCmsContentSource()
}
