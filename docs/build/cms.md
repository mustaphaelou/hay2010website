# Embedded Payload CMS — content model, seed, gates and migration workflow

> **Read this first if** you are changing a collection, a migration, the seed or the media gate — §4, §6 and §9.
> **Sections:** 1 Packages · 2 Files · 3 Environment · 4 Content model · 5 Clean database
> · 6 Migrations workflow · 7 Roles and access · 8 The seed · 9 Media rights gate
> · 10 Revalidation · 11 Publication decision and gate resolution in CMS mode · 12 Verification · 13 Known limitations

Status: established by ticket **#29** (foundation); content types, seed,
fixture parity, gate visibility and revalidation added by ticket **#30**.
**#31** wires the migrations into the deployment pipeline; **#32/#33** own the
crawler surface and the final audit; **#34** writes the operator handover.

Decisions this implements: `docs/content/content-model.md` (§3 source-of-truth
split, §4 roles, §5 content types, §6 relationships/gates, §7 media rights,
§10.2 seed, §11 build notes), `docs/spec/p1-website-build.md` "Admin and
editorial rules", `docs/hosting/deployment-decision.md` (§env, §migrations) and
`docs/build/content-seam.md` §9–§10.

> **Publication decision contract
> ([ADR-0008](../adr/0008-one-publication-decision-owns-public-presence.md),
> #164).** One pure publication-decision module owns public presence; it takes a
> semantic subject, the family policy, a publication-state snapshot and an
> explicit date and returns public, not public with every blocker in a stable
> order, or rules-only state required. The CMS adapter supplies the state facts
> from the **Published revision** (never a newer draft) and keeps read errors as
> errors; the database-free proxy uses the rules-only evaluation and defers
> state required to the state-aware render guard; the admin renders the module's
> blockers. Gate ownership and the current Phase 1 gate set are unchanged. §4.4
> and §11 describe the split; the copy migration lands in #166–#170.

```
/admin                 embedded Payload admin, same origin (app/(payload))
/api                   Payload REST (users, media, domaines, jobs, communiques …)
/api/auth/*            Better Auth staff sign-in (Google, LinkedIn, Facebook, e-mail/password, sessions)
/api/globals/<slug>    Payload global REST (POST updates a global)
/api/graphql           Payload GraphQL
Postgres               content, accounts, sessions, media metadata
S3-compatible bucket   media files in production (Cloudflare R2); local disk in dev/test
```

The public site reads content only through the `ContentSource` seam
(`lib/content/types.ts`); a page never imports Payload itself. `CONTENT_SOURCE`
defaults to `fixture`; `cms` activates the Payload provider
(`lib/content/providers/cms.ts`), loaded through a dynamic `import()` so the
fixture build and the whole `npm test` suite never bundle or boot Payload.

Since #80 every public route is request-time, so a CMS page render initializes
Payload inside Next.js' **page graph** while REST/admin live in the
**route-handler graph**. `next.config.ts` therefore keeps `payload` in
`serverExternalPackages`: bundled, each graph would carry its own class copies
and Payload's `formatErrors` would miss `instanceof ValidationError` for a
hook-thrown error, dropping `data.errors[].path` from the REST body (the admin
form would stop attaching the message to the field). One Node module serves
both graphs; the guard in `tests/architecture.test.ts` protects it.

---

## 1. Packages (pinned)

| Package | Version | Notes |
| --- | --- | --- |
| `payload` | 3.94.2 | core, Local/REST/GraphQL API |
| `@payloadcms/next` | 3.94.2 | `withPayload`, admin views/layouts, route handlers |
| `@payloadcms/db-postgres` | 3.94.2 | Postgres adapter (Drizzle + node-postgres) |
| `@payloadcms/richtext-lexical` | 3.94.2 | rich text for the prose fields |
| `@payloadcms/ui` | 3.94.2 | custom admin dashboard panels (#30) |
| `@payloadcms/translations` | 3.94.2 | French admin (`fr` + `en`) |
| `@payloadcms/storage-s3` | 3.94.2 | R2 **via the S3 API** — do not add `storage-r2` (Workers only) |
| `@aws-sdk/client-s3` | 3.1183.0 | the storage adapter's S3 client; also used by the delete-on-revocation hook and the loopback test server |
| `graphql` | 16.15.0 | peer `^16.8.1`; do **not** install GraphQL 17 |
| `sharp` | 0.35.6 | image sizes/crops; prebuilt binary works on Node 26 |
| `cross-env` | 7.0.3 | `NODE_OPTIONS=--no-deprecation` in package scripts |
| `better-auth` | 1.7.31 | staff auth: e-mail/password, Google/LinkedIn/Facebook, sessions, last-used method |
| `@delmaredigital/payload-better-auth` | 0.15.1 | Payload adapter: generated auth collections, `betterAuthStrategy()`, admin login view hook |

`next` stays 16.4.6 (`@payloadcms/next` peer: `>=16.4.5 <17.0.0`).
Node floor for production images: `>=22.23.5` (Payload `engines`); verified on
Node 26.13.1.

---

## 2. Files

```
payload.config.ts                  config (admin, db, i18n, S3 plugin, types output)
payload-types.ts                   GENERATED — commit (npm run generate:types)
migrations/                        GENERATED — commit (npm run migrate:create)
  <timestamp>_<name>.ts | .json   SQL up/down + schema snapshot for the next diff
  index.ts                        `migrations` array (not wired to prodMigrations, see §5)
collections/Users.ts               accounts + roles (developer / owner / editor)
collections/Media.ts               uploads + rights evidence + revocation revalidation
collections/ClientLogos.ts         operational Logo client uploads of the Accueil trust strip (#68, ADR-0003)
collections/Domaines.ts            domain pages + prestations (one record per domain)
collections/Projects.ts            named case studies, permission-gated publishing
collections/Jobs.ts                job openings rendered inline on /carrieres
collections/Communiques.ts         gated actualités (company announcements)
globals/Homepage.ts                Accueil trame
globals/Entreprise.ts              À propos trame
globals/Metiers.ts                 domain index trame
globals/Realisations.ts            Réalisations trame
globals/Contact.ts                 Contact trame (email-first)
globals/Carrieres.ts               Carrières trame (openings come from `jobs`)
globals/Actualites.ts              gated Actualités listing trame (model only)
access/roles.ts                    Access/FieldAccess predicates (the role matrix)
lib/auth/config.ts                 Better Auth options: staff-only gates, social providers, lockout, sessions
lib/auth/policy.ts                 shared auth constants and labels (pure; safe for the login view)
lib/auth/provision.ts              credential provisioning helpers (seed, operator CLI, admin password)
components/admin/auth/             French back-office login and logout views (Better Auth)
lib/payload/media-rights.ts        rights validation + publish media gate (collections & globals)
lib/payload/media-eligibility.ts   pure Payload media-row normalisation + shared verdict delegation
lib/site/rubrique-registry.ts      pure rubrique registry: identity and structure — key, title, label, route, tier
lib/payload/content-map.ts         code-owned map: rubrique→global, domain keys; derives labels/tiers
                                   from the registry (gate reasons move to the Publication decision policy, ADR-0008)
lib/payload/link-targets.ts        code-owned internal-link enum (no free URLs in the CMS)
lib/payload/fields.ts              shared field builders (seo group, rich text, CTA, items)
lib/payload/rich-text.ts           Lexical paragraphs ⇄ plain paragraphs (seed/provider)
lib/payload/revalidate.ts          publish hooks: revalidatePath/revalidateTag(tag, "max")
lib/payload/storage.ts             S3/R2 options with local-disk fallback
lib/payload/media-storage.ts       stored-key map + delete-on-revocation hook
lib/payload/media-host.ts          public media origin pin (docs + architecture tests)
lib/payload/image-metadata.ts      EXIF strip / orientation, before Payload generates sizes
lib/payload/upload-limits.ts       20 MB upload ceiling, before Payload decodes the image
lib/payload/seed-accounts.ts       dev/test account identities (shared with test:cms)
lib/site/facts.ts                  code-owned « repères » (approved facts, never CMS)
lib/site/client-logos.ts           Accueil trust strip seam read (#69, one read per render pass)
components/home/home-client-logos.tsx  the Accueil Logo client band (static row, code-owned heading)
lib/content/providers/cms.ts       the ContentSource implementation (only Payload client); reads the
                                   Published revision for the gate and public content
components/admin/dashboard-panels.tsx  read-only Publication decision blockers + constants panels
scripts/seed.ts                    idempotent seed reproducing the fixture corpus
scripts/test-cms.mjs               `npm run test:cms` (disposable Postgres + parity + HTTP + S3 suite)
scripts/s3-test-server.mjs         loopback in-memory S3 server for the CMS storage proof
scripts/parity.mjs                 fixture-vs-CMS route-matrix capture and comparison
app/(payload)/                     admin layout, REST/GraphQL routes, importMap, custom.scss
app/(frontend)/                    the public site (own root layout; no app/layout.tsx)
```

The app deliberately has **no root `app/layout.tsx`**: `(payload)` and
`(frontend)` are two root layouts, which is only legal when no root layout
exists. Do not add one; `tests/architecture.test.ts` guards it.

Generated files are committed and excluded from ESLint/Prettier:
`payload-types.ts`, `app/(payload)/admin/importMap.js`, `migrations/**`.
Regenerate both after any config change:

```bash
npm run generate:types       # no database needed in fixture mode (default)
npm run generate:importmap   # same (after adding/changing a custom admin component)
```

Both commands load `payload.config.ts`, which validates the Runtime Config
(`lib/runtime-config.ts`). With the default fixture mode they need no database;
the CLI has no build phase, so if `CONTENT_SOURCE=cms` is exported in the shell
the full CMS environment (`DATABASE_URL`, `PAYLOAD_SECRET`, `BETTER_AUTH_SECRET`,
`NEXT_PUBLIC_SERVER_URL`) is required.

---

## 3. Environment

| Variable | Scope | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | runtime (CMS mode) | Postgres URL. Absent in fixture mode; never needed by `next build`. |
| `PAYLOAD_SECRET` | runtime | Session/cookie signing. At least 32 characters drawn from at least 12 different characters (#109); a running CMS refuses to start otherwise, while `next build` tolerates an absent value. Never committed. |
| `BETTER_AUTH_SECRET` | runtime secret | Better Auth signing secret for staff sessions, OAuth state and the last-used-method cookie. **Separate** from `PAYLOAD_SECRET`; same strength floor (32+ characters, 12+ distinct characters) enforced by Runtime Config in a running CMS, tolerated at build time. Never committed. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | runtime (optional) | Google sign-in (Gmail accounts). Both values or neither; a half-configured pair fails Runtime Config, an empty pair hides the button. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/google`. |
| `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | runtime (optional) | LinkedIn sign-in (OpenID Connect). Both values or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/linkedin`. |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` | runtime (optional) | Facebook sign-in. Both values or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/facebook`. |
| `NEXT_PUBLIC_SERVER_URL` | runtime (server-side only) | Public origin, validated by Runtime Config; also Payload `serverURL` (CSRF allowlist, absolute media URLs). Changing it needs a restart, not a rebuild (#80). |
| `CONTENT_SOURCE` | runtime | `fixture` (default, no DB) or `cms`. A build never substitutes one source for the other (#80). |
| `S3_ENDPOINT` | runtime | R2 S3 API endpoint (`https://<account>.r2.cloudflarestorage.com`). |
| `S3_REGION` | runtime | `auto` for R2. |
| `S3_BUCKET` | runtime | `hay2010`. Unset ⇒ local disk fallback. |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | runtime | R2 credentials. |
| `S3_PUBLIC_URL` | runtime | Public media origin (`https://media.hay2010.eguidar.com`). |
| `CMS_SEED_PASSWORD` | dev/test only | Password of the three seed accounts' Better Auth credential rows; defaults to a documented dev value. Never set in production. |

`S3_*` names are fixed by `docs/hosting/deployment-decision.md` §4.3 (bucket and
public origin) and §6 item 6 (the runtime variable list). The template with safe
example values is `.env.example`. Runtime Config (`lib/runtime-config.ts`, #79)
validates the whole set in one place: a set `S3_BUCKET` requires every `S3_*`
companion, and a running CMS deployment requires `DATABASE_URL`, `PAYLOAD_SECRET`,
`BETTER_AUTH_SECRET` and `NEXT_PUBLIC_SERVER_URL`. The OAuth client pairs are
optional; each pair is all-or-nothing.

The block is validated **outside** the build-phase tolerance, unlike the
database, the secret and the origin: a malformed or partial `S3_*` set fails
`next build` as well as boot. Set all six in one operation.

---

## 4. Content model (#30)

The schema implements `docs/content/content-model.md` §5 against the trames the
P1 tickets #22–#28 actually render. Every field the owner can edit is rendered
by a page; every string in `lib/payload/content-map.ts` is a code decision.

### 4.1 Page globals (singletons, drafts + publish/unpublish)

| Global | Site route | Fields (content model names kept) |
| --- | --- | --- |
| `homepage` | `/` | `hero` (title, subtitle, image, two link-target CTAs), `intro.body`, `servicesBand.title`, `referencesTeaser` (fallbackText, body, link), `engagements[]`, `contactCta`, `seo` |
| `entreprise` | `/a-propos` | `hero.title` (h1), `intro.body`, `chapters[]` (title + titled items), `contactCta`, `seo` |
| `metiers` | `/domaines-activite` | `title`, `intro.body`, `seo` — the domain list itself is derived from published domains |
| `realisations` | `/realisations` | `title`, `hero` (accroche + two CTAs), `intro` (+ link), `servicesBand.title`, `qualifications.title` (**kept for schema compatibility, no longer read**: the section title is code-owned, ADR-0005), `references` (title, fallbackText, body, items, link), `documentation`, `method`, `contactCta`, `seo` |
| `contact` | `/contact` | `title`, `intro.body`, `contactCta` (no link: the mailto is code-owned), `sections`, `steps`, `seo` |
| `carrieres` | `/carrieres` | `hero` (title, subtitle), `intro.body`, `seo` — openings come from `jobs` |
| `actualites` | `/actualites` (gated) | `hero`, `intro`, `seo` — model only; the P3 route stays closed |

- Drafts are explicit (`autosave: false`): the owner publishes/unpublishes and
  the record is never deleted by them. The editor role is draft-only; a
  `beforeChange` hook throws `Forbidden` on any publish attempt (a query
  constraint alone does not block an API PATCH).
- **Published revision (ADR-0008).** The gate and every public content read
  select the stored **Published revision** — the one the Administrateur
  explicitly published — for globals and collections alike; a newer draft never
  replaces it. Saving a draft cannot close a live page or leak into public
  content, and publishing the draft is the cutover. A record with no Published
  revision is a not-public decision; a failed state read is an error (5xx, one
  safe log line), not a not-public decision.
- `seo.description` is the page meta description; `seo.title` is mapped to the
  seam's `PageDocument.metadataTitle` and, when filled, overrides the title
  phrase of the P1 rubrique page without changing its heading. An empty title
  keeps the page heading phrase on the homepage and the code-owned `PAGE_SEO`
  phrase on the other five routes. The share image is stored but not rendered.

### 4.2 Collections

| Collection | Public surface | Fields / rules |
| --- | --- | --- |
| `domaines` | `/domaines-activite/{slug}` | `slug` (code-owned enum, developer-only), `title`, `summary`, `presentation`, `prestations[]`, `methods[]`, `contactCta`, `seo`; publish validation refuses an empty trame |
| `jobs` | inline on `/carrieres` | `title`, `slug`, `openingStatus` (open/closed), `contractType`, `location`, `department`, `experienceLevel`, `summary`, `description`, `responsibilities[]`, `requirements[]`, `postedAt`, `closingAt` (validated after posting date), `applicationEmail` (code-owned, developer-only, no default: derived on create and update by the F-113 hook from `careersChannelEligibility` in `lib/content/conditioned.ts` — `contact@hay2010.ma` while the channel is closed), `featured`, drafts. No detail route, no application form, no CV upload, no `JobPosting` data |
| `projects` | none at P1 (gated family) | Case studies: `clientName` requires `clientPermission` + reference; an anonymized card requires `evidenceReference`; images pass the media-rights gate; a testimonial requires its permission and reference. Publishable only when the permission fields are recorded: the synchronous requirements are the pure `projectEligibility` (shared `Eligibility` type), and the media-derived `peopleRelease` check stays in the publish hook |
| `communiques` | none at P1 (gated actualités) | `publishedAt`, `excerpt`, `cover`, `body`, `legalReviewed`/`legalReviewRef` (developer-only), maximum six per calendar year, publish refused without the legal review |
| `media` | rights-cleared files only | #29 rights evidence; the owner may clear only company-owned images with no people/marks |
| `client-logos` | Accueil trust strip | #69 operational Logo client: `name` (required, admin title + image `alt`), `isActive` (default `true`, indexed), native `orderable` `_order`; uploads limited to SVG, PNG and WebP and served as uploaded (no `imageSizes`), capped at 500 KB with Payload's magic-byte and SVG-safety rejection (#70); `owner` + `developer` full CRUD **including delete** (ADR-0003); `editor` has no access; anonymous reads return active records only |
| `users` | none | Staff allowlist and roles (`developer` / `owner` / `editor`): `email` (unique, matching the employee's Google/LinkedIn/Facebook account), `name`, `emailVerified` (default true, developer-only), `role`, `active`, hidden `loginAttempts` / `lockUntil`. Better Auth's local strategy is disabled: `betterAuthStrategy()` resolves `req.user`. The virtual `password` field is developer-only, write-only and never stored on the row (hashed into `accounts`). |
| `sessions`, `accounts`, `verifications` | none (admin group Authentification) | Generated from Better Auth's schema by `betterAuthCollections()` (`skipCollections: ['user']`, `firstUserAdmin: false`). Read/delete: developer only; REST create/update disabled; token/password/secret fields locked by the plugin. Better Auth's adapter writes with `overrideAccess`. `accounts` rows are the linked social providers and the `credential` password hash. |

**Job-opening decision.** An offre d'emploi is public only when the
**Publication decision** says so: a **Published revision** exists and the
record conditions hold — `openingStatus` open, `closingAt` absent or in the
future (a closing day is valid through 23:59:59Z of that day). The content
source supplies candidate records with those state facts and never pre-filters;
`getOpenJobs(asOf?)` in `lib/site/careers.ts` asks the decision with the
current date in production (tests pass an explicit `asOf`), and the page does
not filter by a second check. The same decision applies to every content
family in §11.

**Actualités decision.** The Actualités family gate (the canonical
`ACTUALITES_LIVE` constant, false at launch) is one code-owned condition of the
pure Actualité policy, followed by the **Published revision** and the
required-content conditions. The CMS
provider keeps only the documented candidate-data stub (`[]`: no communiqué
read exists) and owns no gate or reason text. While the family is closed no
Actualité or listing entry leaks; a test-only fixture scenario policy may
simulate the later phase without weakening production. There is no
`/actualites` page route at P1.

The `projects` publish chain is `lib/payload/project-eligibility.ts` →
`projectEligibility`, which returns the shared `Eligibility` decision of
`lib/content/conditioned.ts` (the same type §9's image decision uses).
`validateProjectPublish` reads the merged record — a publish PATCH carries only
`_status` — maps each unmet requirement onto the same French `ValidationError`
field path, and keeps the media-derived `peopleRelease` rule because it needs
`resolveMediaValue`.

**Field name note:** the jobs opening state is `openingStatus`, not `status`.
A drafts-enabled Payload collection reserves the `enum_<collection>_status` enum
for its `_status` column, so a field literally named `status` produces a broken
migration (verified). The content model's "status" semantics are unchanged.

### 4.2.1 Logo client (#68/#69, ADR-0003)

`client-logos` is deliberately **not** an editorial type and not a block of the
`homepage` global: it is a small operational upload collection the
**Administrateur** manages on its own, and the Accueil reads it through the
content seam (`getClientLogos()` → `HomeClientLogos`).

- **Fields:** `name` (required; admin title and the image `alt`), `isActive`
  (checkbox, default `true`, indexed) plus Payload's native upload metadata and
  the `_order` fractional index added by `orderable: true` (drag-and-drop list
  view and `/api/reorder`). Bilingual labels/descriptions (`fr` default, `en`);
  admin group « Accueil ».
- **Uploads:** allowed MIME types are `image/svg+xml`, `image/png` and
  `image/webp`; no `imageSizes`, so a vector mark stays vector. One
  `beforeOperation` hook in `lib/payload/client-logo-upload.ts` owns every
  user-facing upload error (#70, story 22): a logo over **500 KB (512,000
  bytes)**, a declared MIME outside the allow-list or magic bytes that do not
  match it (a renamed JPG), and an SVG containing `<script>`, `on*` handlers,
  `<foreignObject>` or `javascript:` URIs. Each rule has its own concrete
  message, French by default and English when the admin UI language is English,
  attached to `path: "file"` so it lands on the upload input and in the REST
  validation body. It runs before Payload core's own file checks (3.94 calls
  `generateFileData → checkFileRestrictions` after `beforeOperation` but before
  `beforeValidate`), so Payload's English core messages never reach the user —
  its magic-byte sniffing and SVG sanitiser still run as defence in depth. A
  metadata-only rename/toggle carries no file and is untouched, while replacing
  a file re-runs the same checks before Payload deletes the file it replaces.
- **Access:** `admin`, `create`, `update`, `delete` = `ownerOrDeveloper` (and
  `ownerOrDeveloperAdmin` for the panel); `read` = anonymous active-only,
  staff all, `editor` denied. `owner` deletion is the deliberate ADR-0003
  carve-out from `deleteDeveloperOnly`.
- **Revalidation:** `afterChange`/`afterDelete` invalidate `/` and the
  `homepage` + `clientLogos` tags, so creating, renaming, reordering, toggling
  or deleting a mark shows on the live Accueil without a rebuild.
- **Display:** zero active marks → no section at all; any non-zero count → a
  static wrap of at most eight marks on paper with no visible heading (an
  `aria-label` names the band), directly below the hero (#156/#157). There is
  no marquee and no duplicated track; the back-office order and visibility are
  followed without a rebuild.

### 4.3 Code-owned, never CMS-editable

Modelled nowhere in Payload, therefore impossible to edit from the admin:

- legal identity (`lib/site/company.ts`, `lib/legal/identity.ts`) and the legal
  pages' approved copy (rendered from `lib/legal/`, no CMS document);
- the conditioned elements and the ONEE agréments wording
  (`lib/content/conditioned.ts`): a Phase 1 exception recorded in
  [ADR-0005](../adr/0005-phase-1-conditioned-element-eligibility.md) — the
  Payload schema is frozen by #91, so the registry is code-owned until it can
  become CMS adapters; eligibility is derived from recorded Preuves and the
  admin cannot edit it;
- the homepage « repères » band (`lib/site/facts.ts`, injected by the provider);
- the qualification position (`lib/site/realisations.ts`); the Réalisations
  qualifications section title itself is code-owned (ADR-0005);
- the publication policy, conditions, blocker order and admin-facing messages,
  and the pure **Publication decision** itself (ADR-0008) — never modelled in
  Payload;
- navigation labels/order, routes and tiers
  (`lib/site/rubrique-registry.ts`, re-exported by `lib/site/rubriques.ts`;
  `lib/payload/content-map.ts` derives its labels/tiers from it). The registry
  keeps identity and structure only; the gate reasons live only in the policy.
  The admin dashboard's staff view renders that policy through
  `publicationStaffRules()`; the content map keeps no gate array, gate note or
  compatibility view;
- SEO patterns/defaults (`lib/seo/*`: canonical origin, title template, launch
  metadata table — #32 delivered the system, the CMS stores no default);
- the F-113 careers mailbox state: one closed constant and the
  `careersChannelEligibility` adapter in `lib/content/conditioned.ts`, imported
  by both content providers; `lib/site/careers.ts` keeps the approved copy and
  derives the page state from that adapter. Élément conditionné eligibility is
  its own module, outside the Publication decision. The internal-link
  destinations (`lib/payload/link-targets.ts`) are code-owned too;
- `domaines.slug`, `jobs.applicationEmail` and every permission/review reference
  are developer-only **fields** (verified over HTTP: an owner write is dropped
  or rejected). `jobs.applicationEmail` carries no default: its `beforeChange`
  hook derives it from the same F-113 state on create and update, so a submitted
  address is replaced by `contact@hay2010.ma` while the channel is closed.

### 4.4 Gate visibility in the admin (#30, ADR-0008)

The admin asks the same **Publication decision** as every public surface. The
dashboard's static publication panel calls `publicationStaffRules()` in the
pure publication-decision module and renders those rows verbatim: for every
family — Rubriques and Pages utilitaires, Domaines d'activité, Réalisations,
offres d'emploi and Actualités — each stable blocker code and the policy's own
admin-facing message, produced by the same evaluator and message functions as
the public decision. Two labelled bands per family separate **code-owned**
blockers a developer must open from **publication-state** conditions the
Administrateur's publish action affects. The panel writes no gate text and
reads no provider, content seam or runtime state for those rows; it keeps no
gate array or compatibility view. The Réalisation family rule is the policy's
first-published-Réalisation message. Blockers are staff-only: they never
appear in a public response or header.

The dashboard's read-only code-owned constants panel (identity block,
navigation labels/tiers, SEO defaults) stays a reference for copying. The
conditioned-element audit stays a subsection fed by its own module: the ONEE
agréments from the registry audit (`auditConditionedElements`) and the F-113
careers mailbox from `careersChannelEligibility(CAREERS_CHANNEL_CLOSED)` — the
same computation the public careers page and the jobs hook use. It shows the
derived state, the missing requirement labels, the declared validity ends and
the recorded Preuves, never a second verdict. Élément conditionné eligibility
(ADR-0005) and **Droits sur l'image** are not part of the Publication decision.
There is no `agrementLive` or `recrutementMailboxLive` flag to read, and the
`qualifications.title` field of the `realisations` global is kept for schema
compatibility and no longer read.

Opening a code-owned gate is always a code change (and, for a conditioned
element, a Preuve recorded in the registry — a Phase 1 exception, ADR-0005).
Publishing a record for a code-gated page or domain is allowed and has no
public effect: the Publication decision applies the code-owned condition before
the publication state, so it returns not public with the code-owned blocker
even when a Published revision exists (`npm run test:cms` asserts this for a
published `energies-renouvelables` record).

---

## 5. Clean database — the one documented command

From a **full source checkout** (not the standalone image, §6), with
`DATABASE_URL`, `PAYLOAD_SECRET`, `BETTER_AUTH_SECRET` and `NEXT_PUBLIC_SERVER_URL`
exported:

```bash
npm ci
npm run migrate          # ONE command: applies every committed migration from empty
npm run migrate:status   # every row must show Ran = Yes
```

That is the complete schema setup: tables for users, media, the seven page
globals (+ their draft version tables), the four content collections, drafts,
preferences, locks and `payload_migrations`. Then seed the corpus (#30):

```bash
npm run seed
```

The seed is idempotent (a re-run creates nothing twice and never overwrites an
admin edit), refuses nothing that is already there, and writes through the Local
API (never raw SQL), so the collection hooks (rights validation, publish gates)
run exactly as in the admin. See §8 for what it creates.

**Local disposable database** (the same recipe `npm run test:cms` automates):

```bash
docker run -d --rm --name hay2010-pg-30 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=hay2010 \
  -p 5530:5432 postgres:16-alpine
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5530/hay2010
export PAYLOAD_SECRET=dev-only-placeholder-not-a-real-secret
export BETTER_AUTH_SECRET=dev-only-better-auth-placeholder-not-a-secret
export NEXT_PUBLIC_SERVER_URL=http://localhost:3000
npm run migrate && npm run seed
npm run migrate:status
```

`postgres:16-alpine` is the locally verified target. Production runs Postgres 17
(deployment decision) — not exercised locally; the adapter is version-agnostic.

---

## 6. Migrations workflow (for #30 / #31)

The adapter is configured **without `prodMigrations`**: migrations are an
explicit deploy step, never a side effect of a build or a process start.

```bash
# after any schema change (collections/globals/fields)
npm run migrate:create -- <name> --skip-empty
git add migrations/ payload-types.ts
npm run migrate            # apply locally against the disposable DB
npm run generate:types     # commit the new types
```

`migrate:create` must run with the S3 plugin state (#29 rule): run it with the
`S3_*` variables set (any bucket value) so the `_objectkey` column stays in the
generated SQL, or rely on the plugin's `alwaysInsertFields: true` (already set
in `lib/payload/storage.ts`). It does not connect to the database
(`disableDBConnect`).

**#30 schema note:** the #29 `pages` foundation collection was replaced by the
structured globals/collections. Because no deployment had run #29's migration
yet, the migration history was regenerated as a single initial migration
(`migrations/<timestamp>_initial_cms_content_types.ts`) before #31 wires the
pipeline: `migrate` from empty creates the final schema in one step. If a
database already ran the #29 migration, its operator must recreate it before
launch (nothing in production used it; #31 owns the pipeline).

Rules:

1. **`push` is development-only.** Payload only auto-syncs the schema in dev;
   a production/staging/test database must run migrations. Never mix both on one
   database.
2. **Commit the migration, its `.json` snapshot and `migrations/index.ts`.**
   The snapshot is the diff base for the next migration; losing it recreates all
   tables in a second migration.
3. **The schema is environment-independent.** The storage plugin runs with
   `alwaysInsertFields: true`, so `_objectkey` is part of every migration
   whether or not `S3_BUCKET` is set. `npm run test:cms` asserts it.
4. **Do not add `prodMigrations`.** Payload runs migrations whenever it takes
   the initializing path (the seed's local API, a CLI command or a future
   prerender), which can block on an interactive prompt against a database that
   was not migration-managed — the build hangs in CI (verified, #29). Since #80
   `next build` renders no content and boots no database; migrations stay an
   explicit deploy step.
5. **Back up before migrating.** `pg_dump` first; migrations are forward-only, a
   rollback restores the previous image and, if the schema changed
   incompatibly, the pre-migration dump (`docs/hosting/deployment-decision.md`
   §6, #31 runbook).
6. A dropout Payload enum collision: a drafts-enabled collection cannot have a
   select field named `status` (it collides with `_status`); use a distinct name
   such as `openingStatus` (`jobs`).

### The standalone-image trap (#31 must wire it, #80 fixes the migrator)

The deployed `output: "standalone"` artefact contains `server.js`, the server
bundles, `migrations/` and `payload-types.ts` — but **not `payload.config.ts`
and not the Payload CLI**. `payload migrate` therefore cannot run inside the
running container. Run migrations as an explicit CI/deploy job that uses the
**full source + `node_modules`**. The Dockerfile's `migrator` stage is exactly
that: built `FROM deps` plus the repository source, with zero build arguments,
so it never waits on `next build` and carries no release or origin metadata
(#80). Run it as a one-off job before the new application container takes
traffic, with `DATABASE_URL` reachable. Never on every application start, never
concurrently with the old and new versions. #31 owns the pipeline wiring; this
document is the contract.

---

## 7. Roles and access (content model §4)

| Role | Admin label | Can | Cannot |
| --- | --- | --- | --- |
| `developer` | Développeur | everything: accounts, schema-adjacent fields, rights clearance, permanent deletion, code-owned permission references | — |
| `owner` | Éditeur | edit/publish/unpublish page copy, domain content and prestations, create/publish/close jobs, upload media, clear company-owned media with no people/marks, **manage Logos client end to end including permanent delete** (ADR-0003) | delete any other documented content, manage users, write rights evidence, edit a domain route key or a job application address |
| `editor` | Contributeur | create/edit drafts | publish (enforced by `preventEditorPublish`/`preventEditorPublishGlobal`, not just a query constraint), clear rights, delete published content |

Implementation notes:

- `access/roles.ts` holds the predicates; `Access` and `FieldAccess` are two
  different signatures in Payload 3.94.2 — do not reuse one for the other.
- A query constraint on `update` hides the Publish button for the editor but
  does **not** stop an API `PATCH { "_status": "published" }`; the
  `beforeChange` hook throws `Forbidden` (403) — covered by `npm run test:cms`
  for collections and globals.
- Field-level access on an optional field drops a forbidden value silently; on
  create, a required field with a forbidden value returns 400. Assert stored
  values, not only status codes (`domaines.slug`, `jobs.applicationEmail`).
  `jobs.applicationEmail` is derived on every write by its `beforeChange` hook
  from `careersChannelEligibility` in `lib/content/conditioned.ts`: a submitted
  value is ignored and the stored address is always the F-113 one
  (`contact@hay2010.ma` while the channel is closed).
- Anonymous `GET /api/users` and any anonymous write answer 403. Anonymous
  content reads only return published documents.
- Staff sign-in is Better Auth, not Payload's local strategy: accounts are
  pre-provisioned in `users` by the developer; Google, LinkedIn and Facebook
  identities link only to an existing e-mail-verified staff row; sign-up is
  disabled for e-mail/password and every provider. See "Staff authentication"
  below.
- The seed and the admin write through the same hooks; `overrideAccess: true`
  is only used by the seed/operator provisioning (no authenticated user).
- **ADR-0003 carve-out:** `client-logos` is the one collection where `owner`
  may permanently delete, and it carries no **Preuve documentaire** / Loi 17-97
  workflow. Do not "fix" either: both are deliberate (see
  [`docs/adr/0003-operational-client-logos-without-cms-evidence-gate.md`](../adr/0003-operational-client-logos-without-cms-evidence-gate.md)).

### Staff authentication (Better Auth)

The back office uses Better Auth (`better-auth` 1.7.31) through
`@delmaredigital/payload-better-auth` 0.15.1. Payload's local auth is off on
`users`; the adapter stores Better Auth's `sessions`, `accounts` and
`verifications` as Payload collections and resolves every Payload request with
`betterAuthStrategy()`, so `req.user.role` / `req.user.active` keep feeding the
same predicates in `access/roles.ts`.

- **Pre-provisioned staff only.** The developer creates the `users` row with the
  e-mail address of the employee's Google, LinkedIn or Facebook account. The
  first social sign-in with that e-mail links the provider account (the local
  row must have `emailVerified: true`, the default for developer-created
  accounts). E-mail/password stays available for accounts that hold a
  `credential` row (seed accounts, the operator CLI, or a developer-supplied
  `password` on create/PATCH in `POST/PATCH /api/users`).
- **No self-registration.** `emailAndPassword.disableSignUp` plus
  `disableSignUp`/`disableImplicitSignUp` on each provider and
  `user.validateUserInfo` / `user.create.before` reject every new-user path.
  `/api/auth/sign-up/email` answers 400 (`EMAIL_PASSWORD_SIGN_UP_DISABLED`);
  an unknown OAuth identity is refused at the callback. Roles and `active`
  remain developer-only fields; the virtual `password` is write-only and
  developer-only.
- **Sign-in methods.** `lib/auth/config.ts` registers the providers whose
  credential pair is present (`GOOGLE_*`, `LINKEDIN_*`, `FACEBOOK_*`) and keeps
  e-mail/password. The French login view (`components/admin/auth/`) renders the
  configured provider buttons and shows "Dernière connexion : …" from Better
  Auth's `lastLoginMethod()` cookie (`better-auth.last_used_login_method`,
  30 days, readable by the page, method id only).
- **Sessions.** Absolute eight hours (`session.expiresIn = 28800`,
  `disableSessionRefresh: true`), `useSecureCookies: true`, `SameSite=Lax`,
  `HttpOnly`: the cookie is `__Secure-better-auth.session_token` with
  `Max-Age=28800`. `betterAuthStrategy()` reads it on Payload REST/GraphQL and
  the admin. Deactivation deletes every session of the account in the Payload
  `afterChange` hook; deletion clears sessions and linked accounts in
  `beforeDelete`.
- **Lockout (#109 parity).** Better Auth's per-IP rate limiter is disabled
  (Cloudflare fronts the back office; see ADR-0006/AUTH-4). A Better Auth
  `before`/`after` hook pair on `/sign-in/email` counts failed password
  attempts on the `users` row: the fifth failure sets `lockUntil` ten minutes
  ahead; while locked, even the correct password gets 401 with the French
  locked message. A successful login resets both columns. A developer lifts a
  lock with `POST /api/users/unlock` (`{ "email": "…" }`, developer session).
  A deactivated account is refused 403 before the password is checked.
- **Redirect URIs.** Register
  `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/{google|linkedin|facebook}` at
  each provider. The OAuth callbacks live under `/api/auth/*`, outside the
  Cloudflare Access-protected `/admin` path; the browser returns to
  `/admin/login`, whose session check and role gate then send staff to
  `/admin`.
- **Provisioning.** Local: `npm run seed` creates the three `.test` accounts
  and their credentials. Any environment: `npm run auth:create-user` with
  `STAFF_EMAIL`, `STAFF_NAME`, `STAFF_ROLE` and optional
  `STAFF_INITIAL_PASSWORD` (12–128 characters) creates or repairs one account
  without printing the password. The virtual `password` field on the Users REST
  endpoint does the same for a signed-in developer.

---

## 8. The seed (#30)

`scripts/seed.ts` imports the fixture corpus of `content/fixtures/site.ts`
with the launch gate state of `content/fixtures/scenarios/p1.ts`:

- the three seed accounts (`lib/payload/seed-accounts.ts`) with their Better
  Auth e-mail/password credentials;
- two **test-only** media records — one rights-pending, one cleared — used by
  the verification suite to prove the rights gate and the revocation behaviour.
  The launch corpus has no photography (`content/fixtures/site.ts` `media: []`)
  and the seeded pages never reference these files;
- the six published page globals (Accueil, À propos, Domaines index,
  Réalisations, Contact, Carrières) with the decided French copy imported from
  the fixture corpus module;
- the six domain records, all published from the owner's 2026-12-27 editorial
  decision (`electricite-reseaux`, `eclairage`, `energies-renouvelables`,
  `fourniture-integration-solutions-techniques`, `froid-climatisation`,
  `maintenance-renovation`);
- the three job openings as drafts (no opening is confirmed at launch, matching
  the fixture `p1` scenario);
- nothing invented: no lorem ipsum, no gated claim, no founding year, no phone.

The seed is idempotent: it skips an existing account/media/global/collection
record (by email, filename, global presence and unique slug), so re-running it
in development never duplicates or overwrites an owner edit. `npm run test:cms`
runs it twice and asserts the second run is a no-op.

---

## 9. Media rights gate (content model §7)

Three layers, all implemented in #29 and extended by #30 to the new content
types:

1. `media.beforeChange` (`validateMediaRights`): a record cannot be saved as
   `cleared` without a `rightsReference`; identifiable people require
   `releaseStatus: cleared`; client marks require **both** `clientPermission`
   and `trademarkPermission`.
2. Every publishing type runs `publishedMediaRightsHook` on its upload fields —
   `homepage.hero.image`, `seo.ogImage` on every page global,
   `projects.cover`, `projects.gallery.*.image`, `communiques.cover`. Publishing
   a document whose upload is not cleared is rejected with a validation error
   on the field. The hook merges `originalDoc` + `data` because an update is a
   delta and an upload relation arrives as an id (the naive `data.cover` check
   silently publishes uncleared media — verified in #29 research).
3. The content adapter (`lib/content/providers/cms.ts`) evaluates every fetched
   row through `evaluatePayloadMediaRights` and only returns cleared media
   (with `disableErrors: true` so missing rows return `null`, while genuine
   database read errors propagate per ADR-0008), and anonymous media reads are
   filtered to `rightsStatus: cleared`.

The image-rights verdict is expressed once as the shared decision:
`lib/content/media-rights.ts` keeps `mediaRightsCleared` as its only predicate
and enforces all four **Droits sur l'image** requirements (including
**Preuve documentaire** via `permissionReference`), exporting
`mediaEligibility(rights)` beside it — which delegates to that predicate and
returns the module's `Eligibility` type, the same type §4.2's project
requirements use (ADR-0005). `lib/payload/media-eligibility.ts` owns the
unified Payload-row normalisation (`evaluatePayloadMediaRights`), delegates
visibility to `mediaEligibility`, and projects unmet requirements onto the
save-time `ValidationError` problems. Both the Payload hooks
(`lib/payload/media-rights.ts`) and the CMS content adapter
(`lib/content/providers/cms.ts`) consume `evaluatePayloadMediaRights`, so the
admin, the publish gate and the rendered site share one mapping and one verdict
without duplicating Payload-row rules. **Droits sur l'image** stays a separate
module outside the Publication decision (ADR-0008).
`seo.ogImage` is still validated by the publish gate though nothing
renders it: that discrepancy is recorded as out of scope (§13), not resolved
here.

Revocation: `media.afterChange` invalidates the whole frontend layout
(`revalidatePath("/", "layout")`) so an image that loses its rights disappears
from every page that references it, without a rebuild. `npm run test:cms`
attaches a cleared image, publishes the page, revokes the rights and asserts the
image is gone from the rendered page while the page still renders.

Owner vs developer: the owner may set `rightsStatus` only on a `company-owned`
image with `peoplePresent: false` and `clientMarks: false`; every rights-evidence
field is developer-only.

### Object storage

- Production: `S3_BUCKET` set ⇒ `@payloadcms/storage-s3` with `region: auto`,
  `forcePathStyle: true`, uploads to `S3_ENDPOINT`, public URLs generated from
  `S3_PUBLIC_URL`, `disablePayloadAccessControl: true` (R2 buckets are private;
  the custom domain is the public origin).
- Logo client uploads (#69) use the same plugin with their own `client-logos`
  key prefix (`client-logos/<filename>`), `disablePayloadAccessControl: true`
  and the public CDN URL; the local-disk fallback is the `./media` directory
  too.
- Dev/CI: `S3_BUCKET` unset ⇒ Payload local disk under `./media` (gitignored).
  `npm run test:cms` keeps the local-disk fallback for the fixture/CMS parity
  phase, then points the CMS server at a **loopback in-memory S3 server**
  (`scripts/s3-test-server.mjs`, port `5531`) and runs the same real
  `@payloadcms/storage-s3` adapter over its wire API. The round trip asserted
  there is the production one: original plus every configured size
  (`thumbnail 400`, `card 800`, `hero 1920`, `og 1200×630`) is written, and a
  withdrawal/delete removes every key. The server is loopback-only and exists
  only for the test process; no application code imports it.
- Real R2 **was** proven in the deployed stack on 2026-12-02: an upload created
  the original and every generated size under `hay2010`, the public custom-domain
  URL rendered on a published page, and a withdrawal removed every key while
  the record kept its evidence. `external-steps.md` §4 records the exact keys
  and the two residual gaps (the production credential is a temporary bridge,
  and the edge cache can still serve a URL fetched before withdrawal until its
  TTL expires). The local S3 server proves the adapter and hooks, not
  Cloudflare's bucket.
- **Media never passes through `next/image`.** `next.config.ts` keeps both image
  allow lists empty, and the hero renders the stored 1920 px derivative with
  `unoptimized` (ADR-0004): the optimizer would persist a derived copy under
  `.next/cache/images` that survives the object's deletion and that no hook can
  evict. The public origin is still the build-time constant in
  `lib/payload/media-host.ts` (it cannot be read from `S3_PUBLIC_URL`, because
  the Dockerfile scrubs every `S3_*` before `npm run build`), pinned so the
  operator template, the runtime origin and the docs cannot drift apart.
- **Withdrawing an image deletes its objects.** `rightsStatus: revoked` purges
  the original and every generated size (`purgeOnRevoke`, a `beforeChange` hook),
  because `disablePayloadAccessControl: true` leaves no Payload route able to
  gate the bytes. Deleting the record purges them through the plugin's own
  `afterDelete`. Removing an image from a page does not: the record and its file
  stay in the library.
- **Uploads are sanitised and bounded before Payload decodes them.**
  `media.beforeOperation` rejects anything over 20 MB and re-encodes
  JPEG/PNG/WebP through `sharp` to drop EXIF — a phone photograph's GPS
  coordinates must not reach a public bucket. `beforeOperation` runs ahead of
  Payload's `generateFileData`, so the sanitised buffer is what the core reads
  for dimensions and every derivative, and the original stored object is the
  stripped one. Payload 3.94 has no upload-size option, so the ceiling is a
  hook, not collection config.

---

## 10. Revalidation (publish without a rebuild)

`lib/payload/revalidate.ts` is called from the `afterChange`/`afterDelete` hooks
of every global and collection:

- `revalidatePath` for the affected route(s), `/sitemap.xml`, and
  `revalidatePath("/", "layout")` for any gate-/media-affecting change (the
  header/footer render the published set on every page, so a publish/unpublish
  moves the navigation everywhere; the site is small and content changes are a
  few per quarter — content model §8.4);
- `revalidateTag(tag, "max")` with the Next 16 two-argument signature for the
  documented content tags (`homepage`, `page:entreprise`, `domains`, `jobs`,
  `media`, `clientLogos`, …);
- the helper swallows the "no Next request store" case: the seed runs through
  `payload run` (outside Next), where `revalidatePath` throws; a seed does not
  need cache invalidation and a write must not fail because of it.

`npm run test:cms` proves the observable effect on the production server: an
owner PATCH of page copy is followed by a GET of the page (no rebuild) that
contains the new copy; an unpublish makes the route answer 404; a media
revocation removes a published image; publishing a job makes it appear on
`/carrieres`.

Draft preview (signed preview URLs, Next draft mode) is **not** implemented at
P1; it stays a #34 handover note and outside the Publication decision
(ADR-0008): the admin edits drafts and public pages read only the **Published
revision**.

---

## 11. Publication decision and gate resolution in CMS mode

**The contract —
[ADR-0008](../adr/0008-one-publication-decision-owns-public-presence.md),
#164.** One **pure publication-decision module** owns public presence for
Rubriques (including Pages utilitaires), Domaines d'activité, Réalisations,
Actualités and offres d'emploi. It does not import Next.js, Payload, React, the
content seam or a content adapter and performs no I/O. Its inputs are a
**semantic subject** (rubrique key incl. Page utilitaire, Domaine d'activité
slug, Réalisation slug, Actualité slug or offre d'emploi identifier — never a
URL, hostname or query string; the route layer maps a pathname to it), the
family **policy** (code-owned conditions, state conditions, record conditions,
stable blocker codes and admin-facing messages), an optional **publication state
snapshot** and an optional **explicit date** (the production caller passes the
current date at call time; tests always pass a date; the module reads no
clock). The content adapter supplies the snapshot facts — a
Published revision exists, the required page document exists, record conditions
such as `openingStatus` and `closingAt`, and whether a published family member
exists for the first-Réalisation rule — and the module evaluates them; it never
fetches. Only the fixture adapter may pass a scenario policy; the production
policy is the fixed default.

A full evaluation returns **public** when no blocker remains, otherwise **not
public** with every unmet condition it can name: a stable blocker code and
admin-facing message, ordered code-owned gate, Published revision, required page
document, then record-specific conditions, and only for blockers the inputs
prove. A supplied snapshot that omits a fact an applicable state condition
needs yields state required unless another proven input blocks; an absent field
never fabricates a blocker (`closingAt` absent means no closing date, so met).
A rules-only evaluation (no state) returns not public with its blockers
when the policy already closes the subject, and **state required** when no code
rule closes it but publication state is still needed. It never returns public or
not public from missing state; a caller treats state required as "continue to
the state-aware guard", never as a 200.

**The proxy stays database-free.** It maps the pathname to a semantic subject
and runs the rules-only evaluation with the fixed production policy; it never
reads CMS publication state:

- P2/P3 rubrique routes and the two code-gated Domaine slugs → a code-owned
  condition closes them, so the rules-only result is not public → rewritten to
  the branded `/_not-found` document (404). An unknown domain slug is not a
  semantic subject: the route layer closes it to the same branded 404 without
  asking the decision or querying the database;
- P1 rubrique routes and known open domain slugs → state required unless a
  code-owned condition closes them; passed to the state-aware render guard;
- `/realisations/{slug}` → Réalisation subject; the first-published-Réalisation
  rule and the Published revision are state conditions, so rules-only returns
  state required and the state-aware guard answers 404 while no Réalisation is
  published (never a three-project threshold);
- `/blog` and its children → the rules-only decision for the Actualités
  rubrique. Only a `public` result redirects to `/actualites`; `not-public`
  and `state-required` keep the retired URL at 410. The proxy still reads no
  CMS publication state (the former content-seam lookup is gone);
- any other pathname → not a known route (router 404 or state-aware guard).

The CMS provider still has no project or communiqué read (#168 keeps the
documented project-import limitation): `readRealisationSnapshots()` returns
`{ candidates: [], hasPublishedCaseStudy: false }` and
`readActualiteSnapshots()` returns `[]` — no Published revision and no
published family member. The guarded Réalisation decision therefore stays 404
in CMS mode; the fixture scenarios prove the detail family opening at its first
published member. No fabricated project read is introduced by the
publication-decision migration. The CMS adapter returns raw unfiltered
`ContentLink`s and carries no decision logic: hidden-link filtering is owned by
the Publication reader (#203/#208). URL-only sitemap reads opt out with
`{ filterHiddenLinks: false }`; page reads keep the default filtering.

The render guard asks the same module with the state snapshot (the **Published
revision** for the gate and for the content read, the required page document,
record conditions and the explicit current date). A public decision reads the
Published revision; not public answers 404 through the render boundary. A failed
state read propagates: the page render answers 5xx, not 404, and the existing
safe error log writes one line with route, status and error class only — never a
message, stack, credential or personal data. A newer draft never replaces the
Published revision. Unknown, invalid and not-public subjects produce the same
public 404; blockers reach only staff.

**Trade-off, unchanged:** a P1 page or domain the owner unpublishes, or whose
only remaining blocker is a state condition, cannot be judged by the
database-free proxy. It answers 404 at the render boundary, whose body is Next's
client-hydrated not-found shell rather than the pre-rendered 404 page. The
status is correct. Revalidation (#30) makes the change visible immediately.
Making the body identical would need a database lookup in the proxy or a second
state-aware gate, both rejected by ADR-0008.

**Gate ownership and scope are unchanged.** Code-owned tier, Domaine and family
limits stay policy in code; the Administrateur's CMS publication remains the
content decision. This changes how public presence is decided and read, not
which gates exist, who owns them, or the current Phase 1 gate set; no gate is
opened or closed and ADR-0002's eventual Administrateur-owned gates are not
settled. Outside the module: Élément conditionné eligibility (ADR-0005),
**Droits sur l'image**, the CNDP channel gates, draft preview, the page-shaped
content read, route-registry cleanup and the literal route mirror,
write-invalidation cleanup, and upload admission, validation and media storage.

---

## 12. Verification

```bash
# the merge gate — database-free, fixture content source (6 scenarios)
rm -rf .next && npm run typecheck && npm run lint && TEST_HTTP_PORT=3130 npm test

# the CMS acceptance check — disposable Postgres, parity included
npm run test:cms
```

`npm run test:cms` (`scripts/test-cms.mjs`) uses container `hay2010-pg-30` on
port **5530**, the fixture server on **3129** and the CMS server on **3130**. It:

1. applies the committed migrations from empty, checks `migrate:status` and
   re-runs `migrate` (no-op);
2. seeds, then seeds again and asserts the second run is a no-op;
3. builds the fixture `p1` production app, serves it and captures the P1 route
   matrix (`scripts/parity.mjs`);
4. builds the CMS production app, serves it and captures the same matrix, then
   compares them — statuses, `<html lang>`, `<title>`, meta description, the
   heading sequence, normalised `<main>` text/links, header/footer links and the
   sitemap. Any difference fails the run, with a per-route diff;
5. starts a loopback in-memory S3 server (`scripts/s3-test-server.mjs`, port
   `5531`), points the CMS server's six `S3_*` variables at it, and runs
   `tests/cms/**` through Vitest — the suite writes real objects through the S3
   adapter, reads them back, and proves withdrawal/delete empties the bucket;
6. boots the CMS once with a deliberately weak `PAYLOAD_SECRET` on an ephemeral
   port and asserts it refuses to initialize: `/api/health` reports a
   configuration error, `/api/auth/sign-in/email` never answers successfully, and the
   server log carries the secret-free rule text (#109). The build in step 3 was
   made with no secret at all, which is the build-phase half of the contract;
7. removes the container, the uploads, the S3 objects, the servers and (on
   success) the builds.
   On failure it keeps `.next` (including `.next/parity/*.json`) for debugging.

ADR-0008 adds the pure publication-decision matrix (primary seam: every family,
condition and outcome with explicit dates and no database), the CMS
draft-over-published regression (publish, save a newer draft, public page still
200 with the Published revision; publish the draft, new revision public) and a
read-failure seam (5xx, not 404, one safe log line). They land with #166–#170;
existing HTTP acceptance remains the outer contract.

### Parity evidence (#30)

The parity phase asserts the launch state on the P1 route matrix: 19 routes —
14 published (homepage, À propos, domain index, the six published domains,
Réalisations, Contact, Carrières, both legal pages) and 5 gated (the two P2
rubriques, Actualités, the named-case-study route and an unknown route) — plus
the sitemap (14 URLs). The fixture and CMS documents are
normalised and compared field by field.

One route is the accepted state-required exception (#168, ADR-0008):
`/realisations/projet-non-publie` is closed by the production policy only
through its state conditions, so the database-free proxy defers it and the
state-aware render guard answers 404 with Next's client-hydrated not-found
shell. The fixture scenario policy closes the same path from rules and serves
the branded proxy 404. Parity therefore compares the status (404 in both) for
that route and the full document for every other route.

### `tests/cms/` assertions (HTTP unless noted)

| Assertion | Expected |
| --- | --- |
| `GET /admin`, `GET /admin/login` | 200, same origin, `lang="fr"`, French login title |
| login response `Set-Cookie` (#109, Better Auth) | `__Secure-better-auth.session_token` is `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=28800`; `better-auth.last_used_login_method=email` is set readable (30 days) |
| five failed logins, then the real password (#109) | 401 with the locked message; `login_attempts = 5`, `lock_until` ten minutes out; `POST /api/users/unlock` by the developer restores the login |
| authenticated dashboard (session cookie) | gate panel with P2/P3 reasons, code-owned constants panel |
| anonymous `GET /api/users`, any anonymous write | 403 |
| anonymous `GET /api/globals/homepage`, `/api/domaines`, `/api/media` | published corpus only (3 domains, cleared media only) |
| anonymous `GET /api/jobs` | empty at launch (every opening is a draft) |
| seeded P1 pages | 200 with the fixture copy (Accueil, À propos, domain index + 3 domains, Réalisations, Contact, Carrières, legal) |
| gated routes | 404 in both providers (2 domains, 2 P2 rubriques, Actualités, case-study family) |
| legal pages | 200, identity code-owned; no CMS global exists |
| owner edit page copy / domaine prestations → GET | new copy without a rebuild (revalidation) |
| owner sets / clears page `seo.title` (#42) | browser, OG, Twitter and JSON-LD titles follow the phrase; heading, description and canonical stay unchanged |
| owner unpublish → GET, then republish | 404, then 200; record kept |
| owner publish/close a job | appears/disappears on `/carrières` without a rebuild |
| owner delete a domain/media | 403 (developer delete works) |
| editor publish (collection + global) | 403; editor draft edit 200 |
| code-owned fields (`domaines.slug`, `jobs.applicationEmail`) | `domaines.slug` owner write dropped/rejected; `jobs.applicationEmail` ignored and replaced by the derived F-113 address |
| owner creates a domain | 403 (structural change is developer-only) |
| unknown global field (`navLabel`, `legalIdentity`, `agrementLive`) | ignored (not modelled) |
| publish a page with a rights-pending image | 400 on the upload field |
| owner clears restricted media | refused; stored status unchanged |
| developer clears rights, owner publishes, then revokes | image renders, then disappears (revalidation) |
| publish a code-gated domain | CMS write succeeds, public route/index/sitemap stay closed |
| publish the `actualites` global | route stays 404 (the code-owned Actualités family gate in the Publication decision is closed) |
| publish a communiqué without `legalReviewed` | 400; with review 200, route still 404 |
| publish a named case study without permissions | 400; with permissions 200, detail route still 404 |
| owner/developer admin `/admin/collections/client-logos` | 200 with the French label; editor → 404 (no access) |
| owner uploads a PNG/WebP/SVG Logo client | 201; anonymous `/api/client-logos` returns it; `/` renders the band immediately |
| JPG (or any non-allowed MIME) Logo client upload | 400 `path: "file"` with the localized format message; a JPG renamed `.png` is refused by its magic bytes too |
| Logo client over 500 KB | 400 `path: "file"` with the limit in French (default) or English (`Accept-Language: en`); exactly 512,000 bytes is accepted |
| unsafe SVG Logo client (`<script>`, `on*`, `<foreignObject>`, `javascript:`) | 400 with the localized SVG security message, `path: "file"` |
| replace a Logo client file with an invalid or oversized one | 400 and the stored file (filename, URL, bytes) is unchanged; a valid replacement still applies |
| owner renames/replaces/toggles a Logo client | `/` shows the new `alt`, the new file and hides the inactive mark without a rebuild |
| owner reorders via `/api/reorder` | anonymous list and `/` follow the new `_order`; editor reorder → 403 |
| owner/developer delete a Logo client | 200; removing the last active mark hides the band again |
| upload an EXIF-bearing JPEG through `/api/media` | 201; the bucket holds the original and every size; the original bytes are rotated, EXIF-free and the returned URL is the absolute public origin |
| withdraw media (`rightsStatus: revoked`) | 200; every object of the upload is gone, the public URL 404s, the record survives with its rights reference |
| delete a media record | 200; every object is gone and `GET /api/media/:id` answers 404 |
| detach an image from a page | the object stays in the bucket (the upload may serve another page) |
| withdraw with a failing bucket delete | the save fails and the record stays `cleared`, so it can never claim a withdrawal over public bytes |

Non-HTTP checks (`tests/cms/schema.test.ts`): no `localization` config at P1; the
committed migration creates every table (including `client_logos` with
`_objectkey` and `_order`) and keeps `_objectkey`; the code-owned content map
matches the rubrique registry (tiers/labels); the seed imports the fixture
corpus modules and uses no raw SQL. Plus the pure object-storage unit checks
(`storage-config.test.ts`) and the live lifecycle checks
(`media-storage.test.ts`, backed by the loopback S3 server).

---

## 13. Known limitations (#30)

- Postgres 17 and real R2 upload/delete are verified in the deployed stack, not
  locally: 16-alpine and the loopback S3 server are the local seams, and the
  dated deployed observations are in `docs/ops/external-steps.md` §4.
- Withdrawal removes the objects from the bucket, but Cloudflare's default
  static-asset cache can still serve a URL that was fetched before the
  withdrawal (`max-age=14400` observed on 2026-12-02). A **Bypass cache** rule
  for `media.hay2010.eguidar.com` is the safe replacement for the proposed
  1-year rule and remains an operator step (`external-steps.md` §4); automatic
  purge needs a zone-scoped cache-purge token.
- Draft preview and signed preview URLs are not implemented (handover note for
  #34); the admin edits drafts, it does not render them publicly.
- The owner-unpublished P1 route returns Next's client-hydrated not-found shell
  (status 404; see §11 trade-off).
- `seo.title` is stored and mapped to `PageDocument.metadataTitle`; when the
  owner fills it, the P1 rubrique page's browser, share-card and JSON-LD titles
  change while its heading does not (#42). `seo.ogImage` is stored and validated
  by the publish gate but never rendered: the discrepancy is recorded as out of
  scope for the conditioned-element work (#99), not resolved here.
- The admin has no in-app 2FA (Cloudflare Access is the second factor, ADR-0006)
  and no in-app IP rate limiting: per-account lockout is enforced by Better Auth
  hooks, volumetric limiting belongs at the Cloudflare edge (#31). No email
  adapter is configured, so there is no self-service password reset: a
  developer updates the credential (`npm run auth:create-user` or the virtual
  `password` field on `PATCH /api/users/:id`). #34 documents account ownership.
- `homepage.referencesTeaser.featuredProjects` is not modelled: no project is
  published at P1 and the teaser always renders the “Références sur demande”
  fallback, matching ticket #24.
- The mediatheque global (content model §5.1) is not modelled at P1: there is
  no route and no approved photo, so nothing could render it.
