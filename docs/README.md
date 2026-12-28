# HAY2010 documentation

The index of every document. Read the task table first; the full table below
lists every file, what question it answers and its status.

**Status:** `current` — authoritative, edit it (a proposed document is current while it is the active text; its header records the pending decision) · `record` — dated evidence, append only · `superseded` — kept for history, do not implement it.

## I need to…

| I need to… | Read |
|---|---|
| run the gate, or debug a failing PR | [verification.md](build/verification.md) §Merge gate, §Scenarios, §Reading CI failures |
| change the card system or debug the browser gate | [verification.md](build/verification.md) §The browser gate (cards), [ADR-0013](adr/0013-required-card-browser-gate.md) |
| build or modify the Carte de présence | [presence-map.md](spec/presence-map.md), [ADR-0014](adr/0014-first-party-pmtiles-presence-map.md) |
| work in a ticket worktree beside another agent | [worktrees.md](agents/worktrees.md) |
| change the header or navigation | [brand-direction.md](brand/brand-direction.md) §2.4, [header-css-audit.md](build/header-css-audit.md), `tests/http/header.test.ts` |
| change the CMS or content model | [cms.md](build/cms.md) §4, [content-model.md](content/content-model.md) §5 |
| deploy or roll back | [deploy.md](ops/deploy.md) §1, §4, [runbook.md](ops/runbook.md) §4 |
| cite a fact or a gated claim | [facts-register.md](company/facts-register.md) §3, [GLOSSARY.md](../GLOSSARY.md) |
| understand a decision | [docs/adr/](adr/) (oldest to newest) |
| add or change security evidence | [security-program.md](security/security-program.md) §5, [docs/security/evidence/](security/evidence/) |

## All documents

| Path | What it answers | Status |
|---|---|---|
| `docs/adr/0001-cahier-des-charges-governs-structure.md` | Why did the cahier des charges govern structure, and what superseded it? | superseded |
| `docs/adr/0002-referentiel-editorial-and-admin-evidence-governance.md` | Why does the Référentiel éditorial govern structure while the Administrateur governs evidence? | current |
| `docs/adr/0003-operational-client-logos-without-cms-evidence-gate.md` | Why are homepage client logos exempt from the CMS evidence gate? | current |
| `docs/adr/0004-public-r2-media-with-delete-on-revocation.md` | Why is public R2 media withdrawn by deletion instead of access control? | current |
| `docs/adr/0005-phase-1-conditioned-element-eligibility.md` | How is Phase 1 conditioned-element eligibility derived from a code-owned registry? | current |
| `docs/adr/0006-phase-1-security-program.md` | What does the Phase 1 security program verify, and which controls block a merge? | current |
| `docs/adr/0007-tesla-reference-trame.md` | How did the first web trame reference Tesla without adopting Tesla's identity? | superseded |
| `docs/adr/0008-one-publication-decision-owns-public-presence.md` | Why does one pure publication decision own public presence, and what stays outside it? | current |
| `docs/adr/0009-tesla-like-redesign.md` | Why does the website now adopt a Tesla-like product-catalogue identity, and what stays HAY2010? | current |
| `docs/adr/0010-better-auth-staff-sign-in.md` | Why does staff sign-in use Better Auth, and how are social providers kept staff-only? | current |
| `docs/adr/0011-espace-client.md` | Why is the Espace client a separate identity domain behind a read-only Odoo seam? | current |
| `docs/adr/0012-image-led-card-system.md` | Why do public card surfaces use one image-led FeatureCard and native CardCarousel instead of grids and text-only info cards? | current |
| `docs/adr/0013-required-card-browser-gate.md` | Why does every non-doc change also pass a required Chromium + WebKit card browser gate, and what does it assert? | current |
| `docs/adr/0014-first-party-pmtiles-presence-map.md` | Why does the Carte de présence use MapLibre GL JS and R2-hosted PMTiles instead of Google Maps or static SVG? | current |
| `docs/adr/0015-buffer-style-client-logo-marquee.md` | Why does the homepage Logo client strip use a Buffer-style CMS-driven shadcn marquee on white instead of #156's static 8-mark wrap? | current |
| `docs/agents/worktrees.md` | How do ticket worktrees, ports, the CMS lock and integration merges work? | current |
| `docs/analysis/frontend-analysis-2026-12-05.md` | What was the state of the live frontend on 2026-12-05, and what did it imply? | record |
| `docs/analysis/portfolio-homepage-spec.md` | What did the portfolio homepage prototype specify, and which decisions did it record? | record |
| `docs/analysis/portfolio-prototype-review.md` | What did the portfolio homepage prototype build, and what did its review find? | record |
| `docs/analysis/cards/rollout-audit.md` | What historical browser checks and production captures supported the image-led card rollout before the required browser gate replaced them? | superseded |
| `docs/brand/brand-direction.md` | What is the HAY2010 identity system for tokens, typography, header, imagery and assets? | current |
| `docs/build/change-request-homepage-css.md` | Which homepage CSS and component changes were requested on 2026-11-28? | record |
| `docs/build/change-request-page-context.md` | Which page-context seam changes were requested, and were they shipped? | record |
| `docs/build/change-request-retired-docs.md` | Which superseded CDC and wayfinder records were retired on 2026-12-05? | record |
| `docs/build/change-request-sharp-0.35.6.md` | Why was Sharp upgraded to 0.35.6, and how was that change verified? | record |
| `docs/build/cms.md` | How do the embedded Payload CMS, its content model, seed and migrations work? | current |
| `docs/build/content-seam.md` | What is the content seam contract every page, navigation and metadata change must follow? | current |
| `docs/build/crawler-surface.md` | Where do canonical URLs, metadata, JSON-LD, the OG card, robots and sitemap live? | current |
| `docs/build/glass-header.md` | What was the glass-capsule navbar's design, state, preferences and verification record (superseded 2026-12-14 by the solid bar)? | superseded |
| `docs/build/header-css-audit.md` | Which container-query header switches and browser measurements were verified? | record |
| `docs/build/homepage-css-audit.md` | Which homepage CSS, component and accessibility findings were audited and applied? | record |
| `docs/build/p1-audit.md` | What did the P1 content, keyboard, motion, breakpoint and performance audit find? | record |
| `docs/build/verification.md` | How do I run the one test command, its scenarios and the merge gate? | current |
| `docs/company/facts-register.md` | Which HAY2010 facts may be published, and which still wait for a Preuve? | current |
| `docs/content/content-model.md` | What is the content model and the Administrateur's publication-readiness workflow? | current |
| `docs/content/information-architecture.md` | What are the nine Rubriques, six Domaines d'activité and their canonical URLs? | current |
| `docs/content/realisations-strategy.md` | How are Réalisations published, anonymised and shown across the phases? | current |
| `docs/forms/contact-careers-forms.md` | What are the Contact, Devis and Carrières forms' fields, gates, backend and privacy rules? | current |
| `docs/handover/README.md` | What is in the Phase 1 handover dossier, and what is done versus still to do? | current |
| `docs/handover/contenu-attendu.md` | Which Preuves documentaires must the Administrateur file to unlock each conditioned element? | current |
| `docs/handover/formation.md` | What is the two-hour editor training plan, and what is its sign-off record? | current |
| `docs/handover/guide-editeur.md` | How does the Administrateur publish, unpublish and unlock content in the back office? | current |
| `docs/handover/ownership.md` | What ownership and access confirmation must be signed before handover is complete? | current |
| `docs/homepage/README.md` | Which homepage prototype variant did the owner choose, and what did it settle? | record |
| `docs/hosting/deployment-decision.md` | What is the first deployment target, staging URL and hosting decision? | current |
| `docs/legal/analytics-consent-legal-pages.md` | What was decided about analytics, consent and the legal pages? | current |
| `docs/legal/cndp-filings-launch-compliance.md` | What CNDP filings and launch-compliance actions must be done before launch? | current |
| `docs/legal/2026-12-23-espace-client-privacy-review.md` | What did the 2026-12-23 Espace client privacy/cookie review cover, and what still needs HAY2010/counsel/CNDP confirmation? | record |
| `docs/ops/deploy.md` | How is HAY2010 deployed through CI, GHCR and Coolify, and how is it rolled back? | current |
| `docs/ops/external-steps.md` | Which operator actions and repository settings cannot be proven from this repository? | current |
| `docs/ops/runbook.md` | How does a second operator deploy, roll back, back up, restore and run the site? | current |
| `docs/research/ci-cd-workflow-improvements.md` | What were the measured CI/CD weaknesses and improvement options for this repository? | record |
| `docs/research/hay2010-company-activity-and-careers.md` | What does public research say about HAY2010's company activity and recruitment? | record |
| `docs/research/open-source-company-location-maps.md` | Which open-source mapping libraries and tile stacks fit a company location map, and how do they compare with HAY2010's MapLibre + PMTiles stack? | record |
| `docs/research/tesla-com-structure-type-and-design.md` | What are Tesla's structure, typography, palette and design traits, and what transfers? | record |
| `docs/research/tesla-layout-blocks-and-minimal-ui.md` | What block vocabulary, card anatomy and minimal UI grammar did Tesla use? | record |
| `docs/research/tesla-ui-ux-interaction-patterns-and-gap-audit.md` | What Tesla UI/UX interaction patterns exist in primary sources, and what gaps remain in HAY2010? | record |
| `docs/security/asvs-checklist.md` | Which ASVS controls does HAY2010 Phase 1 claim, and where is the evidence for each? | current |
| `docs/security/evidence/` | What dated evidence records the security program's runs and observations? | record |
| `docs/security/quarterly-checklist.md` | What is the quarterly infrastructure security checklist, and where is its record? | current |
| `docs/security/security-program.md` | What is the Phase 1 security program's scope, controls, budget and governance? | current |
| `docs/security/waiver-register.md` | Which dependency advisory waivers are active, and what makes a waiver valid? | current |
| `docs/seo/seo-metadata.md` | What are the SEO, metadata, structured data, sitemap and legacy-URL decisions? | current |
| `docs/spec/agent-orientation.md` | How should the repository's front door, documents index and docs gate work? | current |
| `docs/spec/p1-website-build.md` | What is the Phase 1 website build brief, its scope and its delivery plan? | current |
| `docs/spec/presence-map.md` | What are the product, CMS authoring, visual, privacy and verification rules for the Carte de présence? | current |
| `docs/spec/referentiel-editorial.md` | What is the canonical editorial baseline for structure, voice, identity and phases? | current |
| `docs/spec/tesla-like-trame.md` | What are the Tesla-like tokens, shell, templates, imagery path and gates? | current |
| `docs/spec/tesla-redesign-plan.md` | What was the file-by-file build plan for the superseded Tesla-reference redesign? | superseded |
| `docs/spec/trame-reference-tesla.md` | What were the superseded Tesla-reference type tokens, page grammar and gates? | superseded |
