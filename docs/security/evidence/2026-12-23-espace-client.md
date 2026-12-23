# Espace client — security and acceptance evidence (2026-12-23)

**Date:** 2026-12-23 (Africa/Casablanca).
**Tickets:** [#186](https://github.com/mustaphaelou/hay2010website/issues/186) under spec
[#179](https://github.com/mustaphaelou/hay2010website/issues/179); builds on the merged
#182–#185 work (last integration merge `3643141`, "Merge #185: Odoo ClientPortalSource adapter").
**Branch:** `ticket/186-enable-espace-client` (worktree `.worktrees/ticket-186`).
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
  `lib/runtime-config.ts` is unchanged from #185: `odoo` is allowed in staging
  and production with a complete validated connection; unknown, partial,
  `fixture`-in-production and unsafe header values fail closed without fixture
  fallback.
- **Privacy and cookies (#186):** code-owned `lib/legal/politique-de-confidentialite.ts`
  adds the **Espace client** processing subsection (data, purpose, art. 4-b
  basis, retention, recipients, Odoo as system of record, no dossier/document
  copy, invite-only, no analytics/tracker) and the two strictly necessary
  Better Auth cookies — `__Secure-hay2010-client.session_token` (HAY2010
  (Better Auth), Espace client session, HttpOnly/Secure/SameSite=Lax, 8 h) and
  `hay2010-client.last_used_login_method` (HAY2010 (Better Auth), display-only
  last sign-in method, 30 days) — with a retention-table row and
  `LAST_REVIEWED=2026-12-23`. Legal decision docs, the CNDP plan's activation
  gate and the dated [privacy review](../../legal/2026-12-23-espace-client-privacy-review.md)
  record the same; no analytics, tracker or invented CNDP reference is added.
- **Ops / handover / security docs (#186):** runbook env table and Espace client
  procedure (provisioning via the real **Espace client** admin group, CLI /
  developer-only credential reset, revocation, unlock); handover README and
  editor guide; external steps for Odoo setup, real-Odoo staging checklist,
  privacy/CNDP confirmation and the Cloudflare `/api/client-auth/*` rate-limit
  rule; security program scope/threat note; ASVS checklist §3.9.
- **Acceptance tests (#186):** the existing #185 `espace-client-odoo` HTTP
  suite and the disabled-default suite keep their assertions; #186 adds (a) the
  enabled Odoo-source portal is absent from public navigation/footer
  (`/`, `/contact`, `/mentions-legales`) and its sign-in page renders with
  `no-store`/`noindex` and no registration path, (b) public sign-up is refused
  (403, no cookie) and an uninvited e-mail is refused at password sign-in
  (generic 401, no client cookie, no address echoed), (c) HTTP boots with an
  unknown `CLIENT_PORTAL_SOURCE` and with `fixture` in production fail closed:
  Runtime Config is invalid, a portal page render answers non-200 (the app
  error boundary) with no portal content/cookie, the portal and client-auth
  APIs answer 404 with no cookie, the homepage links no portal, and
  `/api/health` returns 503 with `checks.config=error`. `tests/http/legal.test.ts` asserts the new
  policy copy, cookie rows (name/issuer/purpose/lifetime) and absence of
  CNDP references.

## 2. Commands that ran and their results

All commands ran from `.worktrees/ticket-186` on Node 22 / the repository's
pinned toolchain on 2026-12-23 (Africa/Casablanca). The HTTP build was the
hermetic production build (`next build`, removed `.next`, hostile runtime
environment); no dev server was used.

| Command | Result |
|---|---|
| `npm run typecheck` | **PASS** — exit 0, `tsc --noEmit` with no diagnostics. |
| `npm run lint` | **PASS** — exit 0, ESLint clean. |
| `npx vitest run tests/runtime-config.test.ts tests/client-auth-config.test.ts tests/client-portal-fixture.test.ts tests/client-portal-odoo.test.ts tests/client-portal-access.test.ts` | **PASS** — 5 files, **129 tests passed** (Odoo runtime config validation + fail-closed source selection; client auth policy/cookie constants; fixture/loopback contract suites). |
| `TEST_HTTP_PORT=3186 npm test` | **PASS** — exit 0. One production build served all **12 scenarios** from one build (`p1`, `p2`, `p3`, `p1-gates-closed`, `p1-recrutement`, `p1-hero-image`, `p1-portfolio`, `p1-realisations-one`, `p1-realisations-same-domaine`, `p1-realisations-media`, `p1-chantiers-en-cours`, `p1-chantiers-mixte`), each 0 failures (787–822 passed, 14–49 skipped by scenario). The p1 scenario includes `tests/http/espace-client-disabled.test.ts` and `tests/http/legal.test.ts` (**25 tests**). Dedicated runtime phases: `CLIENT_PORTAL_SOURCE=fixture` (staging) → `tests/http/espace-client-fixture.test.ts` **1 passed**; `CLIENT_PORTAL_SOURCE=odoo` (production) with the loopback JSON-2 fake → `tests/http/espace-client-odoo.test.ts` **8 passed** (including the new public-navigation/uninvited-sign-in test); `CLIENT_PORTAL_SOURCE=odoo` with missing `ODOO_API_KEY` boot passed (404, no cookie, no link); `unknown` source and `fixture`-in-production boots passed the fail-closed checks (non-200 portal render with no portal content/cookie, portal/auth APIs 404 with no cookie, homepage links no portal, `/api/health` 503 `checks.config=error`). |
| `npm run check:docs` | **PASS** — 11 documentation-integrity tests passed (links resolve, docs index covers every doc, index status vocabulary, ADR uniqueness). |
| `npx vitest run tests/architecture.test.ts` | **PASS** — 150 architecture guards passed (compose/env default + pass-through, code-owned legal copy, docs integrity, supply chain). |
| `npm run verify:compose` | **PASS** — "Compose verification passed." (exit 0; Compose CLI v5.8.1, daemon not required in default mode). Asserted the resolved default `CLIENT_PORTAL_SOURCE=disabled`, empty optional `CLIENT_AUTH_SECRET`/`ODOO_*`, and explicit `odoo` + Odoo values passing through to `web` and `migrator`. `--live` was **not** run. |
| `OPS_CHECK_PORT=3286 npm run check:ops` | **PASS** — exit 0, **21/21 checks passed** against the `.next` build from the HTTP run (staging headers/robots, forms floor, invalid-runtime-config 503 without value leaks, unreachable/wrong-scheme DB probes; DB-reachable check skipped because `OPS_DATABASE_URL` was unset, as the script reports). |
| `while ! mkdir /tmp/hay2010-cms.lock 2>/dev/null; do sleep 5; done; trap 'rmdir /tmp/hay2010-cms.lock' EXIT; npm run test:cms` | **PASS** — exit 0, "CMS verification passed — parity, HTTP suite, disposable container and uploads removed". Real PostgreSQL + Payload + Better Auth: `tests/cms` **5 files / 101 tests passed**, then `tests/cms/client-auth.test.ts` **4 tests passed** (staff RBAC on client collections, hardened disjoint cookies and both-way domain isolation, 5-attempt/10-minute lockout + developer-only unlock, immediate revocation on deactivation/organisation change/organisation deactivation/contact deletion). Shared lock acquired and released by the trap. |
| `TEST_HTTP_PORT=3186 SKIP_BUILD=1 TEST_HTTP_SCENARIO=p1 npm test` | **PASS** — exit 0 (iteration run reusing the production build; p1 + the runtime phases including the fail-closed boots, used while tightening the boot assertions; the gate result above is from a fresh build). |

The runtime boots for `unknown` and `fixture`-in-production deliberately show
that these values **invalidate Runtime Config outright** (ADR-0011): a portal
page render is not a 200 (it reaches the app error boundary), while the portal
and client-auth APIs are cut off at the proxy with 404. In both cases no
client cookie, no portal content and no public link are emitted, and
`/api/health` returns 503 with `checks.config=error`. Missing/invalid Odoo
connection values remain portal-local and answer 404 without taking the public
site down.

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
