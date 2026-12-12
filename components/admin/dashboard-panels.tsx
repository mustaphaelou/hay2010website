/**
 * Admin dashboard panels (#30) — two read-only blocks above Payload's default
 * dashboard:
 *
 * 1. **Barrières de publication** — every page, domain and family the code keeps
 *    closed, with the reason and a plain statement that the admin cannot open
 *    it. The gate registry is code-owned (`lib/payload/content-map.ts`), so no
 *    CMS record can change what this panel says. This is the ticket #30
 *    acceptance criterion "gated pages are listed for the owner with the reason
 *    for their gate".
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
import { COMPANY } from "@/lib/site/company"
import { getSiteOrigin } from "@/lib/seo/site"
import { NOT_FOUND_TITLE } from "@/lib/site/site"
import {
  CODE_GATE_NOTES,
  DOMAIN_GATES,
  DOMAIN_KEYS,
  GATED_RUBRIQUES,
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
  const domainLabel = (slug: string): string =>
    DOMAIN_KEYS.find((domain) => domain.slug === slug)?.label ?? slug
  const gatedDomains = Object.entries(DOMAIN_GATES).filter(([, gate]) => !gate.open)

  return (
    <div>
      <section style={panelStyle} aria-labelledby="hay-gates-title">
        <h2 id="hay-gates-title" style={headingStyle}>
          Barrières de publication (code-owned)
        </h2>
        <p style={introStyle}>
          Ces pages, domaines et familles sont fermés par une décision de code. Ils ne
          s’ouvrent pas depuis l’admin : une fiche publiée reste invisible sur le site
          tant que la barrière n’est pas levée côté code.
        </p>

        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={cellStyle}>Page</th>
              <th style={cellStyle}>Palier</th>
              <th style={cellStyle}>Raison de la fermeture</th>
              <th style={cellStyle}>Ouverture</th>
            </tr>
          </thead>
          <tbody>
            {GATED_RUBRIQUES.map((rubrique) => (
              <tr key={rubrique.key}>
                <td style={cellStyle}>{RUBRIQUE_LABELS[rubrique.key]}</td>
                <td style={cellStyle}>{rubrique.tier}</td>
                <td style={cellStyle}>{rubrique.reason}</td>
                <td style={cellStyle}>Code uniquement</td>
              </tr>
            ))}
            {gatedDomains.map(([slug, gate]) => (
              <tr key={slug}>
                <td style={cellStyle}>{domainLabel(slug)}</td>
                <td style={cellStyle}>P1</td>
                <td style={cellStyle}>{gate.reason}</td>
                <td style={cellStyle}>Code uniquement</td>
              </tr>
            ))}
            <tr>
              <td style={cellStyle}>Fiches réalisations (/realisations/&#123;slug&#125;)</td>
              <td style={cellStyle}>P1</td>
              <td style={cellStyle}>
                Famille fermée par la barrière code-owned <code>caseStudiesLive</code> :
                elle ouvre quand trois études de cas nommées et autorisées existent.
              </td>
              <td style={cellStyle}>Code uniquement</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section style={panelStyle} aria-labelledby="hay-gates-family-title">
        <h2 id="hay-gates-family-title" style={headingStyle}>
          Barrières et interrupteurs associés
        </h2>
        <p style={introStyle}>
          État des décisions de code qui entourent le contenu. Demandez au développeur
          pour toute ouverture : elle s’accompagne toujours d’une preuve (autorisation,
          certificat, relecture).
        </p>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={cellStyle}>Décision</th>
              <th style={cellStyle}>État</th>
              <th style={cellStyle}>Raison</th>
            </tr>
          </thead>
          <tbody>
            {CODE_GATE_NOTES.map((note) => (
              <tr key={note.key}>
                <td style={cellStyle}>
                  {note.label}
                  <div style={mutedStyle}>
                    <code>{note.key}</code>
                  </div>
                </td>
                <td style={cellStyle}>{note.state}</td>
                <td style={cellStyle}>{note.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
