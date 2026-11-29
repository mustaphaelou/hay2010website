# Information architecture

**Status:** re-baselined 2026-11-28 on the [Référentiel éditorial](../spec/referentiel-editorial.md) and [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md). This supersedes the earlier information architecture recorded under [ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md), which is retained as history. All terminology follows the [root domain glossary](../../GLOSSARY.md). The canonical French labels, route slugs and phase assignment below are now fixed by the Référentiel éditorial; they are no longer deferred.

> **One-line rule:** nine Rubriques and six Domaines d'activité on fixed French slugs; five flat Phase 1 navigation links growing a lightweight À propos dropdown in Phase 2/3; French prefix-free at the root with a reserved English prefix in Phase 2; the brochure surfaces only when the Administrateur has uploaded it.

## Sources of authority

- The **[Référentiel éditorial](../spec/referentiel-editorial.md)** fixes the nine Rubriques, the three Pages utilitaires, the six Domaines d'activité and their slugs, the phase map, the navigation model, the page Trames, the institutional voice and the brochure/multilingual rules.
- **[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)** is the architectural decision that adopts that baseline and moves evidence governance from developer-owned code flags to Administrateur-owned back-office workflows. It supersedes [ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md).
- The **[root domain glossary](../../GLOSSARY.md)** is the single ubiquitous-language reference; terms such as Rubrique, Page utilitaire, Domaine d'activité, Prestation, Trame, Preuve documentaire and Élément conditionné are used exactly as defined there.
- The **[Registre des faits](../company/facts-register.md)** remains the sole authority on what may be published. Where structure and claims conflict, the Référentiel éditorial governs structure and the Registre des faits governs publication.

## Page inventory — nine Rubriques

The nine Rubriques are the top-level public inventory. Their canonical French slugs are locked before implementation and do not change when English is introduced in Phase 2. Publication is an Administrateur decision in the back-office, never a developer deployment: a Rubrique that is not published is absent from navigation, footer and sitemap, and its direct URL returns 404. There are no "coming soon" pages.

| Rubrique | Canonical slug | Phase | Role and readiness |
|---|---|---|---|
| Accueil | `/` | Phase 1 | Site entry point, positioning and access to the Rubriques. |
| À propos | `/a-propos` | Phase 1 | Identity, Mission, Vision, four values (Fiabilité, Qualité, Engagement, Sécurité), and an optional Organisation & Direction block. The block is published only after internal validation and signed image releases; the brochure auto-surfaces here in Phase 2 when uploaded. |
| Domaines d'activité | `/domaines-activite` | Phase 1 | Index of the six Domaines d'activité, each on its own page; lists only domains the Administrateur has published. |
| Nos réalisations | `/realisations` | Phase 1 | Field evidence with progressive display driven by the number of published Réalisations. |
| Contact | `/contact` | Phase 1 | Verified coordinates and information/devis intake; the brochure auto-surfaces here in Phase 2 when uploaded. |
| Nos moyens | `/moyens` | Phase 2 | Human roles and physical assets actually owned or mobilized by HAY2010. |
| Qualifications | `/qualifications` | Phase 2 | Ministerial classifications and public-service agréments, isolated from Références & partenaires; expired credentials are hidden automatically. |
| Références & partenaires | `/references-partenaires` | Phase 2 | Références client and Partenaires with separate name-and-logo authorization. |
| Actualités | `/actualites` | Phase 3 | Four guided institutional formats, with no journal functionality. |

A 404 document exists from Phase 1; it is not a Rubrique and has no navigation entry.

## Pages utilitaires (footer-only)

Three supporting pages are deliberately outside the Rubrique inventory and the primary navigation. They are reachable from the footer only.

| Page utilitaire | Canonical slug | Phase | Content |
|---|---|---|---|
| Carrières | `/carrieres` | Phase 1 | Open roles and email-only application guidance: no application form and no CV upload. |
| Mentions légales | `/mentions-legales` | Phase 1 | Legal identity, RC, ICE, legal form and share capital. Statutory identifiers never appear in commercial body copy; IF and CNSS are omitted unless the Administrateur explicitly decides otherwise. |
| Politique de confidentialité | `/politique-de-confidentialite` | Phase 1 | Data controller, rights of individuals, retention periods and processors. |

## Navigation

- **Phase 1:** five flat desktop links — **Accueil · À propos · Domaines d'activité · Nos réalisations · Contact**. Accueil is the first item and the logo also links home. No dropdowns and no separate contact button; the row fits standard desktop widths without overflow.
- **Phase 2 / Phase 3:** as the institutional Rubriques go live, the row transitions to a lightweight dropdown grouped under **À propos**: **Présentation, Nos moyens, Qualifications, Références & partenaires**. Nos réalisations and Contact remain flat top-level links, and Actualités becomes a flat top-level link in Phase 3. The grouping keeps the desktop bar uncluttered rather than lengthening it.
- One navigation data module drives desktop, mobile and the footer, carrying a publication/readiness flag per entry so the row and footer adapt as the Administrateur publishes Rubriques, without code edits.
- **Mobile drawer:** Accueil first, then the same Rubriques in order, then Carrières, then the legal links. Focus trap, Escape to close, body scroll lock, and focus returns to the burger on close.
- **Breakpoint** stays 1024 px (from #01).
- The old **Médias** group is dissolved: Actualités is a top-level Rubrique in Phase 3, and there is no public Médiathèque page. The Payload media library remains a back-office facility; photographs appear inside Domaine pages, Réalisations (when rights are cleared) and Actualités.

## Domaines d'activité

Six Domaines d'activité are canonical, with the French slugs fixed by the Référentiel éditorial:

| Domaine d'activité | Canonical slug | Reference content |
|---|---|---|
| Électricité & réseaux | `/electricite-reseaux` | Réseaux HTA/MT and MT/BT, tableaux, distribution, protections, raccordement and mise en service. |
| Éclairage | `/eclairage` | Éclairage public and lighting solutions, masts and luminaires. |
| Énergies renouvelables | `/energies-renouvelables` | Solar and renewable-energy solutions within the confirmed real perimeter. |
| Fourniture & intégration de solutions techniques | `/fourniture-integration-solutions-techniques` | Supply and integration of equipment within the confirmed real catalogue. |
| Froid & climatisation | `/froid-climatisation` | Refrigeration and air-conditioning installations and their maintenance. |
| Maintenance & rénovation | `/maintenance-renovation` | Preventive and corrective maintenance, renovation of existing installations. |

All six are pre-modeled in the back-office with a publication-readiness checklist. Domains confirmed as real are published in Phase 1; unconfirmed domains stay in draft until the Administrateur verifies actual operational capacity and publishes them, without a code deployment. A domain without proof of capacity produces no title, link or card in the index.

Every Domaine d'activité page follows the same fixed **Trame**, defined by page type rather than assembled page by page: presentation and needs; confirmed Prestations; methods, means and competences; documentary photography; associated Réalisations; contact call to action. Blocks whose elements do not exist are omitted, never filled with placeholders. Prestations (for example postes de transformation or CFO/CFA) are described inside the Domaine d'activité that contains them; they are never Rubriques, Domaines d'activité or navigation entries.

## Rubrique composition notes

- **Nos réalisations:** progressive display — zero published Réalisations gives the honest "Références sur demande" fallback; one or more gives project cards and detail sheets; filter tabs by domain appear only once at least two Domaines d'activité have published projects. Each Fiche Réalisation follows its Trame: Contexte, Interventions de HAY2010, Résultat, publishable technical data, documentary gallery. The Administrateur chooses explicitly between Mode anonymisé (internal contract reference, client identity hidden, no client marks in photos) and Mode nominatif (written client authorization). See the [réalisations strategy](realisations-strategy.md).
- **Qualifications:** ministerial classifications and public-service agréments are canonical here, not duplicated in Références & partenaires. Each Qualification records issuing body, sector, class, code, covered domain, effective and validity dates, a mandatory internal Preuve documentaire and an optional public-attestation toggle; an expired Qualification is hidden from the public site automatically. See the [content model](content-model.md).
- **Références & partenaires:** Références client and Partenaires are separate records, each with two distinct authorizations — one to publish the organization's name and one to display its logo. Without logo authorization the name alone is shown.
- **Nos moyens:** Moyens are human roles or physical assets (vehicles, lifting and earthmoving machinery, specialized tools), shown only when owned or genuinely mobilized by HAY2010, with real company photography.

## Multilingual strategy and brochure (Phase 2)

- **French stays at the root, prefix-free.** The canonical slugs above never gain a language prefix: adding English causes zero French URL churn. No `/fr/` segment is introduced.
- **English is reserved for Phase 2** and only for pages a person has translated, under a dedicated English prefix. The literal prefix is fixed at implementation; it does not alter any French slug.
- **RTL-safe layout tokens are preserved now.** Layout uses direction-agnostic tokens so a right-to-left locale can be added later without reworking the structure; no Arabic translation ships in Phase 2.
- **Brochure PDF:** in Phase 2, when the Administrateur uploads the institutional brochure, it appears automatically on **À propos**, **Contact** and in the **footer**, and nowhere else in the primary navigation. When no brochure is uploaded, there is no link and no empty download placeholder — never a broken link. No per-page manual wiring is required.

## Mesure et visibilité

Retained decisions that do not conflict with the Référentiel:

- **Google Business Profile is the owner's action**, supported by the written pre-launch checklist and the site's canonical metadata and Organization structured data. Only the owner can receive the verification.
- **No client-side analytics at launch**; Cloudflare edge analytics only. Cloudflare Web Analytics comes after the CNDP F-214 filing, per the settled decision.
- **Lead tracking stays manual** (monthly count from the mailbox) until the Phase 2 devis form; instrumentation is re-decided there with its F-214 and consent gate.
- **No LocalBusiness structured data** while the address, phone and opening hours remain Éléments conditionnés; revisit when Google Business Profile goes live with those fields published.

## Settled and deferred

Settled here: canonical French labels, route slugs, phase assignment, the navigation model, the six-domain taxonomy and the page Trames. Deferred to downstream specifications and implementation: the homepage section order, template discipline for page composition, the SEO metadata and redirect update this IA implies, the English prefix literal, and the Phase 1 → Phase 2 → Phase 3 build plan. Related contracts: the [Référentiel éditorial](../spec/referentiel-editorial.md), the [content model](content-model.md), the [réalisations strategy](realisations-strategy.md), the [brand direction](../brand/brand-direction.md), the [contact and careers forms](../forms/contact-careers-forms.md), and the [verification gate](../build/verification.md).
