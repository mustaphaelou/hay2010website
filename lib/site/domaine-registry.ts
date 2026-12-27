/**
 * The Domaine d'activité registry — code-owned slugs and labels.
 *
 * Like the rubrique registry this module is pure data: no Next.js, Payload,
 * content seam or publication-policy import. It owns identity and structure
 * only (the six canonical slugs, the labels, the slug→label lookup). The
 * blocker codes and their admin-facing messages live in the pure Publication
 * decision `lib/content/publication-decision.ts` (ADR-0008); the Payload
 * content map re-exports these keys for the schema and the admin panel.
 */
import type { DomainSlug } from "../content/types"

export interface DomaineEntry {
  /** Canonical route slug, also the Postgres enum value (developer-only). */
  readonly slug: DomainSlug
  /** Full CDC title. */
  readonly label: string
}

/** The six domain records the schema accepts, in editorial order. */
export const DOMAINE_KEYS: readonly DomaineEntry[] = [
  { slug: "electricite-reseaux", label: "Électricité & réseaux" },
  { slug: "eclairage", label: "Éclairage" },
  { slug: "energies-renouvelables", label: "Énergies renouvelables" },
  {
    slug: "fourniture-integration-solutions-techniques",
    label: "Fourniture & intégration de solutions techniques",
  },
  { slug: "froid-climatisation", label: "Froid & climatisation" },
  { slug: "maintenance-renovation", label: "Maintenance & rénovation" },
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
