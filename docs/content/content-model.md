# HAY2010 — Content model and Back-office Admin UX

**Status:** re-baselined 2026-11-28 — ticket [#53](https://github.com/mustaphaelou/hay2010website/issues/53). This supersedes the developer-gated content model resolved under [#5](https://github.com/mustaphaelou/hay2010website/issues/5) and amended by [#6](https://github.com/mustaphaelou/hay2010website/issues/6), [#10](https://github.com/mustaphaelou/hay2010website/issues/10) and [#12](https://github.com/mustaphaelou/hay2010website/issues/12). The earlier decisions are retained as history, not as authority.
**Authority:** the [Référentiel éditorial](../spec/referentiel-editorial.md) fixes the nine **Rubriques**, the three **Pages utilitaires**, the six **Domaines d'activité**, the **Trames**, the editorial voice and the **Phase 1 / Phase 2 / Phase 3** map; [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) ratifies the move from developer-owned code flags to **Administrateur**-owned, schema-enforced back-office evidence governance; the [Registre des faits](../company/facts-register.md) remains the sole authority on what may be published. All terms below follow the [root domain glossary](../../GLOSSARY.md).
**Scope:** the Payload 3 content model and the back-office authoring/publication UX across all nine Rubriques and six Domaines d'activité. Routing, canonical slugs and navigation belong to [information architecture](information-architecture.md); the **Réalisation** publication rules belong to [réalisations strategy](realisations-strategy.md); contact/Carrières intake belongs to [contact and careers forms](../forms/contact-careers-forms.md); visual tokens belong to [brand direction](../brand/brand-direction.md). This is a documentation pass: no runtime code, Payload schema, migration or fixture changes are part of it.
**Owner:** the **Administrateur** files **Preuves documentaires**, confirms **Éléments conditionnés** and publishes validated content in the back-office. The developer provides the schema, guardrails, fields and render logic; no publication decision requires a code change or a deployment.

> **One-line rule:** every claim, figure, name, coordinate, **Qualification**, authorization or image starts fail-closed from the **Registre des faits** and becomes public only when the **Administrateur** completes its confirmation checklist and records its **Preuve documentaire** in the back-office — never by flipping a code flag.

---

## 1. Platform decision (unchanged)

Use **Payload 3** (MIT, self-hosted), embedded in the existing Next.js app, admin at `/admin` in French, with Postgres for content and S3-compatible object storage for media. Drafts, versions, live preview, field-level access control and generated image sizes remain the authoring substrate. Content lives in the database, not in Git.

Not chosen, for the same reasons as before: Sanity (proprietary hosted Content Lake), Strapi/Directus (separate, heavier apps), git-backed Keystatic/Decap, headless WordPress. Hosting remains a separate decision; this model does not depend on the runtime provider.

Platform references: [Payload is MIT and self-hosted](https://payloadcms.com/posts/blog/open-source) · [Payload 3.73 supports Next.js 16](https://payloadcms.com/posts/releases/new-in-payload-dashboards-developer-control-and-nextjs-16) · [storage adapters](https://payloadcms.com/docs/v3/upload/storage-adapters) · [get started](https://payloadcms.com/get-started).

### Terms used here

The canonical vocabulary is the [root domain glossary](../../GLOSSARY.md). The implementation-level terms below add no new domain concepts:

| Term | Meaning |
|---|---|
| **Global** | A singleton content record: one `companyIdentity`, one `aPropos`, one `contact`, one `actualites` listing, one `legalPages` set. A Global is not a publication authority. |
| **Collection** | A list of records: Réalisations, Qualifications, Références client, Partenaires, Moyens, Domaines d'activité, Actualités, openings, media, users. |
| **Élément conditionné** | A fact, figure, name, coordinate, Qualification, image or surface that stays masked until its confirmation checklist is complete and its **Preuve documentaire** is recorded by the **Administrateur**. This replaces the legacy “code flag / gate” vocabulary. |
| **libellé approuvé** | The exact wording recorded in the **Registre des faits** (for example « Plus de 10 ans d'expérience »). It is not free marketing copy and is not invented in the admin. |
| **Preuve documentaire** | The internal certificate, contract, authorization, receipt, licence or release filed with a record. It is evidence, never a public claim by itself. |
| **rights-cleared** | An image whose provenance, licence, site authorization, people releases and client/trademark permissions are recorded and whose `rightsStatus` is `cleared`. |
| **Trame** | The fixed composition of a page type (Référentiel §6), not a page-by-page assembly or a page builder. |

Legacy terms retired with this re-baseline: “Gate = code flag”, “approved claims are code-owned”, “Éditeur owns publication”, `communiques` as the public label for **Actualité**, “Médias” navigation group, “Médiathèque” public page, and the `0 / 1–2 / 3+` fixed thresholds for **Réalisations**.

---

## 2. Ownership boundary

### 2.1 Who decides what

| Area | **Administrateur** (publication owner) | Developer (technical owner) |
|---|---|---|
| **Registre des faits** seed and every **Élément conditionné** | Confirms the checklist, files the **Preuve documentaire**, publishes, corrects or withdraws at any time | Builds the fields, warnings and validation hooks; never decides a fact is true |
| Company identity, key figures, coordinates, **Organisation & Direction**, brochure, CNDP receipts | Enters and unlocks values in the guarded `companyIdentity` global | Provides the guarded global, derived render logic and schema constraints |
| **Qualifications** | Files the mandatory proof, toggles public attestation, publishes, watches the 60-day warning | Provides date/expiry logic and automatic public hiding; does not choose credentials |
| **Références client**, **Partenaires**, **Moyens**, **Réalisations**, **Actualités** | Creates, authorizes, publishes, anonymizes, withdraws | Provides the two-level authorization fields, Mode switch and format guardrails |
| Six **Domaines d'activité** | Confirms real capacity with proof and publishes each Domaine; keeps the others in draft | Pre-seeds the six records and their readiness checklist; adds no seventh taxonomy entry |
| Media rights | Records provenance, licences, releases and permissions; clears or revokes | Provides the workflow and the publication filter; never supplies “stock as evidence” |
| Statutory scoping (RC, ICE, legal form, share capital; IF/CNSS) | Respects the Mentions légales-only scope and takes the explicit decision on IF/CNSS | Restricts the fields so they cannot render in commercial body copy |
| Users, schema, incidents | Requests an account or a schema change; uses `FORMS_ENABLED` only as an emergency override supplied by the developer | Manages users and schema, holds break-glass access, owns the incident kill switch |

There is **no developer-owned publication flag**. A readiness state is back-office data read at request time, so publishing a verified fact, a qualification, an address, a form or a Rubrique is a business action, not a release. Where code constants still exist for rendering, they are derived from the guarded global and must never be edited to unlock an **Élément conditionné**. `FORMS_ENABLED=false` is the sole operational kill switch for staging and incidents ([forms §3.1](../forms/contact-careers-forms.md)); it is not a publication control.

### 2.2 Roles and field access

| Role | Admin label | Can do | Cannot do |
|---|---|---|---|
| `administrateur` | **Administrateur** | Everything routine: file Preuves documentaires, unlock Éléments conditionnés, publish/unpublish all content, clear rights, enter CNDP receipts, publish Rubriques and Domaines | Invent a new Domaine/Rubrique taxonomy, change derived schema keys, reveal statutory identifiers in body copy, rewrite fixed legal notice templates |
| `contributeur` | Contributeur | Draft and edit copy, upload media for review | Publish, clear rights, confirm an Élément conditionné, manage users |
| `developer` | Développeur | Schema, migrations, users, incident override, deployment, break-glass technical repair | Required for any routine publication; does not make publication decisions |

Field-level constraints (schema-owned, not editorial gates):

- Derived keys and taxonomy enums (`domaines.key`, `qualifications.code` format, `canonicalSlug`, `order`, `anchor`, `users.role`) are not editable through normal content editing; changing them is a schema change with a migration.
- `companyIdentity.identifiantsLegaux.*` is restricted to the **Page utilitaire Mentions légales** render context; the admin help text states the Law 5-96 scope, and a validation hook rejects its use in body fields.
- `cndpReceipts.f211` / `f113` accept a verified number and date only; no blank, copied or “en cours” value can render.
- `legalPages.notice` prose is a fixed template; only the receipt/date substitution is back-office data.
- Rights and permission fields are editable only by the **Administrateur**, with the proof reference required before `cleared` is accepted.
- Access functions live in `access/` and are unit-tested; the admin hides fields the role cannot edit rather than failing after save.

### 2.3 The three-part guardrail on every Élément conditionné

1. **Confirmation checklist** — explicit, itemized checks (for example: declaration filed, number verified against the CNDP register, mailbox tested, notice reviewed).
2. **Source / Preuve documentaire field** — the certificate, contract, authorization, receipt, licence or release, with a reference and date.
3. **Contextual legal warning** — shown inline at the field: OMPIC **2004 / 2011** ambiguity and the RC 517 *radiée* trap, the single verified address rule, logo/trademark (loi 17-97), people releases (loi 09-08), IF/CNSS omission, and the no-blank-CNDP rule.

A publication-validation hook refuses to publish while any part is missing; the public filter hides the item everywhere (page, navigation, footer, sitemap, direct URL) until it is complete. Missing evidence resolves to the honest fallback, never to a placeholder.

---

## 3. Actionable compliance and publication-readiness dashboard

The back-office opens on an **action dashboard**, replacing the passive read-only gates panel. Each row is an **Élément conditionné** or readiness item with an owner action and a direct link to the exact field that resolves it; no row is merely informational.

| Group | Items surfaced | Direct action |
|---|---|---|
| Missing **Phase 1** validations | RC extract / detailed OMPIC record (address and gérant); the **two** ONEE certificates (EE HTA-BT, HTA-BT3); mailbox creation and send/receive tests; explicit IF/CNSS decision; verified logo ownership; confirmed Domaines d'activité capacity; current job openings or an explicit “none” | Open `companyIdentity`, the relevant Qualification or the Domaine check-list |
| CNDP state | F-211 receipt for Contact & Devis (form activation and email route); F-113 authorization and candidate consent document for the `recrutement@` mailbox; F-214/F-118 noted but not form dependencies | Open `companyIdentity.cndpReceipts` |
| Expiring or expired **Qualifications** | 60-day advance warning, `expired` status, missing renewal certificate (for example MHVP 4\*\*\*\* after 2026-03-03) | Open the Qualification record and file the renewal |
| Pending media clearances | Licence/assignment, site authorization, signed people release, client permission, trademark permission, missing French alt text or credit | Open the media record and file the missing proof |
| Draft structure | The six pre-seeded Domaines d'activité not yet confirmed; Rubriques not yet published; Réalisations in draft; Actualités awaiting counsel reference | Open the record and complete its readiness checklist |

Dashboard rules:

- Rows are generated from the same schema predicates as the public filter, so the dashboard cannot say “ready” while the site still hides the item, or vice versa.
- The most severe items (wrong legal identity, missing F-211, uncleared media in a published page, expired credential still visible) appear first; an expiry countdown is shown in days.
- A row disappears only when the underlying **Preuve documentaire** is filed and the item publishes (or an explicit omission decision is recorded), not by dismissal.
- The dashboard includes no code flag, no “ask the developer” step and no read-only constants panel.

---

## 4. Globals

Global field tables below list the back-office fields and the guardrails that bind them. `seo` is a group on every public surface (title, description, OG image); drafts and unpublished Rubriques are `noindex` and absent from the sitemap.

### 4.1 `companyIdentity` — the guarded company global

The dedicated global for company identity, key figures, contact coordinates, the optional **Organisation & Direction** block, the **Phase 2** brochure and CNDP receipts. It is seeded **fail-closed** from the verified base of the [Registre des faits](../company/facts-register.md) §3; every other value is an **Élément conditionné** with the three-part guardrail of §2.3.

| Field group | Fields | Seed / rule |
|---|---|---|
| `identiteLegale` | `legalName` `SOCIETE HAY 2010`; `brand` `HAY2010`; `legalForm` `Société à responsabilité limitée (SARL)`; `rc` `RC 87305 — Tribunal de commerce de Rabat`; `ice` `001459327000056`; `capital` `15 000 000 MAD`; `siege` `Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc`; `gerantLine` `Rahhal Essamlali — Gérant` | Verified/confirmed seed. Name and title only for the gérant; no photo, quote or dedicated page. **Strict scope:** RC, ICE, legal form and share capital render on the **Page utilitaire Mentions légales** and the legal footer/JSON-LD fields only — never in commercial body copy, Domaine pages or **Fiches Réalisation**. Inline warning: OMPIC **2004 / 2011**, RC 517 belongs to a *radiée* El Kelaâ entity; one verified address only, historical addresses never published. |
| `chiffresCles` | `experienceLine` « Plus de 10 ans d'expérience »; `effectif`, `ancienneteNumerique`, `anneeFondation`, `couvertureNationale`, `etatsFinanciers` | Only `experienceLine` is seeded (approved wording). Every other figure is masked until audited/internal proof and an explicit **Administrateur** decision. « +20 ans », « ≈100 collaborateurs », 2004 and 2011 are standing bans unless the register is revised first with proof. |
| `coordonnees` | `emailPublic` `contact@hay2010.ma`; `emailDonnees` `donnees@hay2010.ma`; `base` `Rabat — Maroc`; `telephone`, `horaires`, `carte`, `reseauxSociaux` | Mailboxes and base are confirmed as decisions; creation/test evidence is filed before publication. Phone, hours, map and social accounts stay masked until verified; Gmail remains a private fallback and is never published. No contradictory address. |
| `organisationDirection` | `enabled` (default false); `directionLines[]`; `orgChart` upload; `teamPhotos[]`; `internalValidationRef`, `imageReleaseRef[]` | Optional block on **À propos**. Inline warning: no org chart, leader name or team photo without internal validation and a signed image release for each photo. Absent when not validated; no `/mot-du-gerant` page. |
| `brochure` | `pdf` upload (PDF only), `title`, `version`, `uploadedAt` | **Phase 2** slot. Auto-surfaces on **À propos**, **Contact** and the footer only when uploaded; completely hidden otherwise — no link, no empty placeholder, no per-page wiring. |
| `cndpReceipts` | `f211: { number, date, declarationRef, checklist[], warning }`; `f113: { number, date, consentDocRef, checklist[], warning }`; `f214`, `f118` references | No receipt is seeded: absence is the fail-closed state. **F-211** activates the Contact & Devis form and is referenced by the email-only notice; **F-113** gates the `recrutement@` mailbox and the CV invitation on **Carrières**. F-214/F-118 are recorded as filing references, not form dependencies. No blank or placeholder number may render; withdrawal returns the surface to its safer fallback. |
| `mentionsLegalesScope` | `showKeywords` select for `mentionsLegales` context; `ifDecision`, `cnssDecision` | RC/ICE/legal form/capital scoped to Mentions légales only. **IF** and **CNSS** are omitted unless the **Administrateur** explicitly decides to publish them with verified sources. |

The global renders into the legal footer, JSON-LD Organization and the Pages utilitaires, but it is not itself a public page. Legal prose templates and `lastReviewed` live in `legalPages` (§4.9); the values above are the guarded data those templates quote.

### 4.2 `homepage` (Rubrique Accueil, Phase 1)

| Field | Type | Notes |
|---|---|---|
| `hero.eyebrow`, `hero.title`, `hero.subtitle` | text / text / textarea | Institutional B2B voice; technical verbs only, no superlative. |
| `hero.image`, `hero.imageAlt` | upload / text | Verified, true-colour, rights-cleared photograph; when absent the clean navy typographic hero renders ([brand §2.5](../brand/brand-direction.md)). No stock or monochrome stand-in. |
| `hero.primaryCtaLabel` / `primaryCtaTarget`, `hero.secondaryCtaLabel` / `secondaryCtaTarget` | text / route enum | Internal routes from the canonical Rubrique registry; no free URL. |
| `intro.label`, `intro.title`, `intro.body`, `intro.image`, `intro.imageAlt` | text / text / rich text / upload / text | « Qui sommes-nous » split; must not introduce a founding year. |
| `domainesBand.label`, `domainesBand.title`, `domainesBand.intro` | text / text / rich text | Cards come from the six published **Domaines d'activité** records; no hardcoded four-service list. |
| `realisationsTeaser.label`, `realisationsTeaser.title`, `realisationsTeaser.fallbackText` | text / text / rich text | Fallback « Références sur demande. » with zero published **Réalisations**. |
| `realisationsTeaser.featuredRealisations` | relationship → `realisations`, max 3 | Ignored until at least one Réalisation is published; each item follows its Mode rules. No three-project threshold. |
| `carrieresTeaser.*` | text / rich text / relationship → `jobs`, max 2 | Compact teaser for the footer-only **Page utilitaire Carrières**. |
| `contactCta.*` | text / rich text / route enum | Ends the page. |
| `seo` | group | — |

### 4.3 `aPropos` (Rubrique À propos, Phase 1)

| Field | Type | Notes |
|---|---|---|
| `hero.*`, `intro.*` | text / rich text / upload | Page opener and company story, using the **libellés approuvés** from the Registre des faits. |
| `mission`, `vision` | rich text | Fixed by the Référentiel §2; precise verbs, no unverifiable promise. |
| `values` | array of four fixed `{ title, body }` | **Fiabilité, Qualité, Engagement, Sécurité**; order and labels are schema-fixed. |
| `agrementsBlock` | relationship → `qualifications` + `proofRef[]` | OnEE EE HTA-BT (02/10/2023 – 30/09/2028) and HTA-BT3 (25/03/2026 – 31/03/2029) only after **both** certificates are filed as **Preuves documentaires**; exact wording from the Registre des faits; no HTA-BT0 and no generic « entreprise agréée ». Cross-links to the **Phase 2 Qualifications** Rubrique; credentials are not duplicated in body copy. |
| `organisationDirection` | reference → `companyIdentity.organisationDirection` | Optional block; inherits the validation and signed-release guardrails. |
| `brochure` | derived from `companyIdentity.brochure` | Auto-surfaces in **Phase 2** when uploaded; hidden otherwise. |
| `seo` | group | — |

### 4.4 `domainesActivite` (Rubrique Domaines d'activité, Phase 1)

The six **Domaines d'activité** are records in the `domaines` collection (§5.4), pre-seeded with fixed slugs and readiness checklists; this global holds only the index presentation (`hero.*`, `intro.*`, `emptyState`, `seo`). The index lists only Domaines the **Administrateur** has published; a domain without proof of capacity produces no title, link or card. **Prestations** (postes de transformation, CFO/CFA, …) are described inside their Domaine page, never as Rubriques, Domaines or navigation entries. No `solaireLive`-style flag: Énergies renouvelables is a drafted Domaine until its capacity is confirmed.

### 4.5 `realisations` (Rubrique Nos réalisations, Phase 1)

`hero.*`, `intro.*`, `fallbackText` (« Références sur demande. »), `listIntro`, `seo`. The page is driven by published **Réalisations**: 0 published → honest fallback; 1+ → cards and **Fiches Réalisation**; ≥2 Domaines d'activité with published projects → domain filter tabs generated from those Domaines. No threshold flag and no hardcoded credential list; see [réalisations strategy](realisations-strategy.md).

### 4.6 `nosMoyens`, `qualifications`, `referencesPartenaires` (Phase 2)

| Global | Fields | Notes |
|---|---|---|
| `nosMoyens` | `hero.*`, `intro.*`, `seo` | Lists published **Moyens**: human roles and physical assets really owned or mobilized. No public Médias group or Médiathèque. |
| `qualifications` | `hero.*`, `intro.*`, `expiryNotice`, `seo` | Lists published **Qualifications** only; expired ones are hidden automatically and never shown as active. The Rubrique is separate from Références & partenaires. |
| `referencesPartenaires` | `hero.*`, `intro.*`, `seo` | Two visually distinct blocks fed by separate **Référence client** and **Partenaire** collections; text-only by default when no logo authorization exists. |

### 4.7 `actualites` (Rubrique Actualités, Phase 3)

`hero.*`, `intro.*`, `seo` for the listing of published **Actualités**. The four guided formats are defined in §5.6. There are no authors, comments, RSS feeds, tags, categories or recurring editorial sections; no “coming soon” page — an unpublished Rubrique is absent from navigation and returns 404 at its direct URL.

### 4.8 `contact` (Rubrique Contact, Phase 1)

| Field | Type | Notes |
|---|---|---|
| `hero.*`, `intro.*` | text / rich text | Page opener. |
| `addressBlock`, `emailBlock` | derived → `companyIdentity.coordonnees` | Verified address and `contact@hay2010.ma`; no phone, map or social icons while those remain **Éléments conditionnés**. |
| `contactNotice`, `formNotice` | fixed templates with `{numéro}` / `{date}` substitutions | The **Administrateur** cannot rewrite the legal prose; the values come from `companyIdentity.cndpReceipts.f211`. The short notice remains on the email-only page before form activation, with no blank number. |
| `formState` | derived → `companyIdentity.cndpReceipts.f211` + readiness checklist | Form absent until the verified F-211 receipt is filed; then active without a deploy. `FORMS_ENABLED=false` is an incident-only override, not a publication gate. The expanded intake fields and Phase 2 stateless attachments are defined in [forms §3–4](../forms/contact-careers-forms.md). |
| `brochure` | derived from `companyIdentity.brochure` | Phase 2 auto-surface when uploaded; hidden otherwise. |
| `seo` | group | — |

### 4.9 `carrieres` and `legalPages` (Pages utilitaires, Phase 1)

`carrieres` holds `hero.*`, `intro.*`, `culture.*`, `spontaneous.*`, `seo`. Openings come from the `jobs` collection; the application CTA and `recrutement@hay2010.ma` appear only from the verified F-113 state. **No web application form and no CV upload**; before F-113 the page uses `contact@` for questions and does not invite CVs.

`legalPages` holds `mentionsLegales` prose, `politiqueConfidentialite` prose, `lastReviewed`, `legalReviewed` + `legalReviewRef` and `seo`. The legal identity block is injected from `companyIdentity`, not hand-typed: `SOCIETE HAY 2010`, SARL, `15 000 000 MAD`, the verified Rabat address, `RC 87305`, `ICE 001459327000056`, `contact@hay2010.ma`, `donnees@hay2010.ma`. No publication director, phone, host line (the host is a processor in the privacy policy only) and no CNDP line before a real receipt. IF/CNSS stay omitted unless explicitly decided. Exact prose is governed by [legal §4](../legal/analytics-consent-legal-pages.md).

---

## 5. Collections

### 5.1 `qualifications` (Phase 2)

| Field | Type | Notes |
|---|---|---|
| `title`, `slug` | text, unique | Stable French label; slug changes require a redirect. |
| `issuingBody` | text, required | Organisme émetteur (for example ONEE or the ministère). |
| `sector`, `class`, `code` | text, required | Secteur, classe, code as printed on the certificate. |
| `coveredDomain` | relationship → `domaines` or enum | Domaine couvert, from the six canonical Domaines; no free taxonomy. |
| `effectiveDate`, `validityDate` | date, required | Date d'effet and date de validité. |
| `internalProof` | upload + reference + date, required | **Preuve documentaire interne obligatoire**: the certificate or official listing. Without it the record cannot publish. |
| `publicAttestation` | checkbox, default false | Optional public-attestation toggle: the internal proof is always filed, but showing the attestation publicly is an explicit **Administrateur** choice. |
| `status` | derived `draft` / `pending` / `published` / `expired` | `pending` while proof or checklist is missing; `expired` once `validityDate` passes. |
| `expiryWarningAt` | derived | 60 days before `validityDate`: dashboard warning and back-office status indicator, no public change. |
| `featured` | checkbox | Cross-link from **Nos réalisations** / **À propos** to the dedicated Phase 2 Rubrique; no credential hardcoded in body copy. |
| `publishedAt`, `seo` | date / group | — |

Publication rules: publish only with issuing body, sector, class, code, covered domain, both dates and the internal proof; a missing or expired credential is hidden from the public site automatically at its validity date, while the **Administrateur** keeps the record, the 60-day warning and the `expired` status in the back-office. The ONEE agréments are modelled as two records with the exact Registre des faits wording and dates; **HTA-BT0 belongs to another company and is never attributed to HAY2010**. A renewed MHVP remains masked until the new certificate is filed.

### 5.2 `referencesClients` and `partenaires` (Phase 2)

Two **distinct collections** — a **Référence client** is a client or maître d'ouvrage; a **Partenaire** is a supplier, manufacturer or institutional partner. Both use the same two-level authorization discipline:

| Field | Type | Notes |
|---|---|---|
| `organizationName` | text, required | The organization's exact name, published only with `nameAuthorization`. |
| `collaborationNature` | text / select, required | Nature de la collaboration (mission, fourniture, partenariat institutionnel, …); a factual phrase, not a testimonial. |
| `nameAuthorization` + `nameAuthorizationRef` | checkbox + reference, required for publication | First authorization level: permission to publish the name. Public procurement records are not authorization. |
| `logoAuthorization` + `logoAuthorizationRef` | checkbox + reference | Second authorization level: permission to display the logo. Default **false** → text-only display. |
| `logo` | upload, gated | Rendered only when both `logoAuthorization` and the trademark holder permission (loi 17-97) are recorded; no logo borrowed from a public source. |
| `domaines`, `location`, `year` | relationships / text / number | Optional routing context, from the six canonical Domaines. |
| `status`, `publishedAt`, `seo` | select / date / group | Draft until authorizations are filed; unpublishing leaves no placeholder. |

Without name authorization the record does not publish. Without logo authorization the name alone is shown — cleanly, with no empty logo slot. The fallback « Références sur demande. » is never a disguised client list.

### 5.3 `moyens` (Phase 2)

| Field | Type | Notes |
|---|---|---|
| `kind` | select `human-role` / `physical-asset` | A **Moyen** is a human role or a real physical asset, never a Prestation or a generic stock image. |
| `label`, `description` | text / rich text | Factual, technical wording from the Mission's verbs. |
| `ownership` | select `owned` / `mobilized` + `proofRef` | Publish only when HAY2010 owns the asset or genuinely mobilizes it; the proof is a registration, lease or mobilization record. |
| `assetClass` | select | Vehicle, lifting machinery, earthmoving machinery, specialized tool (or `n/a` for a human role). |
| `gallery` | array `{ image, alt, caption }` | Rights-cleared, natural true-colour documentary photos of the real company equipment; French alt text and credit. |
| `status`, `publishedAt`, `seo` | select / date / group | Draft until ownership and image rights are filed. |

Photography guidance inline in the admin: real company-owned or mobilized equipment only; no Porto/demo assets, no stock, no AI-generated machinery, no recaptioned brand photography. An unverified *Moyen* produces no card in **Nos moyens**.

### 5.4 `domaines` (Phase 1 index, records pre-seeded)

Six records are pre-seeded, never invented by filling an admin field. Slugs are fixed by the Référentiel §5 / [information architecture](information-architecture.md): `/electricite-reseaux`, `/eclairage`, `/energies-renouvelables`, `/fourniture-integration-solutions-techniques`, `/froid-climatisation`, `/maintenance-renovation`.

| Field | Type | Notes |
|---|---|---|
| `key`, `label`, `canonicalSlug` | select / text / read-only | Fixed taxonomy; not editable in normal authoring. |
| `readiness` | group of checkboxes | Capacity confirmed by real contracts/proof; Prestations confirmed; methods and means documented; photography cleared; associated Réalisations identified. |
| `capacityProof` | Preuve documentaire + reference | Required before publication. |
| `presentation`, `prestations[]`, `methodes`, `moyensAssocies` | rich text / array / relationships | Follows the fixed **Trame d'un Domaine d'activité**: présentation et besoins ; Prestations confirmées ; méthodes, moyens et compétences ; photographies documentaires ; Réalisations associées ; appel à contact. |
| `gallery` | relationship → `media` | Rights-cleared documentary images only. |
| `statutPublication` | `draft` / `published` | **Administrateur** decision. Confirmed core domains publish in **Phase 1**; unconfirmed ones (for example Énergies renouvelables) stay in draft until real capacity is verified and published by the Administrateur — without a code deploy. |
| `seo` | group | — |

Blocks whose elements do not exist are omitted from the page, never replaced by provisional text. No seventh domain, no legacy four-service list, no navigation entry per Prestation.

### 5.5 `realisations` (Phase 1, progressive display)

| Field | Type | Notes |
|---|---|---|
| `object`, `slug` | text, unique | One-line French description of the ouvrage; precise technical wording, no superlative. |
| `domaine` | relationship → `domaines` | Exactly one of the six canonical Domaines; drives the filter tab. |
| `location`, `year` | text / number | Region by default; commune only when it cannot identify the client; year only when evidenced. |
| `mode` | select `anonymise` / `nominatif`, required | Explicit **Administrateur** choice before publication. |
| `internalReference` | text + proof ref, required in **both** Modes | Internal contract/dossier reference; audit trail, never published. |
| `clientName`, `clientAuthorization` + `clientAuthorizationRef` | text / checkbox + ref | **Mode nominatif** only: written client authorization filed *before* the name or logo goes live. Silence is not consent. |
| `contexte`, `interventions`, `resultat` | rich text | The **Trame d'une Fiche Réalisation**; technical verbs; no award or unverified figure. `results` is optional and never rendered for an `en-cours` record. |
| `technicalData` | rich text / array | Non-confidential, documented characteristics only; amounts internal by default. |
| `gallery` | relationship → `media`, 0–5 | Rights-cleared documentary images; French alt and credit; no client marks in **Mode anonymisé**; no substitution image. |
| `quote` + `quoteConsentRef` | text + reference | Only in Mode nominatif with written consent to the exact quote, inside the Fiche, never on the card. |
| `projectStatus` | select `livre` / `en-cours`, required, default `livre`, indexed | The one #156/#162 schema change (admin label « Statut »). `livre` = completed **Réalisation**; `en-cours` = **Chantier en cours**, never a Réalisation. Existing records migrate to `livre`; regenerated `payload-types.ts` and the committed migration travel with the field. |
| `expectedCompletion` | number, optional | Admin label « Livraison prévue »; a whole four-digit year (2000–2100), admitted only for an `en-cours` record backed by a dated engagement document (`evidenceReference`). Refused on a `livre` record and without engagement evidence; never printed as a public date or progress claim. |
| `status`, `publishedAt`, `featured`, `seo` | select / date / checkbox / group | Publication filter: 0 / 1+ / ≥2-domain display per [réalisations strategy](realisations-strategy.md). (`status` here is the publication filter; `projectStatus` is the project delivery status.) |

Validation: **Mode anonymisé** requires `internalReference`, hides client identity, forbids client marks in photos and renders a typographic card when no cleared cover exists; **Mode nominatif** additionally requires the written client authorization. Switching to nominatif requires the authorization first; withdrawal reverts to anonymisé or takes the record offline. An **`en-cours`** Chantier en cours requires engagement evidence in every Mode — bon de commande, ordre de service or contrat in `evidenceReference`, never a procès-verbal de réception — and its `expectedCompletion` is refused without that evidence; the services relationship and permission evidence rules still refuse publication. `results` is optional. The public `CaseStudyDocument` exposes `status?: "completed" | "ongoing"` mapped from `projectStatus` (absent = completed). An ongoing record renders only in the conditional « Chantiers en cours » band (homepage newest-first at most two; index above the completed grid, unfiltered by domain) and its fiche says « En cours » with the Résultats body omitted; never a percentage, progress bar, unverified date, unauthorised client name, result or testimonial. A Fiche appears with the **first** published Réalisation. Standing bans (losing bids, participations, aggregator totals, stock/AI/demo imagery, expired qualifications, unverified claims) follow [réalisations strategy §7](realisations-strategy.md). Qualifications are cross-linked to the dedicated Phase 2 Rubrique, never hardcoded here.

### 5.6 `actualites` (Phase 3, four guided formats)

| Field | Type | Notes |
|---|---|---|
| `title`, `slug` | text, unique | Short institutional headline. |
| `format` | select, required | Exactly the four **Référentiel §9** formats: **Chantier**, **Salon / Événement**, **Nouvel équipement**, **Partenariat**. No fifth format, no free category. |
| `date` | date | Publication date; part of the **Trame d'une Actualité**. |
| `image`, `imageAlt` | upload / text | Rights-cleared, true-colour; omitted when absent. |
| `summary`, `body`, `links[]` | textarea / rich text / URLs | Résumé, short text, useful links; concise corporate announcement, not journalism. |
| `legalReviewed` + `legalReviewRef` | checkbox + reference | Counsel review reference; required before publication. |
| `status`, `publishedAt`, `seo` | select / date / group | Phase 3 publication; draft is not publicly reachable. |

Loi 88-13 guardrails: no author field, comments, RSS, categories/tags, recurring editorial section, journalistic line, external contributors or advertising. Annual volume guidance stays applicable (at most six **Actualités** per year, warning at five); a real news operation would require a separate decision and counsel review. No daily/weekly cadence is modelled.

### 5.7 `jobs` (Page utilitaire Carrières, Phase 1)

`title`, `slug`, `status` (`draft` / `open` / `closed`), `contractType` (`CDI` / `CDD` / `Stage` / `Alternance`), `location` (default Rabat), `department`, `experienceLevel`, `summary`, `description`, `responsibilities[]`, `requirements[]`, `postedAt`, `closingAt` (auto-hides), `featured`, `seo`. `applicationEmail` is derived from `companyIdentity.cndpReceipts.f113`: `recrutement@hay2010.ma` only once verified, `contact@` for questions before that, and never an application CTA or CV invitation before F-113. No detail pages, no application form, no CV upload; no applicant data in Payload.

### 5.8 `media` — rights workflow

| Field | Type | Notes |
|---|---|---|
| `file` | upload | JPG/PNG/WebP, max 20 MB, EXIF stripped; original kept in the bucket. |
| `alt`, `caption`, `credit` | text (French), required alt | Descriptive alt, no keyword stuffing; caption where the image is itself evidence; credit for licensed work. |
| `rightsBasis` | select | `company-owned` (site photos owned by HAY2010), `licensed` (commissioned shoot), `client-supplied` (client marks/site), `people-release` (identifiable people), `unknown`. Classified by the **developer only**: the owner's clearance predicate reads this stored value, so the request asking for clearance may not supply it. |
| `rightsStatus` | select `pending` / `cleared` / `revoked` | Publication gate; only the **Administrateur** may set `cleared` on restricted media, with the matching proof reference. The owner may clear only a stored `company-owned` record with no identifiable people and no client marks. `revoked` deletes the objects and hides the image everywhere on the next revalidation. |
| `rightsReference` | text | Licence, assignment, invoice, site authorization or ownership record. |
| `peoplePresent`, `releaseStatus`, `releaseReference` | checkbox / select `not-required` / `pending` / `cleared` / text | Any identifiable person requires a specific signed authorization (loi 09-08 art. 1); employee portraits and the gérant need specific written consent, not a generic release. |
| `clientMarks`, `clientPermission` + `clientPermissionRef` | checkbox + ref | Written client authorization for a client name, mark, site or logo in frame. |
| `trademarkPermission` + `trademarkPermissionRef` | checkbox + ref | Trademark holder permission (loi 17-97 arts. 154/201) where a logo appears. |
| `siteAuthorizationRef`, `takenAt`, `focalPoint` | text / date / focal point | Written site authorization for restricted installations; crop control. |

Generated sizes: `thumbnail` 400 px, `card` 800 px, `hero` 1920 px, `og` 1200 × 630; WebP with JPEG fallback (AVIF where supported). Publication gate: `rightsStatus=cleared`; if `peoplePresent`, `releaseStatus=cleared`; if `clientMarks`, both client and trademark permissions filed. A missing or `unknown` basis is `pending` and blocks “use on page” and publish hooks. Stock, Porto demo, AI-generated people and monochrome desaturation are excluded: [brand direction §4–5](../brand/brand-direction.md) requires natural true-colour documentary photography, with the navy typographic hero until a verified hero photo is cleared. No image without French alt text reaches the frontend.

### 5.9 `users`

`name`, `email`, `password`, `role` (`administrateur` / `contributeur` / `developer`), `active`. No public sign-up; users are managed by the developer at the Administrateur's request. Administrateurs can change their own name and password.

### 5.10 Deliberately not modelled

Newsletter, site search, comments, blog categories/tags/authors/RSS; a free-form page builder or raw HTML field; contact submissions, CVs or applicant records (the mailboxes are the record); analytics/tag-manager configuration; a public Médiathèque or “Médias” navigation group; code flags as publication controls; a seventh Domaine or a new Rubrique invented by editing a field; testimonials as a standalone type (they stay inside an authorized **Fiche Réalisation**).

---

## 6. Relationships and the single publication filter

```text
domaines 1 ─── n realisations        (domaine drives the filter tab)
domaines 1 ─── n qualifications      (covered domain)
domaines 1 ─── n domaines.gallery    (rights-cleared documentary media)
homepage 1 ─── n featuredRealisations (max 3, published only)
homepage 1 ─── n featuredJobs        (max 2, open only)
companyIdentity 1 ─── 1 legalPages / contact / aPropos (derived values)
companyIdentity 1 ─── n cndpReceipts (F-211 form, F-113 careers)
media 1 ─── n pages / collections    (cover, gallery, OG; cleared only)
users n ─── 1 role
```

A record renders publicly only when **all** are true:

1. its `status` is public/published/open and its **Rubrique** is published in the current **Phase**;
2. every **Élément conditionné** it depends on has a complete checklist and a filed **Preuve documentaire**;
3. every referenced media item is rights-cleared;
4. its Domaine/taxonomy reference is published (where applicable);
5. no incident kill switch (`FORMS_ENABLED`) overrides the surface.

Navigation, footer, sitemap and direct URLs use this same filter, so a hidden item is never reachable through a back door and a published item is never silently absent. An unpublished **Rubrique** returns 404 — no “bientôt disponible” page. Revalidation (`afterChange` / `afterDelete`) updates the affected page, homepage teaser, listing, navigation and sitemap after every publish, withdrawal, expiry or rights revocation; the public site remains static/ISR and does not query Payload per request.

---

## 7. Editorial workflow

### 7.1 The loop (Administrateur-owned)

1. **Intake.** The **Administrateur** creates the record in the French admin or uploads the proof directly; no hand-off to a developer for a batch.
2. **Draft.** Payload autosaves; the record is invisible to the public and appears on the readiness dashboard if it belongs to **Phase 1**.
3. **Preview.** Authenticated live preview or signed preview URL renders the draft with the real **Trame**; never a public staging site.
4. **Confirm.** The schema checks the checklist, source/**Preuve documentaire**, legal warning, authorization fields and rights; the dashboard links straight to anything missing.
5. **Publish.** The **Administrateur** sets published status; revalidation updates all affected surfaces. No code deployment and no developer approval step.
6. **Verify.** The **Administrateur** opens the live URL; a publish is not done until the page shows the change.
7. **Record.** Proofs, authorization references, counsel references and decision dates stay on the record or in the Registre des faits trail.

Counsel review of legal prose and the first **Actualité** is an external professional step, not a developer deployment. The developer's role is to keep the schema and UI correct.

### 7.2 Expiry, withdrawal and rollback

- **Qualifications** are hidden automatically when `validityDate` passes; the 60-day warning and `expired` status remain in the back-office. A daily scheduled revalidation covers the case where nobody opens the admin.
- **Jobs** auto-hide at `closingAt`; the **Administrateur** can also close them manually.
- **Réalisations** can revert to **Mode anonymisé** or be unpublished; **Références client** / **Partenaires** lose their name/logo rendering when an authorization is withdrawn; **media** revocation hides every reference after revalidation. No placeholder is left behind.
- Payload keeps document versions; the **Administrateur** restores a prior version. Postgres backups/PITR and bucket versioning are technical operations owned by the developer and hosting setup, with a tested restore before launch.
- **Incidents:** wrong content → unpublish/restore then revalidate; revoked rights → verify the image is gone everywhere; legal/claim error → unpublish, correct from the Registre des faits, republish. If the admin is down, the static public site keeps serving; the emergency `FORMS_ENABLED=false` override falls back to email contact.

### 7.3 Cadence

Content is updated as business needs require, not on a developer release train. **Qualifications** are checked at least quarterly and on every 60-day warning; media rights and CNDP receipt states are reviewed quarterly alongside legal pages, open jobs, coordinates and broken links. The **Administrateur** is the content owner; the developer is the technical owner named in the hosting handoff.

---

## 8. Legal and compliance guardrails

### 8.1 Loi 88-13

The site is a corporate site with occasional institutional **Actualités**, not a « journal électronique ». The four guided formats, the absence of authors/comments/RSS/categories/journalistic line, and the annual volume guidance keep it outside the journal regime. A real news operation requires a separate decision and Moroccan counsel review before any change in cadence or features.

### 8.2 CNDP and personal data

No contact message, CV or applicant data is stored in Payload — or in the app; the mailboxes are the record. The F-211 receipt (number + date + proof) activates Contact & Devis and is substituted into the fixed notice; the F-113 authorization gates `recrutement@` and CV invitations; F-214 remains a separate analytics filing and F-118 covers transfers. Media with identifiable people is personal data: publish only with a recorded release reference. `donnees@hay2010.ma` is the rights contact. No analytics or tag-manager script is configured in the CMS.

### 8.3 Permissions and standing bans

| Asset | Permission | Where filed |
|---|---|---|
| Client name | Written authorization per **Référence client** / **Mode nominatif** | `nameAuthorizationRef` / `clientAuthorizationRef` |
| Client or partner logo | Client + trademark holder permissions (loi 17-97) | `logoAuthorizationRef` + `trademarkPermissionRef` |
| Identifiable person / employee / gérant photo | Specific written authorization (loi 09-08 art. 1) | `releaseStatus` + `releaseReference` |
| Quote / testimonial | Written consent to the exact quote | `quoteConsentRef` |
| Photographer image / site | Licence or assignment; written site authorization | `rightsReference` + `siteAuthorizationRef` |

Default when a permission is missing: **no publication**, with « Références sur demande. » as the fallback. Standing bans: 2004 / « depuis 2004 », « depuis 2011 », « +20 ans », « ≈100 collaborateurs », RC 517, capital 6 M / 4,7 M / 500 000 MAD, historical addresses, generic « entreprise agréée », HTA-BT0 attributed to HAY2010, losing bids, participations, aggregator totals, expired qualifications shown as active, stock/AI/demo imagery presented as HAY2010 work.

### 8.4 Claims and statutory scoping

The **Registre des faits** is the only source of publishable claims; the admin's reference panel shows its **libellés approuvés**, and a content lint check rejects forbidden wording in seeded copy. RC, ICE, legal form and share capital stay on the **Page utilitaire Mentions légales** (plus the legal footer line and designated JSON-LD fields); IF/CNSS are omitted unless explicitly decided. Commercial body copy uses the brand **HAY2010**, never the legal name.

---

## 9. Seeding, migration and portability

There is no legacy content to migrate: the existing WordPress site is Porto demo material (template pages, lorem-ipsum posts, demo media). Take a backup before retirement; import nothing.

`scripts/seed.ts` creates the globals and the six pre-seeded **Domaines d'activité** from the verified **Registre des faits** base: legal identity, « Plus de 10 ans d'expérience », confirmed Rabat seat, confirmed contact mailboxes, and the two ONEE agréments as **pending Qualifications** until their certificates are filed. It is idempotent, leaves all media empty, seeds no CNDP receipt and no unvalidated figure, and leaves unconfirmed Domaines in draft. The **Administrateur** reviews the seeded copy before launch.

Collections export to JSON (Local API/REST or `pg_dump`); media stays in the bucket; pages read through a content adapter, so replacing the CMS does not rewrite the design. Adding a field, a Rubrique or a Domaine is a schema change plus a migration, built by the developer; deciding when it publishes remains an **Administrateur** action. No production data is edited by hand.

---

## 10. Admin UX and implementation notes

- French admin (`admin.user: 'users'`, `meta.titleSuffix: '— HAY2010'`); no page builder, no raw HTML field; rich text restricted to the brand's allowed marks.
- **Action dashboard** at `/admin` (§3) with direct links, expiry countdowns and severity ordering; help text on every field with a legal consequence (alt text, rights, client permission, people release, OMPIC warning, CNDP number, IF/CNSS, statutory scoping).
- Access functions per global/collection/field with unit tests; validation hooks for required alt text, rights, two-level authorization, Mode-specific proof, Qualification dates/proof, Domaine readiness, no blank CNDP number, unique slug, closing date after posting date, annual Actualité volume guidance.
- Revalidation tags: `homepage`, `page:a-propos`, `domaines`, `realisations`, `qualifications`, `references-partenaires`, `moyens`, `actualites`, `jobs`, `companyIdentity`, `media`; preview uses authenticated draft mode with `noindex`.
- Generated image variants, EXIF stripping, bucket/CDN allow-list, no upscaling beyond source resolution.
- `PAYLOAD_SECRET`, `BETTER_AUTH_SECRET`, OAuth client pairs, database URL and bucket credentials stay in environment variables; staff accounts are pre-provisioned (no public sign-up) with strong passwords and/or Google, LinkedIn or Facebook sign-in, per-account lockout and edge protection (Cloudflare Access as the second factor); no self-service email password reset at P1; the admin itself is `noindex`, absent from the sitemap and unlinked from the marketing site.
- Verification gate for the shipping app: `npm run typecheck`, `npm run lint`, the HTTP scenarios and the static architecture suite ([verification](../build/verification.md)). No runtime behaviour changes in this documentation pass.

---

## 11. Handoffs

| Destination | What this model provides |
|---|---|
| [Information architecture](information-architecture.md) | Nine Rubriques and three Pages utilitaires backed by globals/collections; six pre-seeded Domaines; publication-driven navigation and 404 behaviour; Phase 2 brochure derived from one global field. |
| [Réalisations strategy](realisations-strategy.md) | `realisations` fields, Mode switch, internal reference and written authorization, 0 / 1+ / ≥2-domain display, rights-cleared gallery, Qualifications cross-link. |
| [Brand direction](../brand/brand-direction.md) | Navy typographic hero fallback, true-colour documentary media rights, no stock or desaturation, brochure PDF slot. |
| [Registre des faits](../company/facts-register.md) | The guarded `companyIdentity` global as the place proofs are filed; Éléments conditionnés as data, not code; dashboard-linked owner actions. |
| [Forms](../forms/contact-careers-forms.md) | F-211 / F-113 receipt fields with checklist, proof and legal warning; expanded intake consumed by the render layer; no submissions collection; no applicant data. |
| [Editor guide](../handover/guide-editeur.md) (#54) | Self-service workflows, dashboard routine, expiry and anonymization controls, two-level authorizations, six-domain checklists. |
| [#55 documentation guard](https://github.com/mustaphaelou/hay2010website/issues/55) | Stable relative links to the glossary, ADR-0002, Référentiel and sibling specs; authority chain intact. |
| Hosting / #8 | Payload runtime, Postgres, object storage, backups, region, scheduled expiry revalidation and secrets. |

---

## 12. Acceptance criteria

- [ ] The **Administrateur** can file a **Preuve documentaire** and publish validated content from the back-office with no developer change or deployment.
- [ ] Every **Élément conditionné** carries a confirmation checklist, a source/proof field and a contextual legal warning; missing proof hides the item everywhere.
- [ ] The dashboard replaces the passive gates panel and links directly to each missing Phase 1 validation, expiring Qualification and pending media clearance.
- [ ] `companyIdentity` is seeded fail-closed from the Registre des faits; OMPIC 2004/2011, address, logo, people-release and CNDP warnings are inline; IF/CNSS are omitted by default.
- [ ] RC, ICE, legal form and share capital render only on **Mentions légales** (and the designated legal footer/JSON-LD fields), never in commercial body copy.
- [ ] Qualifications record all required fields with mandatory internal proof, optional public attestation, a 60-day warning and automatic public hiding past validity.
- [ ] Références client and Partenaires are distinct with separate name and logo authorizations, text-only by default.
- [ ] Moyens distinguish human roles from verified physical assets with real, rights-cleared equipment photography.
- [ ] Six Domaines d'activité are pre-seeded with readiness checklists; confirmed ones publish in Phase 1, others stay draft until the Administrateur publishes them.
- [ ] Réalisations offer explicit **Mode anonymisé** / **Mode nominatif**, 0 / 1+ / ≥2-domain progressive display and cross-links to the Phase 2 Qualifications Rubrique.
- [ ] Actualités offer exactly four guided formats under Loi 88-13 guardrails: no author, comments, RSS, journalistic features or daily cadence; annual volume guidance retained.
- [ ] The Phase 2 Brochure PDF auto-surfaces on À propos, Contact and the footer only when uploaded, and is completely hidden otherwise.
- [ ] Media rights distinguish company-owned site photos, licensed shoots, client marks and people releases; uncleared or stock visuals cannot publish.
- [ ] All globals, collections, voice rules, Rubriques, Domaines and Phases match the Référentiel, ADR-0002 and the sibling specifications; the shipping application is unchanged.

---

## 13. Change log

| Date | Change |
|---|---|
| 2026-11-09 | Initial decision (#5): Payload 3, structured content, roles, workflow, media rights, communiqués policy. |
| 2026-11-09 | Réalisations amendment (#6): anonymized cards, optional cover, `evidenceReference`, `caseStudiesLive`, teaser threshold. |
| 2026-11-09 | Forms amendment (#12): no application form or CV upload; F-211-gated contact form; `applicationFormLive` / `cvUploadLive` / `recrutementMailboxLive`. |
| 2026-11-28 | Re-baselined (#53) on the Référentiel éditorial and ADR-0002: Administrateur self-service evidence governance; guarded `companyIdentity` global seeded fail-closed from the Registre des faits; actionable compliance dashboard; structured Qualifications, Références client / Partenaires, Moyens, six Domaines, Réalisations Modes and progressive display, four Phase 3 Actualité formats, Phase 2 brochure slot; rights-cleared natural-colour media; code-flag gates retired; terminology aligned with the root glossary and sibling specifications. |
| 2026-12-17 | #156/#162: Projects gains `projectStatus` (required select `livre` default / `en-cours`, indexed, existing records → `livre`) and optional `expectedCompletion` (year only, labelled « Livraison prévue »), the engagement-evidence eligibility rule for an `en-cours` **Chantier en cours**, and the public `completed`/`ongoing` status; `results` optional; Modes unchanged. |
