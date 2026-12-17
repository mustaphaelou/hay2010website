# HAY2010 — Réalisations strategy

**Status:** re-baselined 2026-11-28 — ticket [#49](https://github.com/mustaphaelou/hay2010website/issues/49). Supersedes the credentials-led, fixed-threshold strategy resolved under [#6](https://github.com/mustaphaelou/hay2010website/issues/6).
**Authority:** the [Référentiel éditorial](../spec/referentiel-editorial.md) (§6 Trame, §7.5 Réalisations) fixes the structure; [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) ratifies Administrateur-owned evidence governance; the [Registre des faits](../company/facts-register.md) remains the sole authority for what may be claimed. Every term below follows the [root domain glossary](../../GLOSSARY.md).
**Scope:** the **Nos réalisations** Rubrique (`/realisations`), its **Fiches Réalisations**, and the homepage references teaser. The Rubrique inventory and canonical slugs belong to [information architecture](information-architecture.md); the back-office record definitions belong to [content model](content-model.md).
**Owner:** the **Administrateur** files Preuves documentaires and publishes Réalisations in the back-office. Adding, editing, anonymizing or withdrawing a Réalisation requires no code change and no deployment.

> **One-line rule:** publish a Réalisation only when the chosen Mode is satisfied and its Preuve documentaire is filed; until then the page says « Références sur demande » and shows no fabricated project.

---

## 1. Decision: progressive display, not a fixed gate

**Nos réalisations** is a **Phase 1** Rubrique that proves field experience through published **Réalisations**. It scales from an empty launch state to a filterable showcase without an artificial project count. Publication readiness is decided by the Administrateur from filed Preuves documentaires, not by a developer flag.

| Published state | What the page shows |
|---|---|
| **0 published Réalisations** | The honest fallback « Références sur demande. » with the references CTA. The page is complete: no placeholder card, no invented project, no empty gallery. |
| **1+ published Réalisations** | Project cards, each linking to its **Fiche Réalisation** built on the Trame (§2). Filter tabs remain hidden. |
| **≥2 Domaines d'activité with published Réalisations** | Domain filter tabs (« onglets de filtre par domaine »), generated only from Domaines d'activité that actually have a published Réalisation. |

Retired with this re-baseline:

- the legacy `0 / 1–2 / 3+` card-and-list split and the "3 approved named case studies" gate for detail pages — a **Fiche Réalisation** appears with the **first** published Réalisation, in either Mode;
- the "3 published projects" homepage teaser threshold — the teaser follows the same progressive logic (§4);
- any expectation that a Réalisation is published by editing code or waiting for a release.

A Domaine d'activité with no published Réalisation produces no tab and no card. The page never invents a threshold to make itself look fuller.

---

## 2. The Fiche Réalisation (project sheet)

The structure is the **Trame d'une Fiche Réalisation** fixed by the Référentiel éditorial §6: *Contexte ; Interventions de HAY2010 ; Résultat ; données techniques publiables ; galerie d'images documentaires*. The card is the short summary; the Fiche is the full document.

| Field / block | Publish rule |
|---|---|
| Object / title | One-line French description of the ouvrage, using precise technical wording; no superlative. |
| Location | Region by default; a commune only when it does not identify the client (§3). |
| Year | Completion or contract year, only when evidenced by the filed reference. |
| Domaine d'activité | One of the six canonical Domaines d'activité (Référentiel §5, glossary); it drives the filter tab. No new taxonomy, no legacy "métier/service" label. |
| Contexte | Short factual setup of the need and the site type; no client identity in Mode anonymisé. |
| Interventions de HAY2010 | The work actually performed, with the Mission's technical verbs — étudier, installer, raccorder, mettre en service, maintenir, rénover. A Prestation is described inside its Domaine d'activité, never as a separate entry. |
| Résultat | The verified outcome. No « attributaire » or award claim without the corresponding official result, and no unverified figure. |
| Données techniques publiables | Non-confidential, documented characteristics only (for example lengths, powers, numbers of points), when the proof file supports them. Amounts stay internal by default; client technical secrets are never published. |
| Galerie d'images documentaires | 0–5 rights-cleared documentary photos (§6). French alt text and a credit on each; no placeholder or substitution image. |

Blocks whose elements do not exist are **omitted**, never replaced by provisional text or a substitute image (Référentiel §6). A Fiche with no cleared photo is still publishable: it is typographic, not empty.

A Fiche Réalisation is neither a **Référence client** nor a testimonial. Client identity is governed by the Mode rules below and by the dedicated Phase 2 Rubriques (§5).

---

## 3. Modes de publication

The Administrateur explicitly chooses one Mode per Réalisation in the back-office, before publication. Both Modes require the internal contract/dossier reference that evidences the work; they differ in what may be shown about the client.

| | **Mode anonymisé** (default for confidential work) | **Mode nominatif** |
|---|---|---|
| Mandatory Preuve documentaire | An **internal contract or dossier reference**, filed with the record. It is the audit trail and is never published. | A **written client authorization**, filed before any identifying element goes live, **plus** the same internal contract/dossier reference. |
| Client identity | Client name and logo omitted; the buyer field stays internal only. | Client name published only after the written authorization; logo only under a separate authorization (§5). |
| Location | Commune/region generalized to the region level, or a commune only if it cannot identify the client. | Commune may be named when the authorization covers it. |
| Photography | Site photos only when cleared; **no client marks in frame** — crop or retouch them out. | Written site authorization, photographer licence/assignment, and releases for identifiable people. |
| Quote / testimonial | Omitted. | Only with written consent and the exact approved quote, inside the Fiche — never on the card. |
| Amount | Internal; never shown by default. | Internal; shown only with an explicit, documented decision and the contract reference. |
| Fiche Réalisation | Published with fully anonymized content. | Published with the authorized identity. |

Switching rules:

- Moving from Mode anonymisé to Mode nominatif requires the written authorization **first**. Silence is not consent; there is no "they did not say no" and no logo taken from a public source.
- If an authorization lapses or is withdrawn, the Administrateur reverts the record to Mode anonymisé or takes it offline. An identifying name, logo or mark never remains visible without its proof.
- Neither Mode permits a losing bid, a participation, an aggregator total or an unverified claim (§7).

### 3.1 Chantier en cours (`en-cours`)

A HAY2010 project still being delivered is a **Chantier en cours**, never a **Réalisation** (root glossary). The `projectStatus` select (`livre`, default / `en-cours`, required, indexed — #156/#162) separates the two; existing records migrate to `livre`, and the Modes and permission rules above are unchanged.

- **Engagement evidence.** Every `en-cours` record — anonymised or nominative — requires its engagement document in `evidenceReference`: a **bon de commande**, an **ordre de service** or a **contrat**. A procès-verbal de réception cannot exist before delivery and is never accepted as the ongoing record's evidence. The services relationship and the permission evidence (written client authorisation + reference for a named client; testimonial permission + reference for a testimonial) still refuse publication. `results` is optional.
- **Expected completion.** `expectedCompletion` is an optional whole four-digit year (2000–2100), admitted only when a dated engagement document records that deadline. It is refused on a `livre` record and without the engagement evidence; the public site never prints it as a date or a progress claim.
- **Never shown for an `en-cours` record:** a completion percentage, a progress bar, an unverified date, a client name without the written authorisation, a result or a testimonial.
- **Display.** The conditional « Chantiers en cours » band appears only when an ongoing record is published: on the homepage after the completed tiles (state B) or after the « Références sur demande » fallback (state A), newest first, at most two; on `/realisations` above the completed grid, newest first, every ongoing record, never filtered by `?domaine=`. The ongoing fiche shows « En cours » as `Statut` in its header metadata and omits the Résultats body; related fiches stay completed-only. The band never flips the homepage to the projects-first order, creates no new route (`/realisations/en-cours` is 404), and the filter tabs key on completed Réalisations only.

---

## 4. Where the Réalisations appear

**Nos réalisations (`/realisations`).** The three states of §1 apply to the completed grid. Cards carry the object, Domaine d'activité, location, year and — only when cleared — a cover; the Fiche carries the full Trame. Tabs reflect Domaines d'activité with published completed Réalisations, not a hardcoded list. The conditional « Chantiers en cours » band sits above the completed grid (or the fallback) when an ongoing record exists, newest first, unfiltered by the domain query (§3.1).

**Domaines d'activité pages.** The Trame d'un Domaine d'activité includes « Réalisations associées » (Référentiel §6). These are the **same** published Réalisations filtered by Domaine d'activité: no duplicate record and no separate publication workflow.

**Homepage teaser.** With zero published completed Réalisations it shows « Références sur demande » + CTA. From the first published completed Réalisation it may feature up to three published Réalisations, each under its own Mode rules. When an ongoing record is published, the conditional « Chantiers en cours » band follows the completed tiles (state B) or the fallback (state A), newest first, at most two; an ongoing record alone never promotes the page to the projects-first order. No client-logo band, no statistics strip, no "14 marchés" line, no threshold that blocks the teaser at three.

**CTAs.** The references CTA is a `mailto:` request. It creates no form and no form-specific CNDP dependency of its own; contact processing remains governed by the [Registre des faits](../company/facts-register.md) and the contact/forms specification.

---

## 5. Qualifications and adjacent Rubriques

- **Qualifications form a dedicated Phase 2 Rubrique** at `/qualifications`, not a block hardcoded inside Nos réalisations. Each Qualification carries issuing body, sector, class, code, covered domain, effect and validity dates, a mandatory internal Preuve documentaire, an optional public attestation toggle, a 60-day expiry warning and automatic hiding past its validity date (Référentiel §7.4). Do not duplicate agréments, classifications or expiry data in this document; use the Qualification records defined in [content model](content-model.md) and the Rubrique defined in [information architecture](information-architecture.md).
- Before that Rubrique is live, Nos réalisations displays **no credential list and no generic « entreprise agréée » / « partenaire officiel » claim**. The Registre des faits stays the authority for any claim.
- **Références client and Partenaires** belong to the separate Phase 2 Rubrique `/references-partenaires`, with two distinct authorizations — one for the organization's name, one for its logo; without logo authorization the name alone is shown. The fallback « Références sur demande » is not a disguised client list.
- The nine-Rubrique inventory, the Phase 1 five-link navigation and the Phase 2/3 institutional dropdown under **À propos** are fixed by the Référentiel and by [information architecture](information-architecture.md); this document does not redefine them.

---

## 6. Rights, privacy and documentary imagery

The media workflow distinguishes company-owned site photos, licensed shoots, client marks and identifiable people with signed releases (Référentiel §7.7). An image whose rights are not cleared cannot publish.

- **Site authorization:** written, per site; transformer stations and restricted installations need explicit authorization.
- **Photographer:** licence/assignment on file for each shoot.
- **People:** a specific written authorization per identifiable person (loi 09-08 art. 1); prefer hands, backs and wide PPE shots.
- **Client marks:** none in frame in Mode anonymisé — crop or retouch; no logo borrowed from a public source.
- **Captions/alt:** French, descriptive, no keyword stuffing; a caption where the image is itself the evidence, plus the credit.
- **Personal data:** no personal data is stored beyond a released photo and its release reference. A testimonial needs written consent to the exact quote.
- **Visual treatment:** natural true-color documentary photography (Référentiel §8). With no cleared photo, use the clean navy typographic hero — never stock, AI-generated or demo imagery, and never brand photography recaptioned as a project.
- The Administrateur sees pending authorizations and missing proofs in the back-office compliance dashboard (Référentiel §7.3); clearing them needs no deployment. The editor's operating routine is described in the [editor guide](../handover/guide-editeur.md).

---

## 7. Evidence tiers and standing bans

### 7.1 Evidence tiers

| Tier | Evidence filed by the Administrateur | What may be published |
|---|---|---|
| **A — confirmed, Mode anonymisé** | Contract/réception in the internal file, recorded as Preuve documentaire | Card and Fiche: object, Domaine d'activité, region, year, scope; no client identity, logo, marks, amount or quote. |
| **B — authorized, Mode nominatif** | Tier A + written client authorization | Tier A plus the client name. |
| **C — cleared enrichment** | Tier B (or Tier A for anonymized site photos) + logo/photo/quote rights as applicable and an approved Fiche | Cleared gallery, testimonial inside the Fiche, and logo where separately authorized. |

Tier A is sufficient for a card **and** a Fiche; B and C are upgrades, never prerequisites. The site never publishes a tier it cannot evidence.

### 7.2 Standing bans

Never published as a Réalisation or as evidence of one:

- losing bids, participations, « admissible, non retenu » status or technical evictions — procurement history is not field experience;
- aggregator totals or win counts without per-project attribution;
- stock, AI-generated or demo imagery presented as a HAY2010 project, or reused brand photography captioned as one;
- unverified claims — the year 2004, « +20 ans », « ≈100 collaborateurs », unconfirmed coordinates, another legal entity's Qualification, or an expired Qualification shown as current;
- a client name, logo, photo or quote without the Mode-specific Preuve documentaire; an un-cleared image; an amount by default.

**Why these bans persist.** The 2026-11-09 verification found that the official procurement records naming HAY2010 place it as a bidder, not an awardee; the Khemisset official PV was not located; and the aggregator's totals have no per-project attribution. Those records are therefore not Réalisations. This is historical context for the bans, not a source of publishable claims — the [Registre des faits](../company/facts-register.md) is the current authority.

---

## 8. Administration and acceptance

**Workflow.** The Administrateur files the internal contract/dossier reference, selects Mode anonymisé or Mode nominatif, completes the Fiche fields and gallery rights, and publishes. The page, the Domaines d'activité associations and the homepage teaser then reflect the published record. Withdrawal or reversion to anonymisé is reversible and leaves no placeholder behind.

**Acceptance criteria**

- [ ] With zero published Réalisations the page shows exactly « Références sur demande. » and no fabricated card or image.
- [ ] From the first published Réalisation, cards and Fiches follow the §2 Trame; no three-Réalisation gate remains.
- [ ] Filter tabs appear only once at least two Domaines d'activité have published Réalisations, and only for those Domaines.
- [ ] Every Mode anonymisé record has a mandatory internal contract/dossier reference, hides client identity and shows no client mark in its photos.
- [ ] Every Mode nominatif record has a written client authorization filed before the name or logo is published.
- [ ] Every `en-cours` Chantier en cours has its engagement evidence (bon de commande, ordre de service or contrat — never a PV de réception), shows « En cours » on its fiche, never shows a result, progress figure or unverified date, and appears in the conditional band only (newest first, at most two on the homepage).
- [ ] No credential is hardcoded in Nos réalisations; Qualifications cross-link to the dedicated Phase 2 Rubrique.
- [ ] No losing bid, aggregator total, stock imagery or unverified claim appears; terminology matches the root glossary.
- [ ] The shipping application is unchanged: this is a documentation-only re-baseline.

---

## 9. References and change log

- [Référentiel éditorial — §6 Trame, §7.5 Réalisations](../spec/referentiel-editorial.md)
- [ADR-0002 — Référentiel éditorial et gouvernance de la preuve par l'Administrateur](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)
- [Root domain glossary](../../GLOSSARY.md) · [Registre des faits](../company/facts-register.md)
- [Information architecture](information-architecture.md) · [Content model](content-model.md) · [Editor guide](../handover/guide-editeur.md)

| Date | Change |
|---|---|
| 2026-11-09 | Initial decision (#6): credentials-led references page, zero-reference launch, anonymized cards, permission campaign, fixed display thresholds. |
| 2026-11-28 | Re-baselined (#49) on the Référentiel éditorial and ADR-0002: documented Fiche Réalisation Trame, explicit Mode anonymisé / Mode nominatif rules, progressive 0 / 1+ / ≥2-domain display, Qualifications cross-linked to their dedicated Phase 2 Rubrique, Administrateur-owned evidence governance; legacy gates retired. |
| 2026-12-17 | #156/#162: added the `en-cours` **Chantier en cours** rule (engagement evidence, optional evidenced `expectedCompletion`, banned progress/result/date/testimonial claims, conditional « Chantiers en cours » band and fiche `Statut` → « En cours », no new route, homepage order never flipped). |
