/**
 * The Domaine d'activité registry — code-owned slugs and labels.
 *
 * Like the rubrique registry this module is pure data: no Next.js, Payload,
 * content seam or publication-policy import. It owns identity and structure
 * only (the five canonical slugs, the CDC labels, the slug→label lookup). The
 * code-owned Domaine gate, the blocker codes and their admin-facing messages
 * live in the pure Publication decision `lib/content/publication-decision.ts`
 * (ADR-0008); the Payload content map re-exports these keys for the schema and
 * the admin panel.
 */
import type { DomainSlug } from "../content/types"

export interface DomaineEntry {
  /** Canonical route slug, also the Postgres enum value (developer-only). */
  readonly slug: DomainSlug
  /** Full CDC title. */
  readonly label: string
}

/** The five domain records the schema accepts, in CDC order. */
export const DOMAINE_KEYS: readonly DomaineEntry[] = [
  { slug: "eclairage-public", label: "Éclairage public" },
  { slug: "installations-electriques", label: "Installations électriques" },
  {
    slug: "infrastructures-reseaux-electriques",
    label: "Infrastructures et réseaux électriques",
  },
  { slug: "energies-renouvelables", label: "Énergies renouvelables et solaire" },
  {
    slug: "fourniture-equipements",
    label: "Fourniture d’équipements et de matériel",
  },
]

const DOMAINE_SLUGS: ReadonlySet<string> = new Set(
  DOMAINE_KEYS.map((entry) => entry.slug)
)

/**
 * Is this a code-owned Domaine slug? Unknown slugs are not a semantic subject:
 * callers validate membership BEFORE any content-source read (the CMS `slug`
 * column is a Postgres enum) and never ask the decision about them.
 */
export function isDomaineSlug(slug: string): slug is DomainSlug {
  return DOMAINE_SLUGS.has(slug)
}

/** The registry entry of a slug, or `undefined` for an unknown slug. */
export function findDomaineEntry(slug: string): DomaineEntry | undefined {
  return DOMAINE_KEYS.find((entry) => entry.slug === slug)
}
