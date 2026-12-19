/**
 * Admin dashboard panels (#30) — two read-only blocks above Payload's default
 * dashboard:
 *
 * 1. **Décision de publication — barrières et conditions** (#170) — the
 *    canonical staff view of the production publication policies. Its rows
 *    come from `publicationStaffRules()` in the pure publication-decision
 *    module, which evaluates the same production policy as routes, listings
 *    and sitemap and separates code-owned blockers (a developer must open)
 *    from publication-state conditions (the Administrateur's publish action).
 *    This component writes no gate reason, keeps no gate array and imports no
 *    provider, so no CMS record or admin edit can change what it says.
 *
 * 2. **Constantes code-owned** — the identity block, conditioned elements,
 *    navigation labels and SEO defaults the owner may copy but must ask the
 *    developer to change. None of them is a Payload field, which is what makes
 *    them untouchable from the admin (content model §3).
 *
 * The conditioned-element rows come from the module's audit
 * (`lib/content/conditioned.ts`), the same computation the public filter uses:
 * the dashboard shows the derived state, the missing requirement labels, the
 * declared validity ends and the recorded Preuves. It never prints its own
 * verdict, and there is no `live` flag to read (ADR-0005). The F-113 careers
 * row uses `careersChannelEligibility` over the module's one closed channel —
 * the same adapter the public careers page and the jobs hook use.
 *
 * The component is a server component wired through
 * `admin.components.beforeDashboard`; it imports only literal modules (no
 * database, no content seam), so it renders identically before and after any
 * content change. Regenerate the import map after touching it:
 * `npm run generate:importmap`.
 */
import {
  CAREERS_CHANNEL_CLOSED,
  auditConditionedElements,
  careersChannelEligibility,
  type ConditionedRequirement,
} from "@/lib/content/conditioned"
import {
  publicationStaffRules,
  type BlockerSource,
  type PublicationFamily,
  type PublicationStaffRule,
} from "@/lib/content/publication-decision"
import { COMPANY } from "@/lib/site/company"
import { getSiteOrigin } from "@/lib/seo/site"
import { NOT_FOUND_TITLE } from "@/lib/site/site"
import {
  RUBRIQUE_LABELS,
  RUBRIQUE_TIERS,
} from "@/lib/payload/content-map"

const panelStyle: React.CSSProperties = {
  border: "1px solid var(--theme-elevation-150)",
  borderRadius: "4px",
  marginBottom: "24px",
  padding: "20px 24px",
  background: "var(--theme-elevation-0)",
}

const headingStyle: React.CSSProperties = {
  fontSize: "16px",
  fontWeight: 600,
  margin: "0 0 4px",
}

const introStyle: React.CSSProperties = {
  fontSize: "13px",
  margin: "0 0 16px",
  opacity: 0.8,
}

const tableStyle: React.CSSProperties = {
  borderCollapse: "collapse",
  fontSize: "13px",
  width: "100%",
}

const cellStyle: React.CSSProperties = {
  borderTop: "1px solid var(--theme-elevation-100)",
  padding: "8px 10px 8px 0",
  textAlign: "left",
  verticalAlign: "top",
}

const mutedStyle: React.CSSProperties = { opacity: 0.75 }

/** Presentation labels for the five publication-decision families (#170). */
const FAMILY_LABELS: Readonly<Record<PublicationFamily, string>> = {
  rubrique: "Rubriques et Pages utilitaires",
  domaine: "Domaines d’activité",
  realisation: "Réalisations",
  "offre-emploi": "Offres d’emploi",
  actualite: "Actualités",
}

/**
 * Render one family's canonical rules verbatim. `source` is the only thing the
 * panel decides: it labels the section, never rewrites the policy's message.
 */
function RuleTable({
  rules,
  source,
}: {
  readonly rules: readonly PublicationStaffRule[]
  readonly source: BlockerSource
}) {
  return (
    <table style={tableStyle} data-publication-source={source}>
      <thead>
        <tr>
          <th style={cellStyle}>Sujet</th>
          <th style={cellStyle}>Code</th>
          <th style={cellStyle}>Message de la décision</th>
        </tr>
      </thead>
      <tbody>
        {rules.map((rule, index) => (
          <tr key={`${rule.code}-${rule.subjectLabel}-${index}`}>
            <td style={cellStyle}>{rule.subjectLabel}</td>
            <td style={cellStyle}>
              <code>{rule.code}</code>
            </td>
            <td style={cellStyle}>{rule.message}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A read-only key/value reference list. */
function ReferenceList({ items }: { readonly items: ReadonlyArray<[string, string]> }) {
  return (
    <dl style={{ display: "grid", fontSize: "13px", gap: "6px 16px", gridTemplateColumns: "max-content 1fr", margin: 0 }}>
      {items.map(([term, value]) => (
        <div key={`${term}-${value}`} style={{ display: "contents" }}>
          <dt style={mutedStyle}>{term}</dt>
          <dd style={{ margin: 0 }}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The unmet-requirement list shared by the conditioned-element audit and the
 * F-113 careers row: one rendering of the same derived decision, so the two
 * panels cannot drift. A requirement that declares a validity end prints it;
 * the channel requirements declare none, so their row is unchanged.
 */
function MissingRequirementList({
  missing,
  expired = [],
  keyPrefix = "missing",
}: {
  readonly missing: readonly ConditionedRequirement[]
  readonly expired?: readonly ConditionedRequirement[]
  readonly keyPrefix?: string
}) {
  return (
    <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>
      {missing.map((requirement) => (
        <li key={`${keyPrefix}-${requirement.id}`}>
          {requirement.label} — {requirement.registerReference}
          {requirement.validUntil
            ? ` (fin de validité : ${requirement.validUntil})`
            : ""}
        </li>
      ))}
      {expired.map((requirement) => (
        <li key={`${keyPrefix}-expired-${requirement.id}`}>
          {requirement.label} — preuve expirée
        </li>
      ))}
    </ul>
  )
}

export function DashboardPanels() {
  const siteOrigin = getSiteOrigin()
  const conditionedElements = auditConditionedElements()
  // F-113 input: the same closed constant the CMS provider returns (never a fixture scenario).
  const careersEligibility = careersChannelEligibility(CAREERS_CHANNEL_CLOSED)
  const publicationFamilies = publicationStaffRules()

  return (
    <div>
      <section style={panelStyle} aria-labelledby="hay-publication-rules-title">
        <h2 id="hay-publication-rules-title" style={headingStyle}>
          Décision de publication — barrières et conditions
        </h2>
        <p style={introStyle}>
          Ces lignes sont calculées par la décision de publication
          (lib/content/publication-decision.ts) à partir des politiques de
          production, les mêmes que celles appliquées aux routes, aux listes et
          au sitemap. Une barrière « Code-owned » ne s’ouvre que par une
          modification de code, à demander au développeur. Une condition
          « État de publication » suit l’état de publication (révision
          publiée, document de page, état de la fiche) que l’action Publier ou
          Dépublier de l’Administrateur change.
        </p>

        {publicationFamilies.map((group) => {
          const headingId = `hay-publication-rules-${group.family}`
          return (
            <section
              key={group.family}
              aria-labelledby={headingId}
              data-publication-family={group.family}
              style={{
                borderTop: "1px solid var(--theme-elevation-100)",
                marginTop: "20px",
                paddingTop: "4px",
              }}
            >
              <h3
                id={headingId}
                style={{ ...headingStyle, fontSize: "14px", marginTop: "12px" }}
              >
                {FAMILY_LABELS[group.family]}
              </h3>
              <h4 style={{ fontSize: "13px", margin: "12px 0 6px" }}>
                Barrières code-owned — le développeur doit ouvrir
              </h4>
              {group.codeRules.length === 0 ? (
                <p style={{ ...mutedStyle, fontSize: "13px", margin: 0 }}>
                  Aucune barrière code-owned pour cette famille.
                </p>
              ) : (
                <RuleTable rules={group.codeRules} source="code" />
              )}
              <h4 style={{ fontSize: "13px", margin: "14px 0 6px" }}>
                Conditions de l’état de publication — l’Administrateur publie
                ou dépublie
              </h4>
              <RuleTable rules={group.stateRules} source="state" />
            </section>
          )
        })}
      </section>

      <section style={panelStyle} aria-labelledby="hay-constants-title">
        <h2 id="hay-constants-title" style={headingStyle}>
          Constantes code-owned (référence en lecture seule)
        </h2>
        <p style={introStyle}>
          Copiez ces valeurs dans le contenu si nécessaire ; ne les modifiez jamais.
          Elles ne sont pas des champs Payload : aucun écran de l’admin ne peut les
          changer (content model §3, registre des faits).
        </p>

        <h3 style={{ ...headingStyle, fontSize: "14px", marginTop: "12px" }}>
          Identité légale
        </h3>
        <ReferenceList
          items={[
            ["Raison sociale", COMPANY.legalName],
            ["Adresse", COMPANY.registeredAddress],
            ["Contact", COMPANY.email],
            ["Expérience", COMPANY.experienceLine],
            ["Direction", COMPANY.gerantLine],
          ]}
        />

        <h3 style={{ ...headingStyle, fontSize: "14px", marginTop: "16px" }}>
          Éléments conditionnés (registre des faits, ADR-0005)
        </h3>
        <p style={{ ...mutedStyle, fontSize: "13px", margin: "0 0 10px" }}>
          L’état est calculé à partir des Preuves enregistrées dans le code, comme
          sur le site. Le champ « qualifications » de la page Réalisations est
          conservé pour la compatibilité du schéma et n’est plus lu : le titre de
          la section est code-owned.
        </p>
        <ul style={{ fontSize: "13px", margin: 0, paddingLeft: "18px" }}>
          {conditionedElements.map((element) => (
            <li key={element.id} style={{ marginBottom: "12px" }}>
              <strong>{element.title}</strong> —{" "}
              {element.eligibility.eligible ? "éligible" : "inéligible"}
              {element.eligibility.eligible ? (
                <div style={mutedStyle}>
                  {element.eligibility.expiresAt
                    ? `Valable jusqu’au ${element.eligibility.expiresAt}.`
                    : "Aucune date d’expiration enregistrée."}
                </div>
              ) : (
                <>
                  <div style={mutedStyle}>{element.eligibility.reason}</div>
                  <MissingRequirementList
                    missing={element.eligibility.missing}
                    expired={element.eligibility.expired}
                  />
                </>
              )}
              <div style={mutedStyle}>
                {element.proofs.length === 0
                  ? "Aucune Preuve documentaire enregistrée."
                  : element.proofs
                      .map(
                        (proof) =>
                          `${proof.requirementId} — ${proof.reference} (enregistrée le ${proof.recordedOn}` +
                          `${proof.validUntil ? `, valable jusqu’au ${proof.validUntil}` : ""})`
                      )
                      .join(" · ")}
              </div>
            </li>
          ))}
        </ul>

        <h3 style={{ ...headingStyle, fontSize: "14px", marginTop: "16px" }}>
          Boîte de recrutement (F-113)
        </h3>
        <p style={{ ...mutedStyle, fontSize: "13px", margin: "0 0 10px" }}>
          État dérivé par <code>careersChannelEligibility</code>, la même
          décision que la page Carrières et l’adresse enregistrée sur les offres.
          Aucun écran de l’admin ne peut ouvrir cette boîte : l’ouverture est une
          modification de code qui porte l’autorisation CNDP.
        </p>
        <ul style={{ fontSize: "13px", margin: 0, paddingLeft: "18px" }}>
          <li>
            <strong>recrutement@hay2010.ma</strong> —{" "}
            {careersEligibility.eligible ? "éligible" : "inéligible"}
            {careersEligibility.eligible ? null : (
              <>
                <div style={mutedStyle}>{careersEligibility.reason}</div>
                <MissingRequirementList
                  missing={careersEligibility.missing}
                  keyPrefix="careers-missing"
                />
              </>
            )}
          </li>
        </ul>

        <h3 style={{ ...headingStyle, fontSize: "14px", marginTop: "16px" }}>
          Navigation et paliers
        </h3>
        <ReferenceList
          items={Object.entries(RUBRIQUE_TIERS).map(([key, tier]) => [
            RUBRIQUE_LABELS[key as keyof typeof RUBRIQUE_LABELS],
            `${tier} — libellé et ordre code-owned`,
          ])}
        />

        <h3 style={{ ...headingStyle, fontSize: "14px", marginTop: "16px" }}>
          Valeurs par défaut du référencement
        </h3>
        <ReferenceList
          items={[
            ["Origine canonique", siteOrigin],
            ["Suffixe de marque", "— HAY2010"],
            ["Titre du 404", NOT_FOUND_TITLE],
            ["Modèles SEO", "Code-owned (#32) : jamais un champ du CMS"],
          ]}
        />
      </section>
    </div>
  )
}
