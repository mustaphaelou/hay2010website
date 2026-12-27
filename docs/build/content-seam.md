# The content seam — contract for every content ticket

> **Read this first if** you are writing any page, navigation, sitemap or metadata code — §1, §4 and §5.
> **Sections:** 1 The content source · 2 Code-owned vs content-owned · 3 Fixture corpus and scenarios
> · 4 The rubrique registry · 5 Publication decision and its gate layers · 6 Layout and the 404 document
> · 7 Navigation surfaces · 8 `/en` reserved · 9 How #29 plugs the CMS provider in
> · 10 Implemented by #30 · 11 Environment summary · 12 Verification

Status: established by ticket #21. Read this before writing any page, navigation,
sitemap or metadata code in the P1 build.

> **Publication decision contract
> ([ADR-0008](../adr/0008-one-publication-decision-owns-public-presence.md),
> #164).** One pure publication-decision module owns public presence; §5 is its
> contract and §4 its policy/state split. The proxy, content providers, page
> guards, listings and admin panels ask it — they do not decide. Gate ownership
> and the Phase 1 gate set are unchanged: code-owned tier, Domaine and family
> limits stay policy in code and the Administrateur's CMS publication remains
> the content decision. The migration is complete (#166–#170): no provider,
> guard, route or admin panel carries a second gate, reason or compatibility
> view; the contract below is authoritative.
> The synchronous rules seam and state-aware reader seam in §1 (#203/#205)
> carry the proxy, route gate, Rubrique site module and hidden-link filtering;
> the pure module still owns the verdict.

The seam is the only door between rendering code and content. It exists so the
whole gate strategy is testable without a database, so the CMS (#29/#30) can
replace the fixture corpus without touching pages, and so a closed gate can
never leak through a surface nobody remembered to update.

```
proxy.ts ─┐
pages ────┼─→ lib/content/index.ts ─→ ContentSource ─→ fixture corpus modules
header ───┤                               └───────────→ Payload CMS (#29, dynamic import)
drawer ───┤
footer ───┤
sitemap ──┤
404 page ─┘
```

No page, navigation, footer, sitemap or metadata file may import a provider or
the CMS directly. `lib/content/index.ts` is the only place that selects one.

---

## 1. The content source

`lib/content/index.ts`

```ts
getContentSource(): Promise<ContentSource>
getContentProviderName(): "fixture" | "cms"
```

| Env var            | Default   | Meaning                                          |
| ------------------ | --------- | ------------------------------------------------ |
| `CONTENT_SOURCE`   | `fixture` | `fixture` (checked-in corpus) or `cms` (#29).     |
| `CONTENT_SCENARIO` | `p1`      | Fixture gate scenario, see §3. Ignored by `cms`. |

These values are parsed and validated once by `lib/runtime-config.ts` (#79): the
content seam consumes `content.mode`, `content.scenario`, `databaseUrl` and the
normalised `serverUrl` from `readRuntimeConfig()`, never `process.env` directly.
There is deliberately **no build-phase downgrade** (#80): `CONTENT_SOURCE=cms`
stays `cms` during `next build` (`NEXT_PHASE=phase-production-build`), and the
build stays hermetic because no route renders content — every public route is
`force-dynamic`. The build only tolerates the blank runtime values Payload's
configuration descriptor needs; a running server (no `NEXT_PHASE`) fails closed
when any CMS requirement is missing.

The provider is resolved once per process. The CMS branch is a **dynamic
`import()`** (`providers/cms.ts`) so a fixture build/test never bundles Payload,
a database driver or `payload.config.ts`.

### `ContentSource` — `lib/content/types.ts`

| Method | Returns | Raw facts supplied to the Publication reader |
| --- | --- | --- |
| `readRubriqueSnapshots(key?)` | `RubriqueSnapshot[]` | Canonical registry order when no key is supplied, or one narrowed subject: `{ key, hasPublishedRevision, document }`. Document presence is the required-page-document fact; an unregistered key yields `[]` before any storage read. |
| `readDomaineSnapshots(slug?)` | `DomaineSnapshot[]` | Canonical CDC order, or one narrowed slug: `{ slug, hasPublishedRevision, document }`. Unknown or malformed slugs are rejected against the code-owned registry before any query and yield `[]`; a known slug with no stored row is one snapshot with `false` / `null`. |
| `readRealisationSnapshots(slug?)` | `RealisationFamilySnapshot` | `{ candidates, hasPublishedCaseStudy }`: candidates in `featured`-then-newest order, each `{ slug, hasPublishedRevision, document }`. `hasPublishedCaseStudy` stays the whole-family fact when a slug narrows the candidates; an unknown slug yields no candidate while keeping that fact. |
| `readActualiteSnapshots(slug?)` | `ActualiteSnapshot[]` | Candidate order, or one narrowed slug: `{ slug, hasPublishedRevision, document }`. The raw document never carries derived `hasRequiredContent`: the reader derives that rule. Empty at P1 (the CMS candidate stub). |
| `readOffreEmploiSnapshots(slug?)` | `OffreEmploiSnapshot[]` | `featured` first then `postedAt` descending (forms doc §4.2), or one narrowed slug: `{ slug, hasPublishedRevision, document, openingStatus, closingAt? }`. Never pre-filtered by opening state or closing date. |
| `getCareersChannel()` | `CareersChannel` | The F-113 channel state: `recruitmentMailboxLive` plus the CNDP reference. `lib/content/conditioned.ts` decides eligibility (`careersChannelEligibility`) and the site layer derives from it — Élément conditionné eligibility, outside the Publication decision (ADR-0008). Fails closed; never CMS-editable (#30). |
| `getMedia(id)` | `MediaRecord \| null` | Only rights-cleared records leave the seam; Droits sur l'image stays its own module and outside the Publication decision. |
| `getClientLogos()` | `ClientLogo[]` | Active **Logos client** only, in display order (`_order` ascending, `createdAt` fallback). `[]` in fixture mode and on a fresh database, so the Accueil band is omitted. |

### Uniform publication snapshots and the policy set (#204/#208)

`ContentSource` is the raw, decision-free contract: these five uniform
snapshot readers plus the three non-publication reads above — exactly eight
methods. The eleven legacy publication methods and the ten per-family policy
getters were retired in #208. Omitting the identifier lists the whole family
in canonical order (registry order for Rubriques, CDC order for Domaines,
`featured` then newest for Réalisations and offres d'emploi, candidate order
for Actualités); passing one narrows it. The Réalisation snapshot always
carries the whole-family `hasPublishedCaseStudy` fact.

Snapshots carry only stored **Published revision** facts, raw documents with
unfiltered `ContentLink`s, and raw record facts — never a Publication decision
or verdict, never filtered links, and never derived Actualité
`hasRequiredContent`. Both adapters map raw links; the CMS adapter is
completely decision-free (no `publication-decision` import, no
`AsyncLocalStorage` cycle guard and no link filter). It reads stored main rows
without draft mode and validates unknown Domaine slugs against the code-owned
registry before any query; its Réalisation and Actualité snapshot reads remain
documented empty stubs until those CMS reads land. Hidden-link filtering lives
only in the Publication reader.

The five family policies are one `PublicationPolicySet`
(`lib/content/publication-policies.ts`: `PRODUCTION_PUBLICATION_POLICIES`,
re-exported with `getPublicationPolicySet()` by `lib/content/index.ts`). The
fixture adapter's one scenario builder, `getFixturePublicationPolicySet()`,
builds the five scenario policies from the active scenario's gate maps and
remains confined to the fixture adapter and the content-seam entrypoint
(ADR-0008). There is no per-family policy getter.

### Publication rules and reader seams (#205)

Two cleanly separated seams sit between callers and the pure decision:

- **Rules seam** — `lib/content/publication-rules.ts`:
  `createPublicationRules(policySet)` and `getPublicationRules()` expose a
  synchronous, database-free `checkRules(subject)` returning a pure
  `PublicationDecision` or `{ status: "unknown" }`. It accepts no
  `ContentSource`. `getPublicationRules()` resolves the active policy set
  synchronously through the content seam (`getPublicationPolicySet()`), so a
  `RuntimeConfigError` reaches the proxy's synchronous fail-closed `try/catch`.
  Unregistered Rubrique keys, unregistered Domaine slugs and malformed slugs
  (blank, padded, or carrying URL delimiters/whitespace) return
  `{ status: "unknown" }` without throwing and without touching content. A
  syntactically valid content slug (Réalisation, Actualité, offre d'emploi) is
  a rules subject even when no content record exists: with no publication
  state available, `checkRules` returns the rules-only decision —
  `state-required` in production, or `not-public` when a scenario policy
  closes it — never `unknown`. Used by `proxy.ts` (legacy `/blog/` redirect
  check) and `lib/site/route-gate.ts`.
- **Reader seam** — `lib/content/publication-reading.ts`:
  `createPublicationReader(sourceOrResolver, policySet)` and React
  `cache()`-bound `getPublicationReader()` expose
  `read(subject, { asOf, filterHiddenLinks }?)` and
  `list(family, { asOf, filterHiddenLinks }?)` returning public documents only.
  Subject validation (registered Rubrique key, registered Domaine slug,
  semantic slug shape) rejects unregistered registry keys/slugs and malformed
  slugs with `{ status: "unknown" }` before any source call. A valid subject
  absent from the family snapshot (a syntactically valid Réalisation, Actualité
  or offre d'emploi slug, or a registered Domaine slug with no stored record)
  requires the family snapshot read: `read` then returns
  `{ status: "unknown" }` and `list` omits it. Outcomes are structurally
  non-leaking: `public` carries
  `document`; `not-public` carries only `blockers`; `unknown` carries neither.
  A full evaluation that returns `state-required`, or a public decision
  without a raw document, throws an invariant error instead of guessing.
  Actualité required content (`title.trim().length > 0 && blocks.length > 0`)
  is derived here from the raw document. `asOf` defaults to `new Date()` at
  call time and is forwarded explicitly for the offre d'emploi closing-date
  rule. `filterHiddenLinks` defaults to `true` (see below).

The reader memoises one raw snapshot promise per family per reader (plus the
lazy public Rubrique set), so `read`, `list` and hidden-link filtering share
one snapshot pass inside a render pass; rejected promises are evicted so
retries succeed, and two readers never share state. `getPublicationReader()`
is bound to React `cache()` and resolves `getContentSource()` lazily; nothing
is cached across requests. The site publication modules keep no React cache of
their own: the reader runtime binding is the sole per-render-pass coalescer,
so a rejected snapshot promise evicted by the reader can be retried in the
same pass.

Hidden-link filtering runs inside the reader before a public document leaves
it: links in `PageDocument`, `DomainDocument` and `ActualiteDocument` blocks
(`hero.links[]`, `intro.link`, `credentials.link`, `contact-cta.link`) and
`CaseStudyDocument.relatedProjects` are stripped when a root-relative internal
href targets a registered Rubrique route that is not in the public Rubrique
set computed from raw Rubrique snapshots with the same policy set (never
recursively filtering). Trailing slashes are normalised and query/hash ignored
for matching; `mailto:`, `http`/`https`, protocol-relative and non-Rubrique
internal links stay intact, and all other document/block fields are preserved.
Self-links and mutual links never recurse.

`read`/`list` accept `{ filterHiddenLinks?: boolean }`, defaulting to `true`.
Normal page reads keep the default, so a Rubrique snapshot failure during
hidden-link filtering rejects the read and propagates as 5xx. `buildSiteSitemap`
passes `filterHiddenLinks: false` for its URL-only projection: it skips
hidden-link filtering (and therefore any Rubrique snapshot dependency) while
still applying each family's publication decision. A Rubrique outage can no
longer drop healthy Domaine or Réalisation sitemap URLs; each listed family's
own read error still propagates to the sitemap's per-family catch.

`lib/site/rubriques.ts`, `domaines.ts`, `projects.ts`, `careers.ts` and
`actualites.ts` delegate their publication reads to the reader (a not-public
view carries a null document); `lib/site/route-gate.ts` and `proxy.ts`
delegate their rules-only evaluations to the rules seam. `lib/site/routes.ts`
holds the pure route constants so the proxy and route gate stay React-free and
database-free. `lib/site/sitemap.ts` exposes `buildSiteSitemap(reader)`, which
`app/(frontend)/sitemap.ts` calls with `getPublicationReader()`; each family
is read independently with `{ filterHiddenLinks: false }` and degrades
independently. `getPublishedActualites()` delegates solely to the reader, which
owns the family gate, required-content check and hidden-link filtering. The
site modules keep their exported function names and keep no `react` `cache()`
wrapper. The legacy synchronous Actualité compatibility helper
(`decideActualite`, `ActualitePublicationView`, `toActualiteDocument`,
`evaluateActualiteCandidate` and `ActualiteCandidate`) is removed. The legacy
methods, policy getters and CMS link-decision machinery are gone (#208).

Domain types are trame-oriented. The block union (`ContentBlock`) covers the
fixed trames: `hero`, `intro`, `presentation`, `prestations`, `methods`,
`domaines`, `reperes`, `engagements`, `credentials`, `contact-cta`, `sections`,
`steps`. **A block is optional**: a renderer omits
an absent block, it never fills a placeholder (DEV-006). Page tickets may add
block kinds, but must keep the existing ones working. The total list lives in
`CONTENT_BLOCK_KINDS` (`lib/content/model.ts`), asserted both ways against the
union: adding a kind without inventorying it fails the build in one named
place. Jobs are content documents supplied by `readOffreEmploiSnapshots()`,
filtered by the Publication reader through `getOpenJobs()` and rendered inline
(below), never a
page-document block: there is no `openings` kind.

`PageDocument` / `DomainDocument` carry `title` and `description` for the page
h1 and metadata; page tickets add the decided copy, #32 wires metadata.

**Logo client (#68/#69, ADR-0003).** The Accueil trust strip is an
operational collection, not a block of the homepage document: `getClientLogos()`
returns the active marks (`{ id, name, logoUrl }`) in display order, and the
page passes them to `HomeClientLogos` as a prop (the page reads the seam once
per render pass through `lib/site/client-logos.ts`). The heading « Ils nous font
confiance » is code-owned interface copy; the marks and their order are
content-owned. The fixture provider returns `[]` and the seed writes none, so
the merge gate and a fresh database render no band at all — never a placeholder.
Unlike `getMedia()`, the record carries no rights gate: ADR-0003 deliberately
exempts **Logo client** from the ADR-0002 evidence workflow, so it is modelled
as its own seam record rather than a `MediaRecord`.

---

## 2. Code-owned vs content-owned

| Code-owned (`lib/site/`, `lib/content/conditioned.ts`)               | Content-owned (`content/` today, CMS from #30)            |
| -------------------------------------------------------------------- | --------------------------------------------------------- |
| Legal identity and contact channels: `company.ts`                    | Page copy and blocks                                      |
| Conditioned-element eligibility and registry: `conditioned.ts` — it decides whether an element may appear on a page that is already reachable, never route reachability (ADR-0005) | — |
| Rubrique keys, CDC titles, nav labels, routes, tiers: `rubriques.ts`; the publication policy, conditions, blocker order and messages: the pure publication-decision module (ADR-0008) | Publication state: fixture scenario facts, or the CMS **Published revision** per document |
| Domain route prefix: `domaines.ts` | Domain documents and their titles |
| Thin consumers of the decision: `gates.ts`, `route-gate.ts` | Utility page copy |
| Accueil trust-strip heading (`home-client-logos.tsx`) | **Logo client** records and their display order (`client-logos`) |
| Careers F-113 gate (the adapter and the one closed constant): `conditioned.ts`; approved careers copy, metadata and `mailto:` builders: `careers.ts` | Job opening records |
| Canonical origin (until #32): `site.ts` | Actualités documents |

Identity and navigation constants never become CMS-editable (content model §3).

**Contact channels (#26, updated by ADR-0014).** The primary mailbox
(`contact@hay2010.ma`), the registered address, and the default Hay Er-Riad,
Rabat Siège social coordinates are code-owned (`lib/site/company.ts`). The
first-party Carte de présence (`ADR-0014`) is now cleared to display the Rabat
Siège social pin (with an optional CMS `hqCoordinates` override on the
`contact` global) and opted-in completed Réalisations. The remaining channels
the facts register has **not** cleared — phone, opening hours, and social
profiles — stay absent from the content model: no block kind carries them, and
the contact page renders nothing for them (no empty shell, no placeholder).
Clearing one of those channels today is a code-owned change; re-adding a
content block for it would be a deliberate model change — a new kind in
`ContentBlock`, its `CONTENT_BLOCK_KINDS` entry and a renderer — not a
content-data edit.

**Legal exception (#28).** The mentions légales and the politique de
confidentialité are code-owned in `lib/legal/`: the identity block (facts
register §2.1), the approved §4.2/§4.3 copy, the retention/rights sections and
the cookies table. Their page documents in the content source only register the
route for the sitemap and the gate — no blocks, no title, no description — and
the route files still call `requirePublishedRubrique()` first, so the normal
gate decides reachability. The admin can neither edit nor remove the legal copy
(#30 verifies); `tests/architecture.test.ts` guards the boundary. Their
metadata defaults are code-owned in `lib/legal/metadata.ts` until #32's
`lib/seo.ts` takes over.

---

## 3. Fixture corpus and scenarios

```
content/fixtures/
  site.ts                    documents shared by every scenario
    pages:   { "<rubriqueKey>": { title?, description?, blocks: [] } }
    domains: [ { slug, title, description?, blocks: [] } ]   ← the five CDC domains
    actualites: []
    jobs: [ { slug, title, contractType, location, summary, status, postedAt?, closingAt? } ]
    projects: [ { slug, title, service, domains, location, year, status?, … } ]   ← completed case studies + synthetic ongoing Chantiers en cours (#162)
    media: []
  scenarios/
    p1.ts                    launch state
    p2.ts                    + Moyens, Références, all five domains
    p3.ts                    + Actualités
    p1-gates-closed.ts       P1 with À propos and Éclairage public closed
    p1-recrutement.ts        + the F-113 careers mailbox live and openings published
    p1-hero-image.ts         P1 + one cleared hero photograph (#23, test-only)
    p1-portfolio.ts          P1 + three sample completed Réalisations published (prototype)
    p1-realisations-one.ts   P1 + one completed Réalisation (no tabs)
    p1-realisations-same-domaine.ts  P1 + two completed Réalisations in one Domaine
    p1-realisations-media.ts P1 + cleared and pending-right media states
    p1-chantiers-en-cours.ts P1 + one synthetic ongoing Chantier en cours only (#162)
    p1-chantiers-mixte.ts    P1 + completed Réalisations and three ongoing Chantiers en cours (#162)
```

**Case-study status in the seam (#156/#162, publication decision #168).** `CaseStudyDocument` carries `status?: "completed" | "ongoing"` mapped from the CMS `projectStatus` (`livre` default → `completed`, `en-cours` → `ongoing`); absent means `completed`, so every pre-#162 record and fixture stays valid. `readRealisationSnapshots()` returns the raw candidate snapshots (completed and ongoing); `getPublishedCaseStudies()` is the public set the one Publication decision returns for them (`lib/site/projects.ts`), from the record's Published revision, its required page document and the first-published-Réalisation family fact. `lib/site/projects.ts` owns the selection: `getFeaturedCaseStudies()` / `getCompletedCaseStudies()` return completed Réalisations only (featured-first seam order, then newest); `getOngoingCaseStudies(limit?)` returns ongoing Chantiers en cours newest first (`publishedAt` descending, slug tie-break) and the homepage caps it at two. `selectRelatedCaseStudies()` (`lib/site/domaines.ts`) excludes ongoing records; filter tabs and `?domaine=` key on completed records only; the sitemap keeps every published fiche, ongoing included. The deterministic ongoing ordering and the completed/ongoing filters are asserted at the pure seam in `tests/projects-selection.test.ts` and over HTTP in `tests/http/homepage.test.ts` and `tests/http/realisations.test.ts`.

**Card-ready case studies (#215/#216/#217).** `lib/site/project-cards.ts` sits above `lib/site/projects.ts` and `lib/site/domaines.ts` as the single module that turns published case studies into serializable `CaseStudyCard` records (eyebrow facts, title, approved scope, deduplicated rights-cleared cover photo or Domaine illustration fallback, and paired actions). It exposes `createCaseStudyCardReader()` plus the five surface queries (`getFeaturedCaseStudyCards`, `getOngoingCaseStudyCards`, `getRealisationsIndexCards`, `getRelatedCaseStudyCardsForDomain`, `getRelatedCaseStudyCardsForProject`) with no local `React.cache` and no UI imports. Public card surfaces read through `lib/site/project-cards.ts`, while `getFeaturedCaseStudies`, `getCompletedCaseStudies`, `getOngoingCaseStudies`, and `getRelatedCaseStudies` remain available for direct and compatibility callers (`#206`). `ProjectCardCarousel` renders `CaseStudyCard` records directly; `resolveCaseStudyCovers()` is retired from `lib/site/projects.ts`, while `resolveCaseStudyMedia()` remains for the fiche cover and gallery. Contract tests live in `tests/project-cards.test.ts` and structural guards in `tests/architecture.test.ts`.

The corpus modules are TypeScript data whose default exports are checked with
`satisfies FixtureCorpus` / `satisfies FixtureScenario` from
`lib/content/model.ts`.

A scenario is a **publication-state input** — data, not behaviour:

```ts
import type { FixtureScenario } from "@/lib/content/model"

export default {
  tier: "P1",
  rubriques: {
    accueil: { published: true },
    "a-propos": { published: false, reason: "…" },
  },
  domains: { "eclairage-public": { published: true } },
} satisfies FixtureScenario
```

The fixture adapter is the only caller allowed to pass a scenario policy; the
production policy is the fixed default (ADR-0008).

For Réalisations the scenario's `projects` gate map feeds the test-only
Réalisation policy in `getFixturePublicationPolicySet()`: a scenario-published
member opens the detail family and a gated or absent slug is closed from
rules; an empty gate map closes every fiche, so the database-free proxy still
serves the branded 404. The fixture corpus supplies the raw snapshot facts
(`readRealisationSnapshots`: candidate Published-revision flags, documents and
`hasPublishedCaseStudy`): the corpus is the Published revision and there is no
draft revision history. The production policy evaluates the same facts for the
CMS provider, whose project read is still a documented stub (#168).

`CONTENT_SCENARIO` selects the module; `scripts/test-http.mjs` builds and starts
the production app once per scenario. Unknown scenario names throw at startup —
a gate test must never pass against the wrong corpus.

Scenarios are simulations: `p2`/`p3` open the P2/P3 rubrique tier gates, but a
rubrique is public only when the Publication decision says so — its required
page document must exist. Moyens, Références and Actualités have no page
document in the fixture corpus, so they stay out of navigation, footer and
sitemap and their routes answer 404 until their page document ships; the
simulation cannot emit a 404 URL.

### Add a page document (page tickets)

1. Add the route file `app/(frontend)/<route>/page.tsx`. A P1 rubrique page
   obtains its page through `getPublishedRubriquePage(key)`
   (`lib/site/rubrique-page.ts`): the gate, the document, the copy guarantee and
   the resolved metadata come back from one call, so the route file only renders
   the trame. Page families outside that module (the legal pages and the gated
   `[slug]` routes) still open with their own `requirePublished*()` guard (§5).
2. Add `"<rubriqueKey>": { "title": … , "description": …, "blocks": [ … ] }` to
   `content/fixtures/site.ts` with **decided copy only**. The module fails the
   build when the document has no usable title and no description is available
   from the document, the caller or the route's approved default.
3. The URL joins the sitemap automatically (published + document present).
4. Add your HTTP tests under `tests/http/` and extend
   `tests/http/scenarios.ts` if the scenario's public shape changes.

### Add a domain

Domains are content documents, never navigation entries: add the object to
`site.ts` (and the code-owned slug registry) and its gate to each scenario.
`getPublishedDomains()` filters the candidate documents through the one
Publication decision — the code-owned Domaine gate, the stored **Published
revision** and the required page document — and the index, homepage, related
band and sitemap derive from that list; the `[slug]` route already exists. A
scenario's Domaine gate map is test-only policy input; production never reads
it.

A domain document carries `title` (h1/metadata), `summary` (one-line row on the
domain index) and `description` (120–160 character metadata). Its `blocks` are
the CDC trame in render order (#22):

1. `presentation` — `title` + `paragraphs`: presentation and needs;
2. `prestations` — titled named items: the confirmed prestations. CFO/CFA and
   postes de transformation are **prestations inside their domain**, never
   domains;
3. `methods` — titled items: methods, means and competences;
4. `contact-cta` — title, body and the link to the cleared contact route.

The CDC trame's optional photo block is **not modelled** by the content model:
it is not a block kind, there is no data for it, and the renderer has nothing
to omit. The associated-réalisations band is **not a content block either**:
since #156/#159 the domain route computes it from the published case studies'
`domains` relation (`selectRelatedCaseStudies`, at most three published
completed Réalisations) and omits the band when the selection is empty.
Re-adding the photo in Phase 2 is a deliberate model change — a new union
member plus its inventory entry — not a fixture-only edit; the renderer still
never fills a placeholder (DEV-006).

Approved conditioned wording (for example the ONEE agréments) is **code-owned**
in `lib/content/conditioned.ts`, not content (ADR-0005). Each entry declares the
approved wording, a code-owned title, the pages it may appear on, its
requirements — each tied to the **Registre des faits** — and the recorded
**Preuves**. There is no `live` flag: an element is eligible only when every
requirement has a non-blank, unexpired Preuve at the evaluated date. Pages call
the one selector for their page reference (`{ kind: "rubrique", key }` or
`{ kind: "domaine", slug }`) and pass the eligible values to the renderer, which
never selects and has no access to the registry. A page the declaration does not
name gets nothing — there is no "all pages" default. The domain claims section
and the Réalisations qualifications section are structural: they render after
the content blocks at their fixed **Trame** position, so no content edit can hide
them. The module decides element eligibility, never route reachability.

### Add a scenario

1. `content/fixtures/scenarios/<name>.ts` (copy `p1.ts`, change gates; the
   module's default export `satisfies FixtureScenario`).
2. Register the name in `lib/content/providers/fixture.ts` (`SCENARIOS` map) and
   add its expectation block in `tests/http/scenarios.ts`.
3. Add the name to `SCENARIOS` in `scripts/test-http.mjs`.

### Change a gate

Edit the scenario module. Nothing else: nav, drawer, footer, internal links,
sitemap and the gated route all follow. For a single scenario, re-run
`TEST_HTTP_SCENARIO=<name> SKIP_BUILD=1 npm test` against the existing build —
the scenario is a runtime variable, so no rebuild is needed (the gate command
builds once and serves every scenario itself).

---

## 4. The rubrique registry

The registry is split in two, on purpose:

- `lib/site/rubrique-registry.ts` — **pure data** (no Next, no Payload, no
  content-seam import): `RUBRIQUE_REGISTRY` holds the code-owned keys, CDC
  titles, nav labels, admin labels, routes and tiers for the 8 CDC rubriques in
  CDC order + 3 utilities. `lib/payload/content-map.ts` derives the admin labels
  and tiers from it, so the CMS side never mirrors a literal copy.
- `lib/site/rubriques.ts` — the **seam half**: `RUBRIQUES` (the same registry),
  `getRubrique(key)`, `rubriquePublicationSubject(key)`,
  `getRubriquePublicationView(key)`, `getRubriqueDecision(key)`,
  `getPublishedRubriques()`, `getPublishedNavigation()`,
  `getPublishedUtilities()`.

  `getRubriquePublicationView`, `getRubriqueDecision` and
  `getPublishedRubriques` delegate to the Publication reader seam (§1). The
  view's `page` is `null` whenever the decision is not public, and the public
  set is the reader's `list("rubrique")` mapped back to registry entries in
  registry order.

Rows are derived, never hardcoded: the P1 row is five items. The `p2`/`p3`
scenario policies open the `Moyens`, `Références` and `Actualités` tier gates,
but those rubriques have no page document in the fixture corpus, so the
Publication decision keeps them non-public (their routes answer 404) and the
navigation row stays at five until their page documents ship. A non-public
entry disappears from every surface at once because every surface asks the
Publication decision.

**Policy vs state (ADR-0008).** The registry keeps identity and structure only —
key, title, label, route, tier. The **Publication decision** and its per-family
policy declaration own the publication rules: code-owned conditions, state
conditions, record conditions, stable blocker codes and admin-facing messages.
The state input comes from the content source: fixture scenario facts or the
CMS **Published revision**. The module evaluates both; the registry, provider,
proxy and admin do not carry a second verdict. The tier remains in the registry
as structure; its enforcement is one code-owned condition in the policy, so a
CMS record can close a published page but can never open a code-gated one.

---

### Career openings and the F-113 channel (#27)

`/carrieres` is a footer-only utility page. Two extra pieces of state come
through the seam, never from a page branch:

- **Job openings** are content documents (`site.ts` → `jobs`, the CMS `jobs`
  collection from #30). An opening is public only when the **Publication
  decision** says so: a **Published revision** exists and the record-specific
  conditions hold — `openingStatus` open and `closingAt` absent or in the
  future. The decision module owns those conditions and messages; the content
  source supplies candidate records, their state facts and the order
  (`featured` first, then `postedAt` descending) and never pre-filters or
  duplicates the policy. `getOpenJobs(asOf?)` applies the decision: production
  passes the current date at call time, tests pass an explicit `asOf`; the
  module itself reads no clock. A closing day (`YYYY-MM-DD`) is valid through
  23:59:59Z of that day. The page renders the public openings inline.
  There is **no** detail route and no `JobPosting` data at launch (forms doc
  §4.8).
- **The careers application channel** is the F-113 gate (forms doc §4.4):
  `contact@hay2010.ma` for questions until the CNDP authorization covers
  `recrutement@hay2010.ma`. `getCareersChannel()` exposes
  `{ recruitmentMailboxLive, authorization? }` as data; the
  `careersChannelEligibility` adapter in `lib/content/conditioned.ts` is the one
  decision, returning the shared `Eligibility` — eligible only when the mailbox
  is live **and** the authorization carries a non-blank number and date. This is
  Élément conditionné eligibility, not the Publication decision (ADR-0008
  excludes it).
  `lib/site/careers.ts` keeps the approved copy, the metadata selection, the
  notice and the `mailto:` builders, and derives `CareersApplicationState` from
  that adapter: the questions-only state unless eligible, and then the approved
  notice with the real reference, never a blank `n°` (§4.9). "Closed" is written
  once, as `CAREERS_CHANNEL_CLOSED` in the module, imported by the CMS provider
  and the fixture fallback. The switch stays data — a fixture scenario field
  (`"careers": { recruitmentMailboxLive, authorization }`) today, code-owned
  deployment configuration in the CMS provider (#29/#30) — and the admin can
  never open it (content model §3/§5.1). `collections/Jobs.ts` derives the stored
  `applicationEmail` on every write from the same adapter, so a job record cannot
  keep a mailbox the gate has closed. The `p1-recrutement` scenario simulates the
  open state with a deliberately fictitious reference.

## 5. Publication decision and its gate layers

**The contract —
[ADR-0008](../adr/0008-one-publication-decision-owns-public-presence.md),
#164.** One **pure publication-decision module** owns public presence for
Rubriques (including Pages utilitaires), Domaines d'activité, Réalisations,
Actualités and offres d'emploi. It owns the per-family policy declarations and
the verdict; it does not import Next.js, Payload, React, the content seam or a
content adapter, and it performs no I/O. A caller passes:

- a **semantic subject** — a rubrique key (Page utilitaire included), a Domaine
  d'activité slug, a Réalisation slug, an Actualité slug or an offre d'emploi
  identifier. It is never a URL, hostname or query string; the route layer alone
  maps a pathname to a subject and never enters the decision;
- the **policy** for the content family — its code-owned conditions, state
  conditions, record conditions, stable blocker codes and admin-facing messages.
  The production policy is the fixed default; only the fixture adapter may pass
  a scenario policy, so a test can simulate a later phase without weakening a
  production gate;
- an optional **publication state snapshot** from the content adapter — whether
  a **Published revision** exists, whether the required page document exists,
  record conditions (for example an offre d'emploi is open and its closing
  date), and whether a published family member exists for the first-Réalisation
  rule. The module evaluates those facts; it does not fetch them; and
- an optional **explicit date** for time-based rules. Production defaults to the
  current time; tests always pass a date.

A full evaluation returns **public** when no blocker remains, otherwise **not
public** with every unmet condition it can name. Each blocker has a stable code
and an admin-facing message, and the order is deterministic: code-owned gate,
Published revision, required page document, then record-specific conditions.
Only blockers the supplied inputs prove are returned. A rules-only evaluation
receives no state: when the policy already closes the subject it returns not
public with those blockers; when no code rule closes it but publication state is
still needed it returns **state required**. It never returns public or not
public from missing state. A supplied but partial snapshot follows the same
rule: when an applicable state condition needs a fact the snapshot omits, the
decision is state required unless another supplied input proves a blocker, and
the absent field never fabricates a blocker (`closingAt` absent means there is
no closing date, so that condition is met). A caller treats state required as
"continue to the state-aware guard", never as a 200. Unknown, invalid and
not-public subjects all produce the same 404 at the public boundary; blockers
never appear in a public response or header and reach only staff.

**Gated means**: absent from desktop nav, drawer, footer, sitemap and every
derived internal link, and its route returns **404** — not a redirect, not a 200
shell, not a placeholder. Public presence is resolved by this decision, never by
the file tree. Every surface — proxy, render guards, listings, navigation,
sitemap and admin panels — asks the same module and does not re-apply gates.

**The admin panel is a consumer, not a copy.** The dashboard's static staff view
calls `publicationStaffRules()` in the pure module. It evaluates the fixed
production policies through the same `evaluatePublication` and `messageOf` the
public decision uses and returns, for every family (Rubriques and Pages
utilitaires — code-owned legal utilities included — Domaines d'activité,
Réalisations, offres d'emploi and Actualités), each stable blocker code,
`BlockerSource` and the policy's own admin-facing message. Two labelled bands
separate code-owned requirements a developer must open from publication-state
conditions the Administrateur's publish action affects; the Réalisation family
rule is the policy's first-published-Réalisation message. The component is
dependency-free and static: the publication-rules rows read no database, no
provider, no content seam and no runtime state, and the component writes no
gate wording. There is no
retired gate map, gate-note table or other compatibility view left, and no
provider, proxy or route gate branch left from the migration.

**Ownership is unchanged.** Code-owned tier, Domaine and family limits stay
policy in code; the Administrateur's CMS publication remains the content
decision. This work changes how public presence is decided and read, not which
gates exist, who owns them, or the current Phase 1 gate set. ADR-0002's eventual
Administrateur-owned gates are not settled by it. Élément conditionné
eligibility (ADR-0005, `lib/content/conditioned.ts`), **Droits sur l'image**
(`lib/content/media-rights.ts`), the CNDP channel gates, draft preview, the
page-shaped content read, route-registry cleanup and the literal route mirror,
write-invalidation cleanup, and upload admission, validation and media storage
are outside the module and unchanged.

### Layer 1 — `proxy.ts` (the observable 404)

`proxy.ts` (Next 16's renamed middleware) maps a pathname to the decision's
semantic subject (`resolveRouteGate(pathname)` in `lib/site/route-gate.ts`)
and asks the synchronous rules seam — `getPublicationRules().checkRules(...)`
— with the policy only: no state, no database, no `ContentSource`. It never
reads CMS publication state. The active policy is the fixed production
declaration, or — from the fixture adapter only — the test-only scenario policy
whose gate map closes a scenario's rubriques (a later-phase or gate-regression
simulation); neither is publication state. A `RuntimeConfigError` from policy
resolution propagates to the proxy's explicit fail-closed `try/catch`.

- exact rubrique route → its subject; a code-owned condition that closes it
  returns not public;
- `/domaines-activite/{slug}` → Domaine slug subject → the rules-only
  evaluation; the two code-gated slugs close from their code-owned condition.
  An unknown slug is not a semantic subject: the route layer closes it to the
  same branded 404 without asking the decision;
- `/realisations/{slug}` → Réalisation subject; the first-published-Réalisation
  rule, the Published revision and the required page document are state
  conditions, so in production the rules-only result is state required and the
  state-aware guard answers 404 while no family member is published. The
  fixture adapter's test-only scenario policy closes a scenario-gated slug (or
  the whole family when the scenario publishes no member) from rules, so the
  proxy still serves the branded 404 for the fixture scenarios;
- anything else → `unknown` (router 404 / state-aware guard handles it).

A **not public** rules-only result is **rewritten to `/_not-found`**, which
serves `app/global-not-found.tsx` with a real **404 status** and the real page.
**State required** is not a not-public decision: the proxy lets it through to
the state-aware render guard, which asks the same module with the state
snapshot. It is never a 200.

Why a proxy instead of only `notFound()`: in Next 16.4.x, a page-level
`notFound()` call responds `404` but its HTML body is an RSC bootstrap shell
(`<html id="__next_error__">`) — the not-found UI is only rendered client-side.
That is not acceptable for a "real branded 404, no hollow shell": crawlers and
the HTTP seam see an empty document, and a JavaScript-less visitor sees nothing.
The proxy rewrite gives the fully server-rendered document. Verified by the gate
suite: remove `proxy.ts` and three gate tests fail.

### Layer 2 — the state-aware render guard

The guards today are named `requirePublishedRubrique()` /
`requirePublishedDomain()` (`lib/site/gates.ts`). They are consumers of the one
Publication decision, not a second definition of it: they delegate to the
state-aware Publication reader seam (`getPublicationReader().read(...)` /
`list(...)`), which assembles the state snapshot from the content source and
asks the pure module for a full evaluation at an explicit date (the current
time in production). A
**public** result returns the document; **not public** interrupts with
`notFound()`. A failed state read is an error: adapters propagate it, the render
answers 5xx and the safe error log writes one line with route, status and error
class only — never a message, stack, credential or personal data. A read error
is never a not-public decision. The sitemap may deliberately catch a read error
and omit unavailable entries; that is the sitemap's choice, not the adapter's.

A **rubrique page does not call the guard itself**: it obtains its page through
`getPublishedRubriquePage(key)` from `lib/site/rubrique-page.ts`. That call asks
the Publication decision with the state snapshot first — the required page
document is one of its conditions — then, on public, reads the **Published
revision**, guarantees a non-empty title and a description, resolves SEO and
returns `{ page, seo }`. A not-public result, including a missing required page
document, answers `notFound()`. The module is the only way a rubrique page is
obtained, so adding a route cannot forget the gate or the metadata:

```tsx
export default async function Page() {
  const { page, seo } = await getPublishedRubriquePage("accueil")
  return (
    <>
      <PageJsonLd seo={seo} />
      <HomePage page={page} /* remaining trame props */ />
    </>
  )
}
```

Page families outside the module keep calling their state-aware guard as the
first line of the page file — the two legal pages (`requirePublishedRubrique`),
the domain
`[slug]` route (`requirePublishedDomain`) and the gated case-study family
(`requirePublishedCaseStudy`):

```tsx
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const domain = await requirePublishedDomain(slug)
  return <DomainPage domain={domain} />
}
```

The guard interrupts with `notFound()` when the decision is not public. It is
the state-aware half of the contract: with request-time rendering (#80) it
makes a closed route a 404 on every request, and it protects any transport that
bypasses the proxy. A proxy rules-only result of state required always
continues to this guard; only a full evaluation may return public. It never
renders hollow content.

### Adding a gated dynamic route family

When a ticket adds a gated dynamic route, declare the family's semantic
subject and policy, extend the route layer's URL→subject mapping so the proxy's
rules-only evaluation can return the server-rendered 404 for a code-closed
family, add the route's state-aware guard as its first statement, and add its
closed paths to the matching scenario expectation in `tests/http/scenarios.ts`.

Worked example — `/realisations/{slug}` (#24): the detail family opens at the
first published Réalisation, never at a three-project threshold (ADR-0007). The
family rule, the Published revision and the required page document are state
conditions of the **Publication decision**. The proxy's rules-only evaluation
of a one-level child of `/realisations` therefore returns state required in
production and the state-aware guard answers 404 while no Réalisation is
published; the fixture adapter's scenario policy may close the slug (or the
whole family from an empty gate map) from rules, so the fixture scenarios keep
the branded proxy 404. The route file calls `requirePublishedCaseStudy()` first
as that state-aware consumer. The state snapshot's three facts are
`hasPublishedRevision`, `hasRequiredPageDocument` and `hasPublishedFamilyMember`;
the family condition sorts last, after the revision and the page document, and
one published member — completed or ongoing — opens the family.
`GATED_CASE_STUDY_ROUTES` in `tests/http/scenarios.ts` asserts the family is
404 and absent from nav, footer, sitemap and internal links in every closure
scenario. The seam types carry the record model (`CaseStudyDocument`) so #30 can
add the collection without reopening the route contract.

**Verification seam.** The pure decision interface is the primary seam: its
matrix covers every content family, every code-owned gate, missing and
published revisions (including a published revision with a newer draft), the
required page document, the first-Réalisation rule, time-based record
conditions, all blockers and their stable order, rules-only state required and
the fixture policy, with explicit dates and no database. HTTP acceptance
remains the outer contract; the CMS suite adds the draft-over-published
regression. Source-text guards are retired only when an interface test covers
the same guarantee.

---

## 6. Layout and the 404 document

The app deliberately has **no `app/layout.tsx`**:

```
app/
  (frontend)/
    layout.tsx          ← site root layout: <html lang="fr">, fonts, chrome
    page.tsx            ← /
    a-propos/…  domaines-activite/…  realisations/…  contact/…
    sitemap.ts
  (payload)/            ← #29: Payload admin root layout
  global-not-found.tsx  ← full 404 document
  favicon.ico
proxy.ts
```

Each root route group owns its `<html>`/`<body>`. #29 adds
`app/(payload)/layout.tsx` next to `(frontend)`; nothing in `(frontend)`
changes. **Do not add `app/layout.tsx`** — it would break the Payload admin's
root layout.

Because there is no root layout, Next cannot compose a global 404 from one
layout. `next.config.ts` enables `experimental.globalNotFound` and
`app/global-not-found.tsx` renders the complete document (own
`<html lang="fr">`, `globals.css`, Inter (ADR-0009), header, footer): it reuses the same
shell components, so the 404 is a branded page rather than a hollow shell. Its
links back come from `getPublishedNavigation()` — a gated rubrique never
appears there.

---

## 7. Navigation surfaces

- `components/site/site-header.tsx` (server) reads the public set from the
  Publication decision and passes it to `site-navigation.tsx` (client).
- `site-navigation.tsx` is the one navigation component, and it renders the
  same navbar on every route: badge, flat nav row at ≥64 rem of header width (ADR-0009: no permanent CTA)
  (1024 px at the default type size), `Nous contacter` CTA, burger below. The
  bar is solid, sticky and edge to edge on `--color-surface` on every route,
  the Accueil hero included, with a 1 px `--color-line` hairline only after
  scroll (ADR-0007, trame §2) — no route gets a second, different header. It
  also owns the native modal `<dialog>` drawer. Accessibility contract:
  `aria-current="page"` on the current section (domain children mark their
  parent), `aria-expanded`/`aria-controls` on the trigger, native `showModal()`
  focus trap, Escape, body scroll lock, focus returned to the trigger, closed
  drawer display:none (inert), `<noscript>` fallback for the mobile drawer.
  Drawer and hover motion is opt-in (`prefers-reduced-motion: no-preference`);
  colour and press states stay outside that query.
- `components/site/site-footer.tsx` (server): four columns — identity,
  publication-decision public rubriques and utilities (column omitted while
  empty), siège - contact. Same decision, so gates cannot diverge.
- `app/(frontend)/sitemap.ts`: rubriques and domains the **Publication
  decision** returns public **with their required page document**, absolute
  `https://hay2010.ma` URLs, no trailing slash. The sitemap may catch a state
  read error and omit unavailable entries; that choice belongs to the sitemap,
  not the adapter. #32 took over the origin and crawler policy in `lib/seo`
  (see [`crawler-surface.md`](./crawler-surface.md)). The injectable
  `buildSiteSitemap(reader)` in `lib/site/sitemap.ts` owns the per-family
  graceful degradation and lists each family with
  `{ filterHiddenLinks: false }` (a URL-only projection with no Rubrique
  snapshot dependency); the route passes `getPublicationReader()`.
- 404 links: see §6.

Interactive drawer behaviour (focus trap, Escape, scroll lock) is implemented in
the client component but not executable in the browser-free HTTP suite; #33's
keyboard pass validates it in a real browser. The suite asserts every
structural affordance (element types, ARIA wiring, closed state, mirrored
links).

---

## 8. `/en` reserved

French is prefix-free at the root; there is no `[lang]` segment, no i18n
library and no hreflang. `/en` currently returns the 404 document with a 404
status and never redirects. P2 adds English without moving French URLs:

1. `app/en/layout.tsx` + `app/en/page.tsx` (a **sibling root layout group path**
   under `app/en`, English `<html lang="en">`), sharing the seam;
2. localisable content fields (the CMS model already reserves them);
3. flip the `/en` expectation in `tests/http/en-reserved.test.ts` from 404 to
   200, add hreflang + alternates in #32's metadata layer.

---

## 9. How #29 plugs the CMS provider in

1. Implement `lib/content/providers/cms.ts`: `getCmsContentSource()` returns a
   `ContentSource` bound to Payload's local API. Import Payload only there
   (`payload.config`, `getPayload`) — dynamically, as the provider is already
   dynamically imported by `lib/content/index.ts`.
2. Translate Payload documents into the block union of `types.ts`. The provider
   supplies documents and the raw snapshot state (a **Published revision** exists,
   the required page document exists, record conditions, a published family
   member for the first-Réalisation rule); it does not build the verdict. The
   one pure Publication decision owns public presence (ADR-0008) and listings
   filter through it. Media only when rights are cleared — **Droits sur
   l'image** stays its own module.
3. Wire the state input to the CMS **Published revision** — the stored published
   revision, never the newest draft — and let the Publication decision combine
   it with the policy. Code-owned tier, Domaine and family gates stay policy in
   code; the admin cannot open a P2/P3 tier gate (#30). **Transitional boundary
   ([ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md),
   ADR-0008):** the eventual Administrateur-owned gate model is not settled by
   this change. Under the new baseline the **Administrateur** owns publication
   through guided, schema-enforced back-office workflows, without a code deploy;
   a follow-up implementation spec will translate this seam to that model. No
   runtime seam changed in #46.
4. Build once, hermetically, with no database: every public route is
   `force-dynamic`, so pages render live from the runtime content source (#80).
   The deployment pipeline runs `payload migrate` as an explicit step and then
   `next build`; the build never sees `DATABASE_URL`. Call `revalidatePath` /
   `revalidateTag` from publish hooks so any cached data is invalidated too
   (#30).
5. Keep `CONTENT_SOURCE=fixture` the default everywhere else: `npm test` and
   the build gate must never need Postgres.
6. `proxy.ts` never reads CMS publication state. It maps the pathname to a
   semantic subject and runs the Publication decision rules-only: a code-closed
   route becomes 404, and **state required** is passed to the state-aware render
   guard. There is no per-request CMS gate lookup to optimise (ADR-0008); the
   split and its remaining render-boundary trade-off are in `docs/build/cms.md`
   §11.
7. Code-owned constants (`lib/site/`) never come from the CMS; the CMS stores
   prose and images only.

### 9.1 Implemented by #29 — operator contract

The foundation is live: `lib/content/providers/cms.ts`, `payload.config.ts`,
`app/(payload)/**`, the migrations and the verification suite. Read
[`docs/build/cms.md`](cms.md) for the package versions, environment table, the
clean-database command (`npm run migrate`), the migration workflow, the roles
and media-rights rules, and the #30/#31 extension points. Two decisions taken
there that later tickets must keep:

- **The database-free proxy (ADR-0008):** in both providers the proxy maps the
  URL to a semantic subject and asks the Publication decision rules-only. A
  code-closed route becomes 404; **state required** is passed to the
  state-aware render guard. The proxy never reads CMS publication state.
  Code-owned gates and blocker text come from the one policy declaration, not
  from duplicated literals. Publishing freshness still depends on #30's
  revalidation; write-invalidation cleanup is outside this change. See
  `docs/build/cms.md` §11 for the split and the remaining state-required
  trade-off (a route whose only blocker is publication state answers 404 at the
  render boundary).
- **Migrations are an explicit deploy job, never `prodMigrations`:** the
  standalone image does not contain `payload.config.ts` or the Payload CLI, so
  `payload migrate` runs from the full source checkout with database access
  before the image is promoted (#31 wires it).

**#29 foundation scope:** the `pages` collection (keyed by rubrique, drafts,
owner publish/unpublish, developer-only delete, editor publish lock, media
rights gate on `cover`), `users` + roles and `media` + rights. #30 replaces the
transient `pages.blocks` JSON with the structured content model and fills the
seam snapshot reads that still return empty (domains, actualités).

## 10. Implemented by #30 — content types, seed and parity

- **Content model:** seven page/listing globals (`homepage`, `entreprise`,
  `metiers`, `realisations`, `contact`, `carrieres`, `actualites`) and four
  collections (`domaines`, `projects`, `jobs`, `communiques`); the #29 `pages`
  collection is gone. Field names follow `docs/content/content-model.md` §5
  where the delivered trame renders them; the mapping and the trame-specific
  fields are documented in `docs/build/cms.md` §4.
- **Seed:** `scripts/seed.ts` imports `content/fixtures/site.ts` and the
  launch gate state of `content/fixtures/scenarios/p1.ts`, idempotently and
  through the Local API (`overrideAccess: true`, hooks run).
- **Parity:** `scripts/parity.mjs` captures the P1 route matrix under both
  providers (statuses, metadata, normalised `<main>` structure/text, header and
  footer links, sitemap) and `scripts/test-cms.mjs` compares them on every CMS
  acceptance run. #33 reuses that comparison for the final audit. One
  state-required route is compared by its 404 status only (#168, ADR-0008):
  `/realisations/projet-non-publie` is answered by the CMS render boundary
  (Next's hydrated not-found shell) and by the fixture scenario policy's
  branded proxy 404.
- **Gate visibility (ADR-0008, #170):** the admin's static staff view calls
  `publicationStaffRules()` in the pure publication-decision module and renders
  its rows verbatim — every family's stable blocker code, `BlockerSource` and
  policy message — in two labelled bands: code-owned requirements a developer
  must open, and publication-state conditions the Administrateur's publish
  action affects. It writes no gate explanation; the Réalisation family rule
  is the policy's first-published-Réalisation message. The dashboard's
  read-only code-owned constants (identity, approved claims, nav labels, SEO
  defaults) stay. Blockers are staff-only.
- **Revalidation:** `lib/payload/revalidate.ts` is called from the publish hooks
  (`revalidatePath`, `revalidateTag(tag, "max")`); publish/unpublish, job
  closing and media revocation show up without a rebuild.
- **Media rights:** the publish gate now covers `homepage.hero.image`,
  `seo.ogImage` on every type, `projects.cover`/`gallery.*.image` and
  `communiques.cover`; a rights revocation invalidates the whole frontend layout
  so the image disappears from every published page.
- **Mapping rule:** a new CMS field is mapped onto the existing block union; a
  genuinely new block is added to `ContentBlock` **and** to the renderer in the
  same change. Publish/unpublish (never delete) selects the **Published
  revision**; a newer draft never replaces it. A not-public result keeps its
  document and carries every blocker (staff-visible), with text from the
  decision.
- The actualités routes stay code-gated at P1; their models and permission
  validations exist. The named-case-study family (`/realisations/{slug}`) opens
  with the first published Réalisation through the Publication decision
  (ADR-0007); its model exists.

---

## 11. Environment summary

| Variable                                   | Values                                        | Used by                                                       |
| ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------- |
| `CONTENT_SOURCE`                           | `fixture` (default), `cms`                    | `lib/runtime-config.ts` → `lib/content/index.ts`              |
| `CONTENT_SCENARIO`                         | any name in `scripts/test-http.mjs` `SCENARIOS` (`p1` default; includes the `p1-realisations-*` and `p1-chantiers-*` matrix) | `lib/runtime-config.ts` → fixture provider, `scripts/test-http.mjs` |
| `NEXT_PUBLIC_SERVER_URL`                   | apex fallback, or the deployment origin       | `lib/runtime-config.ts` → SEO getters, robots, sitemap, Payload `serverURL`; runtime only (#80) |
| `DATABASE_URL`, `PAYLOAD_SECRET`           | #29 only                                      | `lib/runtime-config.ts` → CMS provider, Payload config        |
| `BETTER_AUTH_SECRET`, provider client pairs | Better Auth staff sign-in                     | `lib/runtime-config.ts` → `lib/auth/config.ts` (sessions, OAuth providers) |
| `TEST_HTTP_PORT`                           | `31NN` per ticket                             | HTTP orchestrator                                             |
| `TEST_HTTP_SCENARIO`, `TEST_HTTP_BASE_URL` | set by the orchestrator                       | tests                                                         |

---

## 12. Verification

```bash
npm run typecheck && npm run lint && TEST_HTTP_PORT=3121 npm test
```

`npm test` builds the production app once (hermetically, with no database) and
runs the whole HTTP suite against that one build per fixture scenario, then once
per runtime origin: `tests/http/{shell,navigation,gates,
not-found,en-reserved,homepage,a-propos,domaines,contact,carrieres,legal,health}.test.ts`
plus `tests/architecture.test.ts`. See `docs/build/verification.md` for what
each group proves and the negative checks that keep the suite honest.

The ADR-0008 contract adds the pure publication-decision matrix as its primary
seam (every family, condition and outcome, explicit dates, no database) and a
CMS draft-over-published regression; the existing HTTP acceptance remains the
outer contract. Those tests land with the implementation tickets #166–#170.
