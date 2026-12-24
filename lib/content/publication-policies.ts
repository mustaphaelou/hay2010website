/**
 * The cohesive five-family Publication policy set (ADR-0008, #203/#204).
 *
 * One value carries the active policy for every Publication family so a
 * consumer reads the whole policy set through one seam instead of picking
 * ten family-specific getters. The production set is the fixed default;
 * fixture mode selects the fixture adapter's single scenario policy-set
 * builder through `lib/content/index.ts`. Only the fixture adapter may supply
 * a scenario policy, and it can never weaken a production gate.
 */
import {
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  type PublicationFamily,
  type PublicationPolicy,
} from "./publication-decision"

/** Every family's active Publication policy declaration. */
export type PublicationPolicySet = Readonly<
  Record<PublicationFamily, PublicationPolicy>
>

/** The fixed production policy set — the default for every production consumer. */
export const PRODUCTION_PUBLICATION_POLICIES: PublicationPolicySet = {
  rubrique: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  domaine: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  realisation: PRODUCTION_REALISATION_PUBLICATION_POLICY,
  actualite: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  "offre-emploi": PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
}
