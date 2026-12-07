# HAY2010 frontend — analysis

**Date:** 2026-12-05
**Live host analysed:** `https://hay2010.eguidar.com`
**Code analysed:** `db8f216` (a fresh local production build produced the same chunk hashes as the live assets)
**Method:** live HTTP probes, a real-browser walk-through, the repository's own audit harness re-run on the current tree, a production build, and code review. Lighthouse figures quoted in §6 are the committed baseline from [`docs/build/p1-audit.md`](../build/p1-audit.md) (2026-11-27), not a new run.

**Verdict.** The frontend implementation is unusually well engineered and it passes its own demanding browser audit 24/24 (axe WCAG A/AA clean, CLS 0, keyboard, reduced motion, contrast, no overflow, no third-party requests). The **deployment** is not a usable public website: every content page returns 404 because no CMS rubrique is published, that 404 is rendered client-side rather than server-side, and on `/` its header is the hero-overlay variant (white logo/text on paper). Those are content-state and 404-rendering defects, not weaknesses of the design system.

---

## 1. Live state (2026-12-05)

| Route | Status | What is actually served |
| --- | --- | --- |
| `/` | 404 | Empty server HTML; branded 404 appears only after hydration |
| `/a-propos` | 404 | Same |
| `/domaines-activite` | 404 | Same |
| `/domaines-activite/eclairage-public` | 404 | Same |
| `/realisations` | 404 | Same |
| `/contact` | 404 | Same |
| `/carrieres` | 404 | Same |
| `/realisations/inconnu` | 404 | **Branded, server-rendered** 19 KB document |
| `/domaines-activite/inconnu` | 404 | Branded, server-rendered |
| `/cette-page-n-existe-pas` | 404 | Branded, server-rendered |
| `/mentions-legales` | 200 | 46.8 KB (compressed HTML 9.9 KB) |
| `/politique-de-confidentialite` | 200 | 80.6 KB |
| `/admin` | 200 | Payload admin |
| `/api/health` | 200 | `{status:"ok", database:"ok", schema:"ok", version:"dev", features:{forms:false}}` |
| `/robots.txt` | 200 | App rules **plus** a Cloudflare-managed block |
| `/sitemap.xml` | 200 | Two URLs: the two legal pages |

Observations:

- **No staging posture.** Responses carry no `X-Robots-Tag`, the robots meta is `index, follow`, and the canonical on the legal pages is self-referencing on `hay2010.eguidar.com`. The deployment presents itself as production and indexable — while the repository's documented canonical origin is `https://hay2010.ma` ([`lib/seo/site.ts`](../../lib/seo/site.ts)).
- **The old site is still the public one.** `https://hay2010.ma` (and `www`) is WordPress 7.1.5 + WooCommerce + WPBakery + Slider Revolution on LiteSpeed, 193 KB of HTML, TTFB 2.4–4.3 s. `staging.hay2010.ma` does not resolve.
- **`version: "dev"` in the health payload** means `APP_VERSION` was not provided to this deployment.

---

## 2. Priority findings

### P0 — The content pages are all 404

Every P1 rubrique (homepage, À propos, Domaines, Réalisations, Contact) and Carrières is closed in the live CMS. The sitemap confirms it: it lists only the two legal utilities, because it is derived from the published set. This is a content/deployment state, not a routing bug — but it makes the public frontend unusable.

It also means the site publishes **zero** of its eight rubriques while the old WordPress site keeps the real domain.

### P0 — The CMS-gate 404 is client-rendered, and broken on `/`

What happens with JavaScript enabled is visible in the screenshots: the branded 404 does appear. What the server sends does not contain it.

- Raw HTML for `/a-propos` (and every other gated page) is Next's error shell: `<html id="__next_error__">`, 17.4 KB, **no `<header>`, no `<main>`, no `<h1>`** — just a hidden div and the flight payload. After hydration the browser renders the branded 404 (`Page introuvable`, header, footer).
- By contrast, the same build server-renders a complete 19 KB branded 404 for URLs the proxy rewrites (`/domaines-activite/inconnu`, `/realisations/inconnu`, unmatched paths).

**Cause.** Each P1 page gates inside `generateMetadata()`:

```ts
// app/(frontend)/page.tsx — same shape on every rubrique page
export async function generateMetadata() {
  const { seo } = await getPublishedRubriquePage("accueil") // → notFound()
  return pageMetadata(seo)
}
```

`getPublishedRubriquePage()` awaits `requirePublishedRubrique()`, which calls `notFound()` ([`lib/site/rubrique-page.ts`](../../lib/site/rubrique-page.ts), [`lib/site/gates.ts`](../../lib/site/gates.ts)). Because the interrupt happens in the metadata pass — before the page renders — Next answers with a client-side boundary instead of server-rendering it. The proxy path (which rewrites closed routes to `/_not-found`) is unaffected, which is why code-gated and unknown URLs do render properly.

**Consequences.** No-JS visitors and non-rendering crawlers get a blank 200-byte body with a 404 status; the 404 also paints only after hydration. On `/`, the hydrated page picks the hero-overlay header (`data-header-variant="hero-overlay"`, `text-surface`, white stencil logo) because `SiteNavigation` keys the variant on `pathname === "/"` — so the logo and nav are white on the paper 404 background. See `screens/live-root-404.png`.

![Live homepage 404: white stencil logo and glass nav on the paper background](screens/live-root-404.png)

![Live /a-propos 404 after hydration: correct shell, but the "RUBRIQUES" list is empty](screens/live-404-apropos.png)

**Suggested fix.** Do not interrupt in `generateMetadata`. Return default metadata when the gate is closed (catch the publish state, or resolve the document without `notFound()`), and let the page component call `notFound()` so the `(frontend)/not-found.tsx` boundary is server-rendered. Alternatively, make the proxy resolve the CMS gate (a DB read) so the `/_not-found` rewrite handles it like the code-owned gates. Either way, add a CMS test that asserts the 404 **document**, not only the status.

Related: `NotFoundContent` always prints the "RUBRIQUES" label even when `getPublishedNavigation()` is empty — exactly the live state, where the 404 shows an empty heading. Guard the nav on `navigation.length > 0`.

### P1 — Double brand suffix in render-time 404 titles

Live: `<title>Page introuvable — HAY2010 — HAY2010</title>`.

`app/(frontend)/not-found.tsx` sets `title: "Page introuvable — HAY2010"` while `app/(frontend)/layout.tsx` applies `template: "%s — HAY2010"`. Use the bare phrase (the template adds the brand) or `title: { absolute: … }`.

### P1 — Indexable interim host with the wrong canonical

`hay2010.eguidar.com` is indexable, canonicalises to itself, and robots.txt advertises its own sitemap. If it is a preview/staging host, that is an SEO liability (404s + duplicate content of the future site). Set `SITE_ENV=staging` (robots disallow + `X-Robots-Tag: noindex, nofollow`), put Cloudflare Access in front, and set `NEXT_PUBLIC_SERVER_URL` to the intended origin. If it is meant to be the launch host, fix the canonical story first.

### P1 — `Critical-CH` on every public response

`withPayload` appends `Accept-CH` **and** `Critical-CH: Sec-CH-Prefers-Color-Scheme` to `/:path*` ([`node_modules/@payloadcms/next/dist/withPayload/withPayload.js`](../../node_modules/@payloadcms/next/dist/withPayload/withPayload.js)). On a light-only site this forces a client-hint retry on first navigation for no benefit. Delete `Critical-CH` (and optionally `Accept-CH`) on public paths in `proxy.ts`, or strip them at the edge.

### P1 — HTML cannot be cached

The whole `(frontend)` tree is `dynamic = "force-dynamic"` (`app/(frontend)/layout.tsx`) for the runtime-config design (#80), so responses are `Cache-Control: private, no-cache, no-store` and Cloudflare reports `cf-cache-status: DYNAMIC`. TTFB is entirely origin-bound: measured 0.22–0.49 s via the Cloudflare edge, still a large improvement over the WordPress origin (2.4–4.3 s) but with no headroom under load. Consider ISR/revalidation or edge HTML caching (bypassing `/admin`, `/api`, `/preview`) once the content model settles.

### P1 — Cloudflare managed robots.txt contradicts the documented decision

The live `robots.txt` starts with Cloudflare's managed content block (`Content-Signal: search=yes,ai-train=no,use=reference`, explicit disallows for GPTBot, ClaudeBot, CCBot, Google-Extended, …). `docs/seo/seo-metadata.md §6.1` states AI crawlers are allowed at launch "one decision, not a hidden block list", and `app/robots.ts` implements that. Either disable Cloudflare's managed robots on the zone or update the decision — today the served policy and the documented policy disagree.

### P2 — Payload weight and the hero LCP

- Homepage/legal page ship ~626 KB of JS raw, **~198 KB compressed** (React 19 + Next 16 runtime, base-ui, icons), 66.5 KB CSS raw (11.9 KB compressed), and four Poppins files (~7.8 KB each) all preloaded. Acceptable for the stack, heavy for a brochure page; the biggest avoidable contributors are client components pulled in by the header and `@base-ui/react` buttons used for plain links.
- The hero photograph uses `<Image loading="eager">` but no `fetchPriority="high"`/`preload`; that scenario is not covered by the Lighthouse baseline (which ran the p1 corpus without a hero photo). `SiteLogo` still uses the Next 16-deprecated `priority` prop.

### P2 — Small hygiene items

- Production build warning: `package-lock.json` outside the git root is ignored; set `turbopack.root`/`outputFileTracingRoot` to silence it and make tracing deterministic.
- The 404 emits two `<meta name="robots">` tags (Next's automatic `noindex` plus the explicit one).
- `version: "dev"` in `/api/health` on a deployed environment.
- The CMS suite asserts `status === 404` only when it unpublishes the homepage or a domain (`tests/cms/cms.test.ts`); the fixture gate suite asserts the branded document, which is why the two paths diverged unnoticed.

---

## 3. Architecture

- **Next.js 16.4.6 App Router, React 19.3, Turbopack build.** Two root groups: `app/(frontend)` (the site) and `app/(payload)` (the embedded admin + REST/GraphQL). There is deliberately no `app/layout.tsx`; the frontend group owns its `<html lang="fr">`, and `app/global-not-found.tsx` provides the document-level 404 (`experimental.globalNotFound`).
- **Render model:** every public route is request-time (`ƒ` in the build output). `dynamic = "force-dynamic"` plus runtime config means one image serves staging and production and no content is baked into the build — a deliberate trade against CDN cacheability.
- **Content seam:** pages never import a provider. `getContentSource()` resolves `fixture` (default) or `cms` (dynamic import so the fixture build stays Payload-free). The CMS provider reads Payload directly. The same seam feeds header, footer, sitemap, 404 and metadata.
- **Gates:** two layers. `proxy.ts` (Next 16's renamed middleware, Node runtime) resolves code-owned and fixture gates and rewrites closed routes to `/_not-found`; render-side `requirePublishedRubrique/Domain()` is the fail-closed second layer. Navigation, footer, sitemap and 404 links are all derived from the published set, so a closed page cannot leak anywhere.
- **CMS:** Payload 3.94 on Postgres, collections/globals per page type, drafts via `_status`, admin embedded. Media goes to R2 via the S3 adapter with delete-on-revocation hooks (ADR-0004).
- **Legacy surface:** 301s for old WordPress pages live in `next.config.ts`; 410s, case variants and query cleanup live in `proxy.ts`; `/blog/` opens only when Actualités is live. This is unusually complete for a rebuild.

## 4. Design system

- **Palette and tokens:** seven approved brand hex values (`ink #111217`, `paper #f7f6f1`, `surface`, `body`, `line`, `orange #e97425`, `copper #9a5a15`) plus navy/badge-blue derived in oklch for the hero. Components use semantic tokens only; shadcn variables are mapped onto the palette.
- **Type:** Poppins 300/400/500/600, self-hosted, `display: swap`. One fluid scale (`display`, `title`, `title-sm`, `lead`, `copy`, `heading`, `label`, `meta`) with clamps bounded in rem + vw, so zoom and reader font-size both work.
- **Layout:** `max-w-page` (90 rem) + fluid gutter + section rhythm; a single 76 px header height; full-bleed ink/navy bands alternating with paper for rhythm.
- **Components:** intentionally small — one Button with seven variants (pill/outline/ghost/link/inverse/on-accent), Marquee, Separator, then site chrome (header/nav/footer/skip link/logo) and page compositions. Hugeicons at a 1.4 stroke; pill radii; a single focus ring drawn in `currentColor`.
- **Motion:** opt-in everywhere. Ken Burns on the hero photo, staggered hero copy, 2 px arrow nudges, drawer 240/160 ms with `@starting-style`, all switched off under `prefers-reduced-motion: reduce`; `hover` is a pointer-capability query, not a width query.

Screenshots: [`accueil-1440.jpg`](screens/accueil-1440.jpg), [`accueil-360.jpg`](screens/accueil-360.jpg), [`drawer-390.jpg`](screens/drawer-390.jpg), [`realisations-1440.jpg`](screens/realisations-1440.jpg).

![Accueil at 1440 px (fixture p1 build)](screens/accueil-1440.jpg)

Design read: a confident institutional look — navy stage, light typography, generous spacing, restrained orange accents. The Accueil, Domaines and Réalisations pages share one grammar, and the mobile drawer is cleanly organised (rubriques, utilities, contact). The legal/404 pages reuse the same shell, so the estate feels consistent.

## 5. Accessibility and interaction quality

The repository's audit harness was re-run against the current production build at `db8f216` (Chromium 159, axe 4.14.1, fixture `p1`):

- **24/24 checks pass**, including axe WCAG 2.0/2.1 A/AA at 390/768/1440 with **zero violations**.
- Keyboard: skip link floats over the header without shifting layout; drawer traps focus, closes on Escape and returns focus; `aria-current` on the active rubrique.
- Targets: 44 px minimums on drawer utilities, 404 links, contact mail link; whole-row links with the overlay technique.
- Contrast: accent-band CTA ≥ 4.5:1 at rest and on hover; hero copy on navy is well above AA.
- Reduced motion: hero, marquee, arrows, drawer all stop; clones/fades are removed rather than hidden mid-animation.
- Layout: no horizontal overflow at 360/768/1024/1440; CLS 0 on all eleven published routes; long unbreakable headings do not widen inner pages.

Caveats: axe reported four `color-contrast` nodes as **incomplete** (gradient backgrounds, so it cannot compute) on the mobile hero — worth a manual check once a real hero photo ships; and the audit is automated, not a screen-reader pass.

## 6. Performance

| Measurement | Value |
| --- | --- |
| Lighthouse baseline (committed, 11 routes × 3 runs, `p1`) | performance **99** median; LCP 762.6 ms median (912 ms worst); TBT 93.5 ms; CLS 0 |
| Live TTFB, new site (CF edge) | 0.22–0.49 s |
| Live TTFB, current WordPress origin | 2.4–4.3 s |
| JS, homepage/legal page | 626.5 KB raw, **198 KB compressed** |
| CSS | 66.5 KB raw, **11.9 KB compressed** |
| Fonts | 4 × Poppins woff2, ~7.8 KB each, all preloaded |
| HTML | 9.9 KB compressed (legal), 23 KB compressed (local fixture homepage) |
| Third-party requests | none |

The stack is fast in absolute terms and dramatically faster than the WordPress site it replaces. The open items are the uncached HTML (P1 above) and the client `Critical-CH` retry.

## 7. SEO and metadata

Strengths: a single metadata builder enforces the title pattern and hard bounds (65 chars; descriptions 100–170), one absolute canonical per page, complete OG/Twitter blocks, JSON-LD, `alternates` discipline, a staging/production robots split at request time, a published-set sitemap with no gated URLs, and a complete legacy 301/410 map. `formatDetection` is disabled so phone/email/address strings are not auto-linked.

Defects today: doubled brand suffix on render-time 404 titles; canonical self-referencing an interim host with `index,follow`; sitemap containing only the two legal pages; and the Cloudflare-managed robots block contradicting the documented AI-crawler policy.

## 8. What is genuinely strong

1. **One seam, one registry, two gates** — navigation, footer, sitemap, metadata and 404 all derive from the same published set; a closed page cannot leak.
2. **Design-system discipline** — brand tokens, one type scale, one focus ring, one button, hover/reduced-motion contracts encoded in CSS rather than repeated per component.
3. **Interaction quality** — skip link that cannot shift layout, native `<dialog>` drawer, overlay row links, graceful reduced-motion fallbacks.
4. **Documentation and verification culture** — ADRs, content seam docs, 20 HTTP test files (~199 assertions per scenario across six scenarios), a parity harness, and an audit harness that actually asserts browser behaviour.
5. **Migration completeness** — explicit 301/410 maps for the WordPress surface and a request-time origin, so one image can serve staging and production.

## 9. Recommended order of work

1. **Decide what `hay2010.eguidar.com` is.** Preview → staging mode + Access + correct canonical; launch candidate → publish the five P1 rubriques (the sitemap will follow automatically).
2. **Fix the CMS-gate 404** (do not `notFound()` in `generateMetadata`; let the page render throw) and make the 404 header pathname-safe (`overlay` only when the page is actually the hero, not on 404). Add a CMS test asserting the 404 **body**.
3. **Fix metadata hygiene**: bare not-found title, single robots tag, `APP_VERSION`.
4. **Strip `Critical-CH` on public paths**, then decide whether HTML caching/ISR is acceptable for this project.
5. **Align `robots.txt`** with the SEO decision (disable Cloudflare managed robots, or update the doc).
6. **Polish**: empty "Rubriques" nav on 404, hero `fetchPriority`, replace `priority` on the logo, bundle review.

## 10. Limits of this analysis

- The live site has no published content, so the page designs were reviewed on a local production build served with the `p1` fixture corpus (commit `db8f216`), which is the project's own launch corpus.
- Lighthouse numbers are the committed 2026-11-27 baseline; I re-ran the browser audit but not Lighthouse today.
- CMS-mode rendering was not exercised locally against the seeded database; the live deployment provided the CMS-mode evidence.
- No screen-reader or real-device pass was performed.
