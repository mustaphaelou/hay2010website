# The content seam — contract for every content ticket

> **Read this first if** you are writing any page, navigation, sitemap or metadata code — §1, §4 and §5.
> **Sections:** 1 The content source · 2 Code-owned vs content-owned · 3 Fixture corpus and scenarios
> · 4 The rubrique registry · 5 Gate semantics — two layers · 6 Layout and the 404 document
> · 7 Navigation surfaces · 8 `/en` reserved · 9 How #29 plugs the CMS provider in
> · 10 Implemented by #30 · 11 Environment summary · 12 Verification

Status: established by ticket #21. Read this before writing any page, navigation,
sitemap or metadata code in the P1 build.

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

| Method | Returns | Gate semantics |
| --- | --- | --- |
| `getPublishState(key)` | `{ published, reason? }` | The rubrique gate. `reason` is internal (admin #30), never rendered. |
| `listPublishedRubriques()` | `RubriqueKey[]` | **Published only.** Order is the provider's; the registry imposes CDC order. |
| `getPage(key)` | `PageDocument \| null` | A document may exist **while its gate is closed** (content complete, page hidden). |
| `listPublishedDomains()` | `DomainDocument[]` | Published only, CDC order. |
| `getDomain(slug)` | `DomainDocument \| null` | `null` for a closed **or unknown** slug — the route cannot leak a gated page. |
| `getActualites()` | `ActualiteDocument[]` | Published only; empty at P1. |
| `getOpenJobs()` | `JobOpening[]` | Published **and** still open (`status=open`, closing date absent/future), ordered `featured` first then `postedAt` descending (forms doc §4.2). Powers the inline `/carrieres` cards; no detail route exists. |
| `getCareersChannel()` | `CareersChannel` | The F-113 channel state: `recruitmentMailboxLive` plus the CNDP reference. `lib/content/conditioned.ts` decides eligibility (`careersChannelEligibility`) and the site layer derives from it. Fails closed; never CMS-editable (#30). |
| `getMedia(id)` | `MediaRecord \| null` | Only rights-cleared records leave the seam. |
| `getClientLogos()` | `ClientLogo[]` | Active **Logos client** only, in display order (`_order` ascending, `createdAt` fallback). `[]` in fixture mode and on a fresh database, so the Accueil band is omitted. |

Domain types are trame-oriented. The block union (`ContentBlock`) covers the
fixed trames: `hero`, `intro`, `presentation`, `prestations`, `methods`,
`domaines`, `reperes`, `engagements`, `credentials`, `contact-cta`, `sections`,
`steps`. **A block is optional**: a renderer omits
an absent block, it never fills a placeholder (DEV-006). Page tickets may add
block kinds, but must keep the existing ones working. The total list lives in
`CONTENT_BLOCK_KINDS` (`lib/content/model.ts`), asserted both ways against the
union: adding a kind without inventorying it fails the build in one named
place. Jobs are content documents returned by `getOpenJobs()` and rendered
inline (below), never a page-document block: there is no `openings` kind.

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
| Rubrique keys, CDC titles, nav labels, routes, tiers: `rubriques.ts` | Publish state per scenario (then per document in the CMS) |
| Domain route prefix: `domaines.ts` | Domain documents and their titles |
| Gate plumbing: `gates.ts`, `route-gate.ts` | Utility page copy |
| Accueil trust-strip heading (`home-client-logos.tsx`) | **Logo client** records and their display order (`client-logos`) |
| Careers F-113 gate (the adapter and the one closed constant): `conditioned.ts`; approved careers copy, metadata and `mailto:` builders: `careers.ts` | Job opening records |
| Canonical origin (until #32): `site.ts` | Actualités documents |

Identity and navigation constants never become CMS-editable (content model §3).

**Contact channels (#26).** The primary mailbox (`contact@hay2010.ma`) and the
registered address are code-owned (`lib/site/company.ts`). The channels the
facts register has **not** cleared — phone, opening hours, map, social profiles
— are absent from the content model: no block kind carries them, and the #30
contact global declares only the content fields `intro`, `contactCta`,
`sections` and `steps`, plus the global's `title`/`seo` group — it has no
channel fields at all, so there was never a mapping to a channel block (an
earlier version of this paragraph claimed one). The contact page renders
nothing for them: no empty shell, no placeholder. Clearing a channel today is
a code-owned change; re-adding a content block for it would be a deliberate
model change — a new kind in `ContentBlock`, its `CONTENT_BLOCK_KINDS` entry
and a renderer — not a content-data edit.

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

**Case-study status in the seam (#156/#162).** `CaseStudyDocument` carries `status?: "completed" | "ongoing"` mapped from the CMS `projectStatus` (`livre` default → `completed`, `en-cours` → `ongoing`); absent means `completed`, so every pre-#162 record and fixture stays valid. `listPublishedCaseStudies()` returns the whole published set (completed and ongoing). `lib/site/projects.ts` owns the selection: `getFeaturedCaseStudies()` / `getCompletedCaseStudies()` return completed Réalisations only (featured-first seam order, then newest); `getOngoingCaseStudies(limit?)` returns ongoing Chantiers en cours newest first (`publishedAt` descending, slug tie-break) and the homepage caps it at two. `selectRelatedCaseStudies()` (`lib/site/domaines.ts`) excludes ongoing records; filter tabs and `?domaine=` key on completed records only; the sitemap keeps every published fiche, ongoing included. The deterministic ongoing ordering and the completed/ongoing filters are asserted at the pure seam in `tests/projects-selection.test.ts` and over HTTP in `tests/http/homepage.test.ts` and `tests/http/realisations.test.ts`.

The corpus modules are TypeScript data whose default exports are checked with
`satisfies FixtureCorpus` / `satisfies FixtureScenario` from
`lib/content/model.ts`.

A scenario is a **gate map** — data, not behaviour:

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

`CONTENT_SCENARIO` selects the module; `scripts/test-http.mjs` builds and starts
the production app once per scenario. Unknown scenario names throw at startup —
a gate test must never pass against the wrong corpus.

Scenarios are simulations: `p2`/`p3` open navigation entries before their page
routes ship. Pages are still expected to exist only when their ticket lands; the
sitemap excludes a published rubrique that has no page document, so the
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
`site.ts` and its publish state to each scenario. `listPublishedDomains()`
and the sitemap pick it up; the `[slug]` route already exists.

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
  and tier gates from it, so the CMS side never mirrors a literal copy.
- `lib/site/rubriques.ts` — the **seam half**: `RUBRIQUES` (the same registry),
  `getRubrique(key)`, `getPublishState(key)` (through the seam),
  `getPublishedRubriques()`, `getPublishedNavigation()`,
  `getPublishedUtilities()`.

Rows are derived, never hardcoded: the P1 row is five items, P2 adds `Moyens`
and `Références`, P3 adds `Actualités`. A gated entry disappears from every
surface at once because every surface calls one of these functions.

**Gate policy vs gate state.** The spec's "key, title, label, route, tier and
gate" is satisfied by the pair: the code-owned registry carries the gate
*policy* (the tier, plus the code-owned gate reasons the admin shows), while the
gate *state* comes from the content source — a fixture scenario or the CMS
publish state — combined with the code-owned tier gates (P2/P3 rubriques and the
gated domain slugs stay closed whatever the content says). It is
outcome-equivalent and intentionally split: the CMS can close a published page
but can never open a code-gated one.

---

### Career openings and the F-113 channel (#27)

`/carrieres` is a footer-only utility page. Two extra pieces of state come
through the seam, never from a page branch:

- **Job openings** are content documents (`site.ts` → `jobs`, the CMS `jobs`
  collection from #30). A record renders when its publish gate is open and it
  is still open (status open, closing date absent or in the future); the
  provider filters and orders them (`featured` first, then `postedAt`
  descending) and the page renders them inline. There is **no** detail route
  and no `JobPosting` data at launch (forms doc §4.8).
- **The careers application channel** is the F-113 gate (forms doc §4.4):
  `contact@hay2010.ma` for questions until the CNDP authorization covers
  `recrutement@hay2010.ma`. `getCareersChannel()` exposes
  `{ recruitmentMailboxLive, authorization? }` as data; the
  `careersChannelEligibility` adapter in `lib/content/conditioned.ts` is the one
  decision, returning the shared `Eligibility` — eligible only when the mailbox
  is live **and** the authorization carries a non-blank number and date.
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

## 5. Gate semantics — two layers

**Gated means**: absent from desktop nav, drawer, footer, sitemap and every
derived internal link, and its route returns **404** — not a redirect, not a
200 shell, not a placeholder. Gate state is resolved from content, never from
the file tree.

### Layer 1 — `proxy.ts` (the observable 404)

`proxy.ts` (Next 16's renamed middleware) calls
`resolveRouteGate(pathname)` (`lib/site/route-gate.ts`) before rendering:

- exact rubrique route → its publish state;
- `/domaines-activite/{slug}` → domain publish state (closed **and unknown**
  slugs behave identically);
- anything else → `unknown` (router 404 / page guard handles it).

A closed route is **rewritten to `/_not-found`**, which serves
`app/global-not-found.tsx` with a real **404 status** and the real page.

Why a proxy instead of only `notFound()`: in Next 16.4.x, a page-level
`notFound()` call responds `404` but its HTML body is an RSC bootstrap shell
(`<html id="__next_error__">`) — the not-found UI is only rendered client-side.
That is not acceptable for a "real branded 404, no hollow shell": crawlers and
the HTTP seam see an empty document, and a JavaScript-less visitor sees nothing.
The proxy rewrite gives the fully server-rendered document. Verified by the gate
suite: remove `proxy.ts` and three gate tests fail.

### Layer 2 — `requirePublishedRubrique()` / `requirePublishedDomain()`

`lib/site/gates.ts` holds the one definition of each render-side guard. A
**rubrique page does not call the guard itself**: it obtains its page through
`getPublishedRubriquePage(key)` from `lib/site/rubrique-page.ts`. That call runs
the gate first, then reads the document, guarantees a non-empty title and a
description, resolves SEO and returns `{ page, seo }`; a published rubrique with
no document answers `notFound()`. The module is the only way a rubrique page is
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

Page families outside the module keep calling their guard as the first line of
the page file — the two legal pages (`requirePublishedRubrique`), the domain
`[slug]` route (`requirePublishedDomain`) and the gated case-study family
(`requirePublishedCaseStudy`):

```tsx
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const domain = await requirePublishedDomain(slug)
  return <DomainPage domain={domain} />
}
```

The guard interrupts with `notFound()` when the gate is closed. It is the
render half of the contract: with request-time rendering (#80) it makes a closed
route a 404 on every request, and it protects any transport that bypasses the
proxy. It never renders hollow content.

### Adding a gated dynamic route family

When a ticket adds a gated dynamic route, extend `resolveRouteGate()` so the
family gets the server-rendered 404 too, add the route's render-side guard as
its first statement, and add its closed paths to the matching scenario
expectation in `tests/http/scenarios.ts`.

Worked example — `/realisations/{slug}` (#24): the family gate is code-owned,
not a fixture tier flag (`CASE_STUDIES_LIVE` in `lib/site/realisations.ts`,
false until three approved named case studies exist). While closed,
`resolveRouteGate()` returns `closed` for every one-level child of the
`/realisations` rubrique route, so `proxy.ts` serves the branded 404; the route
file still calls `requirePublishedCaseStudy()` first as the render half of the
contract; and `GATED_CASE_STUDY_ROUTES` in `tests/http/scenarios.ts` asserts the
family is 404 and absent from nav, footer, sitemap and internal links in every
scenario. The seam types carry the record model (`CaseStudyDocument`) so #30 can
add the collection without reopening the route contract.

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
`<html lang="fr">`, `globals.css`, Poppins, header, footer): it reuses the same
shell components, so the 404 is a branded page rather than a hollow shell. Its
links back come from `getPublishedNavigation()` — a gated rubrique never
appears there.

---

## 7. Navigation surfaces

- `components/site/site-header.tsx` (server) reads the published set and passes
  it to `site-navigation.tsx` (client).
- `site-navigation.tsx` is the one navigation component, and it renders the
  same navbar on every route: badge, pill row at ≥64 rem of header width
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
  published rubriques, published utilities (column omitted while empty), siège
  - contact. Same published set, so gates cannot diverge.
- `app/(frontend)/sitemap.ts`: published rubriques **with a page document**
  (i.e. built) + published domains, absolute `https://hay2010.ma` URLs, no
  trailing slash. #32 took over the origin and crawler policy in `lib/seo` (see
  [`crawler-surface.md`](./crawler-surface.md)).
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
2. Translate Payload documents into the block union of `types.ts`. Keep gate
   application in the provider: published listings only, `getDomain` returns
   `null` when closed, `getPage` still returns closed documents, media only when
   rights are cleared.
3. Wire `getPublishState` to the CMS publish state (published/draft + tier gate).
   **Current shipping seam — superseded by [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md).** Tier gates stay code-owned in today's build: the admin cannot open a P2/P3 tier gate (#30). Under the new baseline the **Administrateur** owns publication through guided, schema-enforced back-office workflows, without a code deploy; a follow-up implementation spec will translate this seam to that model. No runtime seam changed in #46.
4. Build once, hermetically, with no database: every public route is
   `force-dynamic`, so pages render live from the runtime content source (#80).
   The deployment pipeline runs `payload migrate` as an explicit step and then
   `next build`; the build never sees `DATABASE_URL`. Call `revalidatePath` /
   `revalidateTag` from publish hooks so any cached data is invalidated too
   (#30).
5. Keep `CONTENT_SOURCE=fixture` the default everywhere else: `npm test` and
   the build gate must never need Postgres.
6. `proxy.ts` gate lookups run per request. Keep the CMS gate lookup cheap
   (indexed field, single query) or, if that is not acceptable, return
   `unknown` for CMS-backed routes from `resolveRouteGate` and rely on layer 2
   (status 404, client-rendered not-found shell) — document the trade-off in
   #29's report. The fixture path is unaffected.
7. Code-owned constants (`lib/site/`) never come from the CMS; the CMS stores
   prose and images only.

### 9.1 Implemented by #29 — operator contract

The foundation is live: `lib/content/providers/cms.ts`, `payload.config.ts`,
`app/(payload)/**`, the migrations and the verification suite. Read
[`docs/build/cms.md`](cms.md) for the package versions, environment table, the
clean-database command (`npm run migrate`), the migration workflow, the roles
and media-rights rules, and the #30/#31 extension points. Two decisions taken
there that later tickets must keep:

- **CMS gate trade-off (§9.6, refined by #30):** in CMS mode the proxy stays
  database-free and resolves only the **code-owned** gates (P2/P3 rubriques,
  code-gated/unknown domains, the case-study family) from literals in
  `lib/payload/content-map.ts`; the P1 publish state is resolved by the
  render-side guards. Publishing freshness depends on #30's revalidation, not on
  the proxy. See `docs/build/cms.md` §11 for the exact split and the remaining
  trade-off (owner-unpublished P1 routes answer 404 through the render
  boundary).
- **Migrations are an explicit deploy job, never `prodMigrations`:** the
  standalone image does not contain `payload.config.ts` or the Payload CLI, so
  `payload migrate` runs from the full source checkout with database access
  before the image is promoted (#31 wires it).

**#29 foundation scope:** the `pages` collection (keyed by rubrique, drafts,
owner publish/unpublish, developer-only delete, editor publish lock, media
rights gate on `cover`), `users` + roles and `media` + rights. #30 replaces the
transient `pages.blocks` JSON with the structured content model and fills the
seam methods that still return empty (domains, actualités).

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
  acceptance run. #33 reuses that comparison for the final audit.
- **Gate visibility:** the admin dashboard renders read-only panels listing the
  code-owned gate for every closed page/domain/family with its reason, plus the
  code-owned constants (identity, approved claims, nav labels, SEO defaults).
- **Revalidation:** `lib/payload/revalidate.ts` is called from the publish hooks
  (`revalidatePath`, `revalidateTag(tag, "max")`); publish/unpublish, job
  closing and media revocation show up without a rebuild.
- **Media rights:** the publish gate now covers `homepage.hero.image`,
  `seo.ogImage` on every type, `projects.cover`/`gallery.*.image` and
  `communiques.cover`; a rights revocation invalidates the whole frontend layout
  so the image disappears from every published page.
- **Mapping rule:** a new CMS field is mapped onto the existing block union; a
  genuinely new block is added to `ContentBlock` **and** to the renderer in the
  same change. Publish/unpublish (never delete) feeds `getPublishState`; a closed
  page keeps its document and its gate reason (admin-visible).
- The named-case-study family (`/realisations/{slug}`) and the actualités routes
  stay code-gated at P1; their models and permission validations exist.

---

## 11. Environment summary

| Variable                                   | Values                                        | Used by                                                       |
| ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------- |
| `CONTENT_SOURCE`                           | `fixture` (default), `cms`                    | `lib/runtime-config.ts` → `lib/content/index.ts`              |
| `CONTENT_SCENARIO`                         | any name in `scripts/test-http.mjs` `SCENARIOS` (`p1` default; includes the `p1-realisations-*` and `p1-chantiers-*` matrix) | `lib/runtime-config.ts` → fixture provider, `scripts/test-http.mjs` |
| `NEXT_PUBLIC_SERVER_URL`                   | apex fallback, or the deployment origin       | `lib/runtime-config.ts` → SEO getters, robots, sitemap, Payload `serverURL`; runtime only (#80) |
| `DATABASE_URL`, `PAYLOAD_SECRET`           | #29 only                                      | `lib/runtime-config.ts` → CMS provider, Payload config        |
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
