/**
 * The single door to content (spec: "Single content seam").
 *
 * Every page, the header, the drawer, the footer, the sitemap and metadata call
 * `getContentSource()` and never import a provider or a CMS client directly.
 * Ticket #29 adds the `cms` branch; the fixture provider stays the default so
 * the build gate needs no database.
 */
import {
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  type PublicationPolicy,
} from "@/lib/content/publication-decision"
import {
  getFixtureActualitePublicationPolicy,
  getFixtureContentSource,
  getFixtureDomainePublicationPolicy,
  getFixtureOffreEmploiPublicationPolicy,
  getFixtureRealisationPublicationPolicy,
  getFixtureRubriquePublicationPolicy,
} from "@/lib/content/providers/fixture"
import type { ContentSource } from "@/lib/content/types"
import { readRuntimeConfig, type ContentMode } from "@/lib/runtime-config"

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
 * The active rubrique Publication policy.
 *
 * Production uses the fixed policy declaration. The fixture adapter is the
 * only source allowed to supply a test-only scenario policy (a fixture gate
 * map simulates a later phase or a closed gate without weakening production).
 * This resolves from the provider name alone: it never initialises the CMS
 * client and never reads publication state, so the database-free proxy can ask
 * it on every request.
 */
export function getRubriquePublicationPolicy(): PublicationPolicy {
  return getContentProviderName() === "fixture"
    ? getFixtureRubriquePublicationPolicy()
    : PRODUCTION_RUBRIQUE_PUBLICATION_POLICY
}

/**
 * The active Réalisation Publication policy.
 *
 * Same contract as the rubrique policy: production uses the fixed policy
 * declaration, and only the fixture adapter supplies the test-only scenario
 * policy (its gate map simulates a closed or later-phase Réalisation family).
 * It reads no publication state, so the database-free proxy can ask it.
 */
export function getRealisationPublicationPolicy(): PublicationPolicy {
  return getContentProviderName() === "fixture"
    ? getFixtureRealisationPublicationPolicy()
    : PRODUCTION_REALISATION_PUBLICATION_POLICY
}

/**
 * The active Domaine d'activité Publication policy.
 *
 * Same rule as the rubrique policy: production gets the fixed declaration
 * (including the code-owned Domaine gate); only the fixture adapter supplies
 * the test-only scenario policy that can simulate a later phase. Resolves
 * from the provider name alone — no CMS client, no publication state — so the
 * database-free proxy can ask it on every request.
 */
export function getDomainePublicationPolicy(): PublicationPolicy {
  return getContentProviderName() === "fixture"
    ? getFixtureDomainePublicationPolicy()
    : PRODUCTION_DOMAINE_PUBLICATION_POLICY
}

/**
 * The active offre d'emploi Publication policy: the fixed production policy,
 * or the fixture adapter's test-only scenario gate map. Never reads state and
 * never initialises the CMS client.
 */
export function getOffreEmploiPublicationPolicy(): PublicationPolicy {
  return getContentProviderName() === "fixture"
    ? getFixtureOffreEmploiPublicationPolicy()
    : PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
}

/**
 * The active Actualité Publication policy: the fixed production policy (whose
 * code-owned family gate is closed at launch), or the fixture adapter's
 * test-only family gate for a later-phase scenario.
 */
export function getActualitePublicationPolicy(): PublicationPolicy {
  return getContentProviderName() === "fixture"
    ? getFixtureActualitePublicationPolicy()
    : PRODUCTION_ACTUALITE_PUBLICATION_POLICY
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
