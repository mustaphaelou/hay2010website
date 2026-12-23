# Espace client — security and acceptance evidence (2026-12-23)

**Date:** 2026-12-23 (Africa/Casablanca).
**Tickets:** [#186](https://github.com/mustaphaelou/hay2010website/issues/186) under spec
[#179](https://github.com/mustaphaelou/hay2010website/issues/179); builds on the merged
#182–#185 work (last integration merge `3643141`, "Merge #185: Odoo ClientPortalSource adapter").
The two-axis review fixes are on branch `ticket/review-fix-espace-client-odoo`
(worktree `.worktrees/review-fix-179`, base `integ/espace-client-odoo-179` at
`ac0ca3a`) — see §2.2 for the re-run evidence.
**Original #186 run branch:** `ticket/186-enable-espace-client` (worktree `.worktrees/ticket-186`).
**Record type:** dated evidence of the checks that actually ran in the repository, plus
an explicit list of what could not run here and remains a manual pre-enablement gate.

> This note proves the **repository software path** against fixtures, a loopback
> Odoo JSON-2 fake and the disposable Postgres CMS stack. It does **not** prove a
> real Odoo instance, a CNDP filing/confirmation, a Cloudflare rule or a production
> deployment. No real client identity, credential or document was used.

## 1. What changed and what it is meant to guarantee

- **Runtime / deploy wiring (#186):** `docker-compose.yml` passes
  `CLIENT_PORTAL_SOURCE` (default `disabled`), `CLIENT_AUTH_SECRET`, `ODOO_URL`,
  `ODOO_DATABASE` and `ODOO_API_KEY` to `web` and `migrator`; `.env.example`
  documents them with empty values and the `disabled` default; the Docker build
  scrubs them; `scripts/verify-compose.mjs` and `tests/architecture.test.ts` pin
  the default, pass-through and secret-free template. Runtime validation in
  `lib/runtime-config.ts` is unchanged in contract: `odoo` is allowed in staging
  and production with a complete validated connection; `disabled` and a
  missing/invalid Odoo connection (portal-local issues) answer 404 with no
  client cookie and no public link while the public site keeps serving; an
  unknown `CLIENT_PORTAL_SOURCE`, `fixture` in production, or a missing/weak/
  reused `CLIENT_AUTH_SECRET` when enabled invalidates Runtime Config globally
  (portal page renders fail closed through the 500 app error boundary with no
  portal content/cookie, portal/auth APIs answer 404, the public site answers
  500 and `/api/health` reports 503 `checks.config=error`). There is no fixture
  fallback.
- **Odoo exact-ID re-authorisation (review fix):** `lib/client-portal/providers/odoo.ts`
  checks each returned dossier row's `organisation_ref` and exact `id` against
  the requested numeric ID in `getDossier`, `listSharedDocuments` and
  `openSharedDocument`. A well-formed different ID is treated as not found
  (`null`); a malformed returned ID/payload throws `ClientPortalUnavailableError`.
  The loopback fake exposes `/__test/misreport-next-dossier-id` and the
  regression tests prove dossier detail, document list, download and the
  production HTTP route answer 404/null with no document/attachment RPC or
  portal content leak when the upstream returns a different ID.
- **Privacy and cookies (#186, updated for review):** code-owned
  `lib/legal/politique-de-confidentialite.ts` adds the **Espace client**
  processing subsection (data, purpose, art. 4-b basis, retention, recipients,
  Odoo as system of record, no dossier/document copy, invite-only, no
  analytics/tracker) and the two strictly necessary Better Auth cookies —
  `__Secure-hay2010-client.session_token` (HAY2010 (Better Auth), Espace client
  session, HttpOnly/Secure/SameSite=Lax, 8 h) and
  `hay2010-client.last_used_login_method` (HAY2010 (Better Auth), display-only
  last sign-in method, 30 days) — with a retention-table row and
  `LAST_REVIEWED=2026-12-23`. §2.6 also discloses the stored session identifier,
  **IP address, user agent and expiry dates** (`client_sessions`), and the
  **OAuth access/refresh/ID tokens of linked social accounts**
  (`client_accounts`) with purpose (session security; maintaining the social
  sign-in link, not third-party access) and retention (deleted on sign-out or
  revocation; deleted with the account at the end of the relationship). Legal
  decision docs, the CNDP plan's activation gate and the dated
  [privacy review](../../legal/2026-12-23-espace-client-privacy-review.md)
  record the same; no analytics, tracker or invented CNDP reference is added.
- **Ops / handover / security docs (#186 + review fix):** runbook env table and
  Espace client procedure (provisioning via the real **Espace client** admin
  group, CLI / developer-only credential reset, revocation, unlock); handover
  README and editor guide; external steps for Odoo setup, real-Odoo staging
  checklist, privacy/CNDP confirmation and the Cloudflare `/api/client-auth/*`
  rate-limit rule; security program scope/threat note; ASVS checklist §3.9;
  `docs/build/verification.md` updated for the runtime phases and files. Claims
  about global runtime-config failure are aligned with the proven 500 error
  boundary / 404 APIs / health 503 behaviour.
- **Acceptance tests (#186 + review fix):** the existing #185
  `espace-client-odoo` HTTP suite and the disabled-default suite keep their
  assertions; #186 adds (a) the enabled Odoo-source portal is absent from
  public navigation/footer (`/`, `/contact`, `/mentions-legales`) and its
  sign-in page renders with `no-store`/`noindex` and no registration path,
  (b) public sign-up is refused (403, no cookie) and an uninvited e-mail is
  refused at password sign-in (generic 401, no client cookie, no address
  echoed), (c) HTTP boots with an unknown `CLIENT_PORTAL_SOURCE` and with
  `fixture` in production fail closed: Runtime Config is invalid, a portal page
  render answers **500** through the app error boundary with no portal
  content/cookie, the portal and client-auth APIs answer 404 with no cookie,
  the homepage answers 500 and links no portal, and `/api/health` returns 503
  with `checks.config=error`. Review fixes add the Odoo returned-ID mismatch
  regression (9 HTTP Odoo tests, 18 provider tests), exact legal-copy
  assertions (25 legal HTTP tests), and deduplicated test helpers, fake
  fixture content and fake spawn logic.

## 2. Commands that ran and their results

### 2.1 Original #186 verification run (2026-12-23, branch `ticket/186-enable-espace-client`)

The HTTP build was the hermetic production build (`next build`, removed
`.next`, hostile runtime environment); no dev server was used.

| Command | Result |
|---|---|
| `npm run typecheck` | **PASS** — exit 0, `tsc --noEmit` with no diagnostics. |
| `npm run lint` | **PASS** — exit 0, ESLint clean. |
| `npx vitest run tests/runtime-config.test.ts tests/client-auth-config.test.ts tests/client-portal-fixture.test.ts tests/client-portal-odoo.test.ts tests/client-portal-access.test.ts` | **PASS** — 5 files, **129 tests passed** (before the review-fix regression additions). |
| `TEST_HTTP_PORT=3186 npm test` | **PASS** — exit 0. One production build served all **12 scenarios** from one build; p1 included `tests/http/espace-client-disabled.test.ts` and `tests/http/legal.test.ts`; fixture phase 1 passed; Odoo phase 8 passed; missing `ODOO_API_KEY` boot passed (404, no cookie, no link); `unknown` source and `fixture`-in-production boots passed the fail-closed checks. |
| `npm run check:docs` | **PASS** — 11 documentation-integrity tests passed. |
| `npx vitest run tests/architecture.test.ts` | **PASS** — 150 architecture guards passed. |
| `npm run verify:compose` | **PASS** — "Compose verification passed." (default `CLIENT_PORTAL_SOURCE=disabled`, pass-through verified; `--live` not run). |
| `OPS_CHECK_PORT=3286 npm run check:ops` | **PASS** — 21/21 checks passed (DB-reachable check skipped without `OPS_DATABASE_URL`). |
| `while ! mkdir /tmp/hay2010-cms.lock 2>/dev/null; do sleep 5; done; trap 'rmdir /tmp/hay2010-cms.lock' EXIT; npm run test:cms` | **PASS** — "CMS verification passed — parity, HTTP suite, disposable container and uploads removed". Real PostgreSQL + Payload + Better Auth: `tests/cms` 5 files / 101 tests passed; `tests/cms/client-auth.test.ts` 4 tests passed. |

### 2.2 Review-fix verification run (2026-12-23, branch `ticket/review-fix-espace-client-odoo`)

All commands ran from `.worktrees/review-fix-179` on the branch based on
`integ/espace-client-odoo-179` (`ac0ca3a`; the integration tip was merged and
was already up to date). The review report is the main checkout's
`.worktrees/review-179.md` (outside this repository tree; not packaged with
the site).

| Command | Result |
|---|---|
| `npx vitest run tests/client-portal-odoo.test.ts` (red before fix, green after) | **FAIL (red) → PASS (green)** — before the provider fix, the new exact-ID regression returned a dossier with `id: "1101"` for requested `101`; after the fix **18 tests passed**, including returned-ID mismatch for `getDossier`/`listSharedDocuments`/`openSharedDocument` and malformed returned ID as unavailable. |
| `npx vitest run tests/client-portal-odoo.test.ts tests/runtime-config.test.ts tests/client-auth-config.test.ts tests/client-portal-fixture.test.ts tests/client-portal-access.test.ts` | **PASS** — 5 files, **131 tests passed**. |
| `npm run typecheck` | **PASS** — exit 0. |
| `npm run lint` | **PASS** — exit 0, ESLint clean. |
| `TEST_HTTP_PORT=3186 npm test` | **PASS** — exit 0, one production build served all **12 scenarios** (`p1`, `p2`, `p3`, `p1-gates-closed`, `p1-recrutement`, `p1-hero-image`, `p1-portfolio`, `p1-realisations-one`, `p1-realisations-same-domaine`, `p1-realisations-media`, `p1-chantiers-en-cours`, `p1-chantiers-mixte`), each 0 failures (789–824 passed, 15–50 skipped by scenario); dedicated phases: fixture **1 passed**; Odoo **9 passed** (including the mismatched-dossier-ID 404 test); missing `ODOO_API_KEY` boot passed; `unknown` and `fixture`-in-production boots passed the tightened assertions (portal pages HTTP **500** with no portal content/cookie, portal/auth APIs **404**, homepage **500**, `/api/health` **503** `checks.config=error`). |
| `npm run check:docs` | **PASS** — 11 documentation-integrity tests passed. |
| `npx vitest run tests/architecture.test.ts` | **PASS** — 150 architecture guards passed. |
| `npm run test:cms` | **SKIPPED** — no CMS/auth schema or CMS-tested code changed in this review fix (privacy copy/legal docs, Odoo provider adapter, tests/scripts and documentation only); the #186 real-Postgres CMS pass above is unchanged. |

The runtime boots for `unknown` and `fixture`-in-production deliberately show
that these values **invalidate Runtime Config outright** (ADR-0011): a portal
page render answers **HTTP 500 through the app error boundary** (no portal
content or client cookie), portal/client-auth APIs are cut off at the proxy
with **404**, the homepage answers **500**, and `/api/health` returns **503**
with `checks.config=error`. Missing/invalid Odoo connection values remain
portal-local and answer **404** without taking the public site down; a missing
`ODOO_API_KEY` boot also proves no cookie and no public link.

## 3. What was not run / manual external gates (not claimed)

| Item | Status | Where it is tracked |
|---|---|---|
| **Real Odoo 19+/20 staging verification** — portal module installed, read-only bot user + API key, ACL read-only on `hay2010.dossier`, `hay2010.document`, `ir.attachment` (write denied), server-side-only URL, dossiers across kinds ordered by `updatedAt`, only shared/non-revoked documents, exact bytes with size check, 404/503 semantics, no Odoo URL/API key/DB/attachment id/unshared file leak | **NOT EXECUTED** — no Odoo instance or bot credentials are available in this environment. Verified only against the loopback JSON-2 fake in `scripts/odoo-test-server.mjs`. | [`docs/adr/0011-espace-client.md`](../../adr/0011-espace-client.md) §Verification status; [`docs/ops/external-steps.md`](../../ops/external-steps.md) §7.2 (checklist). |
| **HAY2010 / counsel / CNDP confirmation** of the Espace client processing, legal basis, retention, recipients and filing route | **NOT OBTAINED** — the 2026-12-23 review is repository-side only. No receipt, authorization, approval or confirmation number exists or is published. | [privacy review](../../legal/2026-12-23-espace-client-privacy-review.md); [`cndp-filings-launch-compliance.md`](../../legal/cndp-filings-launch-compliance.md) §2.4. |
| **Cloudflare rate-limit rule for `/api/client-auth/*`** (POST sign-in + social callbacks) | **NOT CONFIGURED/VERIFIED** — dashboard-only; repository asserts Better Auth `rateLimit` stays disabled and there is no app-level in-memory limiter. Guidance is in external-steps. | [`docs/ops/external-steps.md`](../../ops/external-steps.md) §7.4; `tests/client-auth-config.test.ts`. |
| **Production enablement** (`CLIENT_PORTAL_SOURCE=odoo` in Coolify, redeploy, real client identities) | **NOT DONE** — production default remains `disabled`; no real client data collected. | [`docs/ops/runbook.md`](../../ops/runbook.md) §3; `docs/legal/cndp-filings-launch-compliance.md` §2.4. |
| **Real OAuth provider callbacks for clients** with the registered `/api/client-auth/callback/*` URLs | **NOT EXECUTED** — configuration/refusal rules are tested in-process and at HTTP for password/sign-up; a real provider round-trip remains on staging. | `tests/client-auth-config.test.ts`; `external-steps.md` §7.1–§7.2. |
| **Deployed publication of the updated privacy policy** | **NOT OBSERVED** — proved in the production build served locally by `npm test`; staging/production deploy is an operator step. | runbook §4; `external-steps.md` §2. |
| **Automated end-of-relationship purge job** | **DOES NOT EXIST** — account deletion is an operator action; the policy states deletion at the end of the relationship and the runbook/external checklist assign the manual check. | privacy review; `external-steps.md` §7.3. |

## 4. Related records

- [Espace client ADR](../../adr/0011-espace-client.md)
- [Privacy review record](../../legal/2026-12-23-espace-client-privacy-review.md)
- [CNDP filings and launch compliance](../../legal/cndp-filings-launch-compliance.md)
- [ASVS checklist](../asvs-checklist.md) §3.9
- [Security program](../security-program.md) §4.5
- [Runbook](../../ops/runbook.md) §3
- [External steps](../../ops/external-steps.md) §7
