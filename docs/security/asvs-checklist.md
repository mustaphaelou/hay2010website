# ASVS checklist — HAY2010 Phase 1

**Status:** adopted 2026-12-13 (ticket #106). **Standard:** OWASP Application
Security Verification Standard (ASVS) 5.0.0 — Level 1 across the application,
plus the six Level 2 controls named in the [security program](security-program.md).
**This is not a certification and not a claim that every ASVS requirement is
met.** It is the control set HAY2010 chose to verify, with the evidence path
for each one.

**How to read a status**

| Status | Meaning |
|---|---|
| **Met** | The control is implemented and has a reproducible evidence path in this repository (a test, a code assertion, or a recorded run). The HTTP and CMS suites are the acceptance suites the gate aggregates (`CI required`, enforced by the `Protect main` ruleset, #117); this checklist does not re-run them on every edit. |
| **Partial** | The control exists for part of the surface, or the evidence covers only part of it. The gap is named in the row. |
| **Planned** | Agreed, with the ticket that will implement it. No claim today. |
| **Manual** | Verified by a dated human check because no repository test can see it. The evidence lives in the private store; the checklist records the date and result. |
| **N/A** | The surface does not exist (for example, public form input while the contact form is deferred). |
| **Open** | A legal/launch item with no technical control and no completed evidence. |

The status column describes the repository on **2026-12-13**. A ticket that
lands after this date must update its row with the evidence that actually ran;
see [security-program.md](security-program.md) §10.

**Updated 2026-12-23 (#179/#186):** §3.9 adds the Espace client controls
(separate client identity domain, invite-only access, session parity,
revocation, lockout/unlock, read-only organisation-bound source, document
download, secrets, safe errors, private-by-default surface, privacy disclosure
and the manual activation gates). The evidence that ran is in
[evidence/2026-12-23-espace-client.md](evidence/2026-12-23-espace-client.md).

---

## 1. Scope decisions

The checklist is the applicable control set, not a transcription of all 70
ASVS Level 1 requirements. The following chapters are not represented by a
dedicated row, for the stated reason:

| ASVS chapter | Decision | Why |
|---|---|---|
| **V4 — API and Web Service** | Reviewed, not separately assessed | The only API is Payload's admin REST/GraphQL surface, behind authentication. Its authorization and session behaviour are covered by ACC-1–ACC-4 and SESS-1–SESS-3. There is no public API. |
| **V5 — File Handling** | Reviewed, not separately assessed | Media upload is an admin-only, rights-gated surface; the public site serves static derivatives. The withdrawal and metadata controls are covered by ADR-0004 and the CMS media tests, not re-opened here. |
| **V9 — Self-contained Tokens** | Framework-managed | Payload issues and verifies the session JWT; the application does not implement a token format. Session controls are in SESS-1–SESS-3. |
| **V10 — OAuth and OIDC** | Reviewed, not separately assessed | Social sign-in (staff and Espace client) uses Better Auth's OAuth providers with `disableSignUp` / `disableImplicitSignUp`; HAY2010 issues no OIDC provider. The provider configuration and invite-only refusal are covered by AUTH-2 and CLIENT-2; Cloudflare Access is an edge policy, not an application OIDC integration. |
| **V11 — Cryptography** | Platform-delegated | No custom cryptography. TLS is terminated by Cloudflare/Caddy; Payload hashes passwords; Node provides the CSPRNG. The relevant transport control is HDR-4. |
| **V13 — Configuration** | Partly covered | Deployment and secret handling are covered by the ops documents and by the planned #109/#111/#112. Full Level 1 configuration hardening is not claimed. |
| **V14 — Data Protection** | Partly covered | Phase 1 has no public account and no visitor store. Media rights are ADR-0004's; the contact form is deferred. Public data protection is covered by INP-1 and OUT-1. |
| **V15 — Secure Coding and Architecture** | Review practice + CodeQL | Code review is the existing practice; CodeQL default setup is configured (#113). There is no separate architecture control to assert here. |
| **V17 — WebRTC** | N/A | Not used. |

If a future release adds a public API, file upload, OAuth flow or WebRTC
surface, this section is the first thing to reopen.

---

## 2. The six Level 2 controls

| # | Level 2 control | Checklist row(s) | ASVS 5.0.0 | Status |
|---|---|---|---|---|
| **L2-1** | Authentication — a second factor in front of the back office | AUTH-4 | V6.3.3 | **Manual** — Phase 1 launch gate; no dated Access evidence yet |
| **L2-2** | Session management — bounded, secure session | SESS-2 | V7.3.2, V3.3.2, V3.3.4 | **Met #109** |
| **L2-3** | Access control — field-level authorization | ACC-3 | V8.2.3 | **Met** |
| **L2-4** | Input validation — related-data consistency | INP-3 | V2.2.3 | **Met** (publication path); form N/A |
| **L2-5** | Security headers — CSP, frame protection, nosniff, referrer policy | HDR-2, HDR-3 | V3.4.3, V3.4.4, V3.4.5, V3.4.6 | **Met #107/#108** (CSP report-only) |
| **L2-6** | Logging and error handling — generic errors, useful logs | ERR-1, ERR-2 | V16.5.1, V16.2.5, V16.3.4 | **Met #110** |

---

## 3. Controls

### 3.1 Authentication

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **AUTH-1** | No default or shared accounts exist in a non-local database; the seeded `.test` accounts are deactivated or deleted outside local development. | V6.3.2 | L1 | **Manual** | [`docs/ops/runbook.md`](../ops/runbook.md) §3 documents the seeded `.test` accounts and requires deactivating/deleting them on any non-local database. No dated record yet. |
| **AUTH-2** | There is no public registration: staff accounts are pre-provisioned by the developer, and neither e-mail/password sign-up nor social implicit sign-up can create a user. | — (program control) | L1-support | **Met** | [`lib/auth/config.ts`](../../lib/auth/config.ts): `emailAndPassword.disableSignUp`, `disableSignUp`/`disableImplicitSignUp` on every provider, `user.validateUserInfo` + `user.create.before` refuse creation. Seeded/operator provisioning ([`scripts/seed.ts`](../../scripts/seed.ts), [`scripts/create-staff.ts`](../../scripts/create-staff.ts)) and [`docs/ops/runbook.md`](../ops/runbook.md) §3 are the only paths. `tests/cms/cms.test.ts` asserts `/api/auth/sign-up/email` is refused. |
| **AUTH-3** | A staff account locks after five failed logins for ten minutes. | V6.3.1 | L1 | **Met** | Better Auth `before`/`after` hooks in [`lib/auth/config.ts`](../../lib/auth/config.ts) keep the Counters on the `users` row; `POST /api/users/unlock` restores the account. `tests/cms/cms.test.ts` proves five 401s, the locked real password, `login_attempts = 5`, `lock_until` ten minutes out and unlock. |
| **AUTH-4** | A second factor sits in front of the back office (Cloudflare Access), so a stolen password alone is not enough. | V6.3.3 | **L2** | **Manual** | [`docs/ops/external-steps.md`](../ops/external-steps.md) §3 records the Access application as a **verification gap**. The dated proof belongs in [quarterly-checklist.md](quarterly-checklist.md) INF-1. **Phase 1 launch gate.** |
| **AUTH-5** | The CMS signing secrets (`PAYLOAD_SECRET` and the separate `BETTER_AUTH_SECRET`) are at least 32 characters and pass a simple variety/entropy check; the build may run without them, runtime CMS refuses to start. OAuth client pairs are all-or-nothing. | — (supports V7.2.2) | L2-support | **Met** | `lib/runtime-config.ts` enforces >=32 chars and >=12 distinct chars on both secrets in runtime CMS, tolerates the build phase, and rejects a half-configured OAuth pair; `tests/runtime-config.test.ts`. Compose fails fast without `BETTER_AUTH_SECRET`. |

### 3.2 Session management

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **SESS-1** | Session tokens are generated and verified by a trusted backend service; they are not static API secrets. | V7.2.1, V7.2.2, V7.2.3 | L1 | **Met** | Better Auth server-side sessions in the generated `sessions` collection, resolved by `betterAuthStrategy()` ([`collections/Users.ts`](../../collections/Users.ts), [`lib/auth/config.ts`](../../lib/auth/config.ts)); the Better Auth cookie sign-in and `/api/users/me` flow in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts). |
| **SESS-2** | The admin session cookie is `Secure`, `HttpOnly`, `SameSite=Lax`, with an eight-hour absolute lifetime. | V3.3.1 (L1); V3.3.2, V3.3.4, V7.3.2 (**L2**) | L1 + L2 | **Met** | `lib/auth/config.ts`: `session.expiresIn = 28800`, `disableSessionRefresh: true`, `useSecureCookies: true`, `SameSite=Lax`. `tests/cms/cms.test.ts` asserts `__Secure-better-auth.session_token`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=28800` and the readable last-used-method cookie. |
| **SESS-3** | Disabling an account ends the sessions already issued; a deleted account can no longer be resolved. | V7.4.1, V7.4.2 | L1 | **Met** | [`collections/Users.ts`](../../collections/Users.ts) `afterChange` deletes every Better Auth session on deactivation and `beforeDelete` removes sessions and linked accounts; [`lib/auth/config.ts`](../../lib/auth/config.ts) `session.create.before` refuses inactive accounts. The deactivation test in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts) proves the old session cookie stops resolving. |
| **SESS-4** | A new session is created on authentication rather than reusing a pre-login token. | V7.2.4 | L1 | **Met** | Better Auth issues a fresh session row and cookie on each sign-in; [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts) signs the same account in twice and asserts two distinct session cookies both authenticate (each logout/revocation targets one session). |

### 3.3 Access control

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **ACC-1** | Admin and API routes require an authenticated, active staff session. | V8.2.1 | L1 | **Met** | "Rejects anonymous reads of accounts and anonymous writes" in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts). |
| **ACC-2** | Anonymous readers see only published documents; drafts, gated domains and non-cleared media are invisible. | V8.2.2 | L1 | **Met** | Same test: the published corpus is returned, gated domains by slug return `[]`, and only cleared media is listed. |
| **ACC-3** | Role and field-level access: the developer owns accounts and deletion; the owner edits/publishes but cannot delete; the editor is draft-only; `role` and `active` are developer-only fields. | V8.2.3 | **L2** | **Met** | [`access/roles.ts`](../../access/roles.ts) is the capability table; [`collections/Users.ts`](../../collections/Users.ts) marks `role`/`active` with `developerOnlyField`; the role-matrix tests in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts) (owner delete denied, editor draft-only, Logos visible to owner/developer only). |
| **ACC-4** | Authorization is enforced at the trusted service layer, not by a client-side control. | V8.3.1 | L1 | **Met** | The CMS tests call Payload's REST surface directly, without the admin UI; the access functions in [`access/roles.ts`](../../access/roles.ts) run server-side. |
| **ACC-5** | Deactivating an account revokes its access, including tokens already issued. | V7.4.2 (supports) | L1 | **Met** | [`collections/Users.ts`](../../collections/Users.ts) `afterChange` clears `sessions`; the deactivation test in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts). |

### 3.4 Input validation and output encoding

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **INP-1** | Phase 1 has no public input surface: no form, no submission storage, no file upload. | V2.2.1, V2.2.2 | L1 | **Met (by absence)** | [`tests/http/contact.test.ts`](../../tests/http/contact.test.ts) asserts no `form`, `input`, `textarea` or `select` on `/contact`; the contact form is deferred. |
| **INP-2** | Admin writes are validated server-side, with required fields and type constraints. | V2.2.1, V2.2.2 | L1 | **Partial** | Payload enforces the field schema; [`tests/cms/schema.test.ts`](../../tests/cms/schema.test.ts) covers the schema and migrations, and the rights tests reject invalid combinations. There is no dedicated "every field rejects bad input" test; the admin is the only writer. |
| **INP-3** | Related-data rules block publication: an image without recorded rights cannot illustrate a page, a named case study needs its permissions, a testimonial needs its permission and reference. | V2.2.3 | **L2** | **Met** | [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts) "blocks publishing a page whose image rights are pending", the people-release test, and the testimonial/named-client permission tests; [`lib/content/conditioned.ts`](../../lib/content/conditioned.ts) owns the conditioned-element invariants. |
| **OUT-1** | Content is rendered as text or safely serialized; there is no unchecked HTML interpolation. | V3.2.2 | L1 | **Met** | React text rendering is the default; the only `dangerouslySetInnerHTML` is the JSON-LD serializer in [`components/seo/page-json-ld.tsx`](../../components/seo/page-json-ld.tsx), which escapes `<`, U+2028 and U+2029. [`tests/cms/schema.test.ts`](../../tests/cms/schema.test.ts) also checks the admin preview does not contain `dangerouslySetInnerHTML`. |
| **OUT-2** | Responses declare their content type and browsers do not sniff it. | V3.2.1, V3.4.4 | L1/L2 | **Met #107** | `X-Content-Type-Options: nosniff` on the five asserted surfaces; `tests/http/security-headers.test.ts`. |

### 3.5 Browser and transport

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **HDR-1** | HSTS is sent on every document response, starting at `max-age=300` and ramping to one year with `includeSubDomains`; no `preload`. | V3.4.1 | L1 | **Met #107** | `max-age=300` default; `HSTS_MAX_AGE=31536000` + `HSTS_INCLUDE_SUBDOMAINS=true` serves the one-year stage; no `preload`; `tests/security-headers.test.ts`. |
| **HDR-2** | The baseline header set is present: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, a minimal `Permissions-Policy`, and frame protection through CSP `frame-ancestors`. | V3.4.4, V3.4.5, V3.4.6 | **L2** | **Met #107** | `lib/security/headers.ts`, applied by `proxy.ts` and `next.config.ts`; asserted on five surfaces. |
| **HDR-3** | A per-request nonce CSP ships report-only first, then enforced: `default-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, media host in `img-src`, `connect-src 'self'`. The back office, if it needs a looser policy, gets a written exception. | V3.4.3 | **L2** | **Met (report-only) #108** | Nonce policy on public and admin responses; enforcement waits for the observation window; `tests/http/security-headers.test.ts`. |
| **HDR-4** | TLS is used on every public host with a publicly trusted certificate; there is no plain-HTTP fallback. | V12.1.1, V12.2.1, V12.2.2 | L1 | **Manual** | [`docs/ops/external-steps.md`](../ops/external-steps.md) §3 specifies Cloudflare TLS Full (strict). No dated check yet; [quarterly-checklist.md](quarterly-checklist.md) INF-1/INF-3 is the evidence path. |
| **HDR-5** | Responses do not advertise the framework or stack. | V13.4.1 (information leakage) | L1 | **Met** | [`next.config.ts`](../../next.config.ts) sets `poweredByHeader: false`; "does not advertise the framework on the public site" in [`tests/cms/cms.test.ts`](../../tests/cms/cms.test.ts). |

### 3.6 Logging and error handling

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **ERR-1** | An unexpected server error returns a stable, internals-free page — no stack trace, no framework detail. | V16.5.1 | **L2** | **Met #110** | `app/global-error.tsx` / `app/(frontend)/error.tsx`; forced-error observation in `docs/security/evidence/error-boundary.md`. |
| **ERR-2** | Each handled failure emits one JSON log object with route, status and error class only — never message bodies, e-mails, tokens or personal data. | V16.2.5, V16.3.4 | **L2** | **Met #110** | `instrumentation.ts` + `lib/observability/request-error-log.ts`; `tests/error-logging.test.ts`. |
| **ERR-3** | The 404 document is stable, has no internals, and keeps its status. | V16.5.1 (support) | L2-support | **Met** | [`tests/http/not-found.test.ts`](../../tests/http/not-found.test.ts) and [`app/global-not-found.tsx`](../../app/global-not-found.tsx); the routed `app/(frontend)/not-found.tsx` serves the same document. |

### 3.7 Release and supply chain

These are program controls rather than application-level ASVS requirements;
they exist because a control that cannot fail is documentation.

| ID | Control | ASVS / basis | Status | Evidence |
|---|---|---|---|---|
| **GATE-1** | One required check, named `CI required`, aggregates verification and CMS acceptance, runs even when a dependency fails, and accepts `skipped` as a pass. | Program (spec #104) | **Met** — job #115, enforcement #117 | The job is `.github/workflows/ci.yml` job `required` (name `CI required`, `always()`, accepts `skipped`); the `Protect main` ruleset (id `29416178`) requires it on an up-to-date branch. API state, probe refusals and the failing-pull-request observation: [2026-12-13-main-ruleset.md](evidence/2026-12-13-main-ruleset.md). The pull request that adds both was blocked while a check failed and is mergeable when the check passes. |
| **GATE-2** | Documentation-only pull requests skip the heavy jobs without leaving a required check pending. | Program | **Met #116** | Job-level `changes` detection; `tests/architecture.test.ts`. |
| **GATE-3** | A push to `main` never cancels a deploy; deploy and rollback share one queue and are the only writers of the Coolify tag. | Program | **Met #118** | PR-only cancellation; shared `deploy-staging` queue; `tests/architecture.test.ts`. |
| **GATE-4** | A deploy succeeds only when `/api/health.version` equals the commit being deployed. | Program | **Met #119** | `scripts/assert-deployed-version.mjs` + `tests/deploy-version.test.ts`. |
| **GATE-5** | An unconfigured deploy reports `skipped`, not success; the watchdog fails after its deadline. | Program | **Met #120** | `deploy-config` job + `scripts/check-backup-config-deadline.mjs`; `tests/backup-watchdog.test.ts`. |
| **DEP-1** | `npm audit --omit=dev` blocks high/critical advisories only when the package is runtime-reachable; build-only exceptions need a valid, unexpired waiver. | Program (spec #104) | **Met #122/#123** | The seven-field register, validator and runtime-reachability audit gate run in `CI required`; the active register is empty after every waiver was retired at a patched resolution. The three `cross-spawn` waivers were retired when #127 resolved 7.1.2, above the patched floor for its Windows advisories. The two `happy-dom` waivers were retired when the root override raised happy-dom to 21.0.4, at the patched floor for its ESM-compiler and SSRF advisories. The two `dompurify` waivers were retired when the root override raised dompurify to 3.5.1, above the patched floors for GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j. The root override also pins `ws` to 8.23.2, the patched release for GHSA-w7p6-25gg-jppr and GHSA-rx28-c24h-x234. |
| **DEP-2** | Secret scanning and push protection are on; gitleaks covers non-provider patterns in the required check. | Program | **Met #113/#123** | Secret scanning and push protection are enabled; gitleaks runs in its own `secrets` job inside `CI required`, with a self-test proving the custom rule fails on a synthetic token. |
| **DEP-3** | CodeQL runs on pull requests and weekly. | Program | **Met** | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) records default setup configured, the setup run successful and the first analysis uploaded; the first analysis reported 6 results, whose triage is separate work. |
| **DEP-4** | Dependabot opens grouped weekly updates; auto-merge only for development dependencies and GitHub Actions. | Program | **Met #121** | `.github/dependabot.yml` + classifier; `tests/dependabot-automerge.test.ts`. |
| **BLD-1** | Node and npm are pinned; base images are referenced by digest. | Program | **Met #111** | `packageManager`/`engines`, `.nvmrc`, digest-pinned Dockerfile/compose; `tests/architecture.test.ts`. |
| **CNT-1** | The container runs as non-root, drops capabilities, sets `no-new-privileges`, and has CPU/memory limits. | Program | **Met #112** | The Dockerfile runs a non-root user; compose sets `cap_drop: [ALL]`, `no-new-privileges`, CPU/memory limits for web and migrator. A read-only root filesystem remains deferred until tested on staging. |
| **IMG-1** | Trivy scans the pushed image by digest and Scorecard runs weekly, report-only for 30 days, then blocking on high/critical with an available fix. | Program | **Met #124 (configured)** | `security-scan.yml`; first run pending a published image; report-only until 2027-01-12. |
| **IMG-2** | Each image carries an SBOM and an artifact attestation that verifies against its digest. | Program | **Met #125** | [2026-12-13-image-attestation.md](evidence/2026-12-13-image-attestation.md): 3,845-entry SPDX SBOM and `gh attestation verify` passed against `sha256:1c83099e…`. |
| **IMG-3** | GHCR keeps at least ten image versions so rollback targets survive. | Program | **Met #126 (configured)** | `registry-retention.yml` + `scripts/prune-ghcr-versions.sh`; first run pending a published image. |

### 3.8 Infrastructure, backup and legal (manual)

| ID | Control | Basis | Status | Evidence |
|---|---|---|---|---|
| **INF-1** | Cloudflare Access covers the back office; only authorised people and the CI service token can reach it; the login is tested from an unauthenticated client. | L2-1 / V6.3.3 | **Manual** | [quarterly-checklist.md](quarterly-checklist.md) INF-1; no completed quarter yet. |
| **INF-2** | WAF and rate-limit rules are reviewed; the contact-form rule stays unarmed while the form is deferred. | Program | **Manual** | Checklist INF-2; no completed quarter yet. |
| **INF-3** | Coolify has two-factor enabled for every account and the dashboard is not publicly exposed. | Program | **Manual** | Checklist INF-3; no completed quarter yet. |
| **INF-4** | SSH is key-only; the firewall exposes only the required ports; unattended updates are on. | Program | **Manual** | Checklist INF-4; [`docs/ops/external-steps.md`](../ops/external-steps.md) §2. |
| **INF-5** | R2 tokens are scoped: the media token to `hay2010`, the backup token read-only to `hay2010-backups`; no account-wide token. | Program | **Manual** | Checklist INF-5; [`docs/ops/external-steps.md`](../ops/external-steps.md) §4. |
| **INF-6** | Container options in Coolify match the repository compose file: non-root, no privileged mode, limits, health check, no auto-migrations. | Program | **Manual** | Checklist INF-6; [`docs/ops/deploy.md`](../ops/deploy.md) §5. |
| **BKP-1** | A nightly dump reaches R2 and a restore into a scratch database is rehearsed quarterly. | Program / operations | **Partial** | [`docs/ops/runbook.md`](../ops/runbook.md) §5 records the 2026-11-26 local rehearsal; the real R2 bucket and a Postgres 17 restore remain verification gaps in [`docs/ops/external-steps.md`](../ops/external-steps.md) §4. |
| **LEG-1** | CNDP F-211, F-113 and F-118, the privacy policy and the rights contact are tracked as launch items owned by HAY2010. | Legal | **Open** | [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) records all three filings as not filed on 2026-11-09; re-check before launch. |

### 3.9 Espace client (post-Phase 1, #179/#186)

These rows cover the second authenticated surface. **Met** here means the
control is implemented and has a reproducible repository test/record —
against the fixture source, the loopback Odoo JSON-2 fake and the real
Postgres CMS stack. It does **not** claim real-Odoo staging, HAY2010/counsel
CNDP confirmation or a Cloudflare rule that cannot run in this repository;
those are the Manual/Open rows CLIENT-11 and CLIENT-12.

| ID | Control | ASVS 5.0.0 | Level | Status | Evidence |
|---|---|---|---|---|---|
| **CLIENT-1** | The Espace client is a separate identity domain: client contacts are never in the staff `users` collection, never authenticate `/admin` or staff APIs, and staff accounts never authenticate client APIs. Separate Better Auth instance at `/api/client-auth`, `hay2010-client` cookie prefix, manual `client_*` collections. | V8.2.1, V8.3.1, V7.1.1 | L1 | **Met** | [`lib/auth/client-policy.ts`](../../lib/auth/client-policy.ts), [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts) (base path, cookie prefix/names, disjoint predicate), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) (both-way isolation), [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts). |
| **CLIENT-2** | Invite-only access: no public sign-up, no implicit social sign-up, uninvited e-mails refused at password and provider callback, no contact created implicitly; no self-service password reset. Only an active contact in an active organisation signs in. | V6.3.2, V6.2.1 | L1 | **Met** (configuration + HTTP; real provider callback remains part of the manual staging checklist) | `disableSignUp` / `disableImplicitSignUp` / `validateUserInfo` in [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts) asserted by [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts); uninvited/wrong/inactive → same 401 and `/sign-up/email` 403 in [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts) and the Odoo HTTP test [#186](../../tests/http/espace-client-odoo.test.ts); CMS suite [client-auth.test.ts](../../tests/cms/client-auth.test.ts). |
| **CLIENT-3** | Client sessions have parity with staff sessions: `__Secure-hay2010-client.session_token` is `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=28800`, absolute 8 h with no sliding refresh; the last-used-method cookie is display-only (`hay2010-client.last_used_login_method`, 30 days). | V7.3.2, V3.3.2, V3.3.4 | L1 | **Met** | [`lib/auth/client-policy.ts`](../../lib/auth/client-policy.ts) (`CLIENT_SESSION_LIFETIME_SECONDS`, cookie names), [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts), [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts) (set-cookie attributes, `Max-Age=28800`), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts). |
| **CLIENT-4** | Deactivating a contact, changing its organisation, deactivating the organisation or deleting the contact immediately revokes all live client sessions; reactivating does not restore old sessions; an inactive contact gets the same generic 401 as an unknown e-mail. | V7.4.1, V7.4.2, V7.2.5 | L1 | **Met** | Hooks in [`collections/ClientUsers.ts`](../../collections/ClientUsers.ts) and [`collections/ClientOrganizations.ts`](../../collections/ClientOrganizations.ts); [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) "immediately revokes live sessions on deactivation, organisation change, org deactivation and contact deletion". |
| **CLIENT-5** | Five failed password attempts lock the contact for ten minutes; the response is the same non-enumerating French 401 for unknown e-mail, wrong password, inactive contact and locked account; only a developer can unlock via `POST /api/client_users/unlock` (owner/editor 403); a successful sign-in after the lock clears it. | V6.3.1, V6.2.2 | L1 | **Met** | `clientLockoutHooks` and `rateLimit: { enabled: false }` in [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts); [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) "locks out after 5 failed attempts and unlocks via developer-only endpoint"; [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts) (5 failed attempts, unified 401, no cookie); [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts). |
| **CLIENT-6** | One read-only `ClientPortalSource`; the authorised organisation reference comes from the active contact/session and never from a URL/query; the Odoo provider re-checks ownership, exact returned dossier ID, sharing and revocation on detail/download; no write method; foreign/malformed/unshared identifiers answer 404 and upstream failure answers a safe 503, never fixture or another organisation's data. Default `disabled`; `fixture` refused in production; missing/invalid Odoo config is portal-local (404, no cookie, no link); unknown/partial runtime config fails closed. | V8.2.2, V8.3.1, V4.1.1 | L1 | **Met** against fixture + loopback JSON-2 fake; real-Odoo staging is **Manual / open** | [`lib/client-portal/`](../../lib/client-portal/), [`tests/client-portal-source.contract.ts`](../../tests/client-portal-source.contract.ts), [`tests/client-portal-odoo.test.ts`](../../tests/client-portal-odoo.test.ts) (exact returned dossier ID mismatch returns `null`, malformed ID throws unavailable), [`tests/client-portal-fixture.test.ts`](../../tests/client-portal-fixture.test.ts), [`tests/runtime-config.test.ts`](../../tests/runtime-config.test.ts), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts), `scripts/test-http.mjs` fail-closed boots. |
| **CLIENT-7** | Shared-document downloads are authenticated and re-authorised server-side (organisation + dossier + shared + not revoked); responses stream exact bytes with size verification, carry `no-store`/`noindex` and `nosniff`, and never contain the Odoo URL, API key, database, attachment id or an unshared/revoked file. | V4.2.1, V3.2.1, V9.1.1 (support) | L1 | **Met** against loopback JSON-2 fake | [`lib/client-portal/providers/odoo.ts`](../../lib/client-portal/providers/odoo.ts), [`app/api/espace-client/dossiers/[id]/documents/[docId]/route.ts`](../../app/api/espace-client/dossiers/%5Bid%5D/documents/%5BdocId%5D/route.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts) (bytes, safe headers, unshared/revoked/foreign 404, no Odoo leak, 503), [`tests/client-portal-odoo.test.ts`](../../tests/client-portal-odoo.test.ts). |
| **CLIENT-8** | Credentials and secrets are handled safely: password hashes are stored by Better Auth and never readable; the developer-only write-only password field/CLI never prints a password; `CLIENT_AUTH_SECRET` is strong and distinct; `ODOO_URL`/`ODOO_DATABASE`/`ODOO_API_KEY` are validated, runtime-only, never echoed in issues/errors/logs/browser, and scrubbed from the image build; Compose passes them as optional runtime values. | V6.2.3, V7.2.2, V14.2.1 | L1 | **Met** (repository) | [`collections/ClientUsers.ts`](../../collections/ClientUsers.ts), [`scripts/create-client-contact.ts`](../../scripts/create-client-contact.ts), [`lib/runtime-config.ts`](../../lib/runtime-config.ts), [`tests/runtime-config.test.ts`](../../tests/runtime-config.test.ts) (distinct/strong secret, no echo), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts) (no leak), [`tests/architecture.test.ts`](../../tests/architecture.test.ts) and `scripts/verify-compose.mjs` (pass-through/default/secret template), `Dockerfile` unset list. |
| **CLIENT-9** | The portal is private by default: `noindex` + `no-store` on pages/APIs, absent from the sitemap and public navigation/footer; when `disabled` or the Odoo connection is missing/invalid (portal-local), every `/espace-client` route and `/api/client-auth/*` answers 404 with no client cookie and no public link while the public site keeps serving. An unknown source or `fixture` in production invalidates Runtime Config globally: portal page renders fail closed through the 500 app error boundary (no portal content or cookie), portal/auth APIs answer 404, the public site answers non-200 and `/api/health` reports 503 `checks.config=error`. | V3.4.4, V8.2.2 (support), V14.2.2 | L1 | **Met** | `proxy.ts` (`withClientPortalHeaders`, `CLIENT_PORTAL_PAGE`/`API`), [`tests/http/espace-client-disabled.test.ts`](../../tests/http/espace-client-disabled.test.ts), [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts), `scripts/test-http.mjs` (missing ODOO_API_KEY 404 checks + unknown/fixture-in-production boot checks asserting the 500 error boundary, 404 APIs, no cookie/link and health 503). |
| **CLIENT-10** | The privacy policy discloses the Espace client processing (name, e-mail, organisation, credential hash, linked social accounts and OAuth access/refresh/ID tokens, session identifier/IP address/user agent/expiry and login attempts; purpose incl. session security; art. 4-b basis; retention incl. deletion on sign-out/revocation and with the account; recipients; Odoo as system of record; no dossier/document copy) and the two client cookies (name, issuer, purpose, lifetime); no analytics/advertising/tracker is added to the portal; no CNDP receipt/authorization number is invented. | V9.1.1 (support), V14.1.1 | L1 | **Met** for policy copy/tests; owner/counsel/CNDP confirmation is **Open** (CLIENT-12) | [`lib/legal/politique-de-confidentialite.ts`](../../lib/legal/politique-de-confidentialite.ts), [`collections/ClientSessions.ts`](../../collections/ClientSessions.ts), [`collections/ClientAccounts.ts`](../../collections/ClientAccounts.ts), [`tests/http/legal.test.ts`](../../tests/http/legal.test.ts) (client cookies row/issuer/purpose/lifetime, §2.6 data incl. session IP/user agent and OAuth tokens + retention, no analytics/banner/tracking cookie), [`lib/legal/identity.ts`](../../lib/legal/identity.ts) (`LAST_REVIEWED=2026-12-23`), [privacy review](../legal/2026-12-23-espace-client-privacy-review.md), [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) §3.1/§4.3/§5.1/§5.3/§7. |
| **CLIENT-11** | Volumetric rate limiting for `/api/client-auth/*` (POST sign-in and social callbacks) is enforced at Cloudflare/WAF; no app-level in-memory per-IP limiter is enabled and Better Auth `rateLimit` stays disabled. | V6.1.1 (support) | L1-support | **Manual / Open** — dashboard rule not verified; repo side **Met** | `rateLimit: { enabled: false }` in [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts) asserted by [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts); rule guidance and the **VERIFICATION GAP** in [`docs/ops/external-steps.md`](../ops/external-steps.md) §7.4. No date/observer recorded yet. |
| **CLIENT-12** | No real client identity or document is admitted in production until: HAY2010/counsel/CNDP confirms the processing and its filing route in writing; the real-Odoo staging checklist passes; the Cloudflare rate-limit rule is armed. Until then `CLIENT_PORTAL_SOURCE=disabled` and no real client data exists. | — (program / legal gate) | L1-support | **Open (manual)** | [`docs/legal/2026-12-23-espace-client-privacy-review.md`](../legal/2026-12-23-espace-client-privacy-review.md), [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) §2.4, [`docs/ops/external-steps.md`](../ops/external-steps.md) §7.2–§7.4, [evidence/2026-12-23-espace-client.md](evidence/2026-12-23-espace-client.md). **Not claimed as met.** |

---

## 4. Reproduction commands

These are the commands the evidence paths assume. They are not a new gate;
`CI required` is the gate, and the `Protect main` ruleset enforces it (#117,
GATE-1).

```bash
npm run typecheck
npm run lint
TEST_HTTP_PORT=3106 npm test        # builds and serves the production app
npm run test:cms                   # disposable Postgres + CMS build + parity + tests
npm run check:ops                  # OPS_CHECK_PORT=3406
```

The HTTP suite observes served documents and headers; the CMS suite logs in the
three roles and exercises the admin REST surface. Neither suite is a substitute
for the manual dashboard evidence in §3.8.

---

## 5. Open gaps this checklist makes visible

These are not hidden in a ticket queue; they are the rows that are **not** green
and have no implementation ticket, or are manual with no dated record yet:

1. **AUTH-1 / AUTH-4 / INF-1** — the seeded-account cleanup record, the Access
   proof and the quarterly infrastructure evidence are manual and undated.
   Access is a Phase 1 launch gate.
2. **INP-2** — admin field validation is framework-provided but not covered by
   a dedicated rejection test. This is acceptable while the admin is the only
   writer; it must be revisited if a public write surface is added.
3. **HDR-4 / INF-2–6 / BKP-1** — external evidence is pending. The quarterly
   checklist is the place to close them.
4. **LEG-1** — the legal launch list is HAY2010's, not the repository's. A green
   CI run must never be read as a filing.
5. **CLIENT-11 / CLIENT-12** — the Espace client's Cloudflare rate-limit rule,
   real-Odoo staging verification and HAY2010/counsel/CNDP confirmation are
   manual and open. The repository default stays disabled; a green HTTP/CMS
   run proves the fixture/loopback path only, not those external gates.

The first CodeQL analysis reported 6 results. That is a finding to triage, not
a failure of DEP-3: the control is that the scanner runs, not that it is
silent. Do not describe the repository as "clean" until the results are triaged
and either fixed or waived by the owning ticket.
