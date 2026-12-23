# HAY2010 security program — Phase 1

**Status:** adopted 2026-12-13 (ticket #106, spec #104). This note describes the
program; it does not certify the site. The live status and evidence for each
control are in the [ASVS checklist](asvs-checklist.md).
**Updated 2026-12-23 (#179/#186):** the Espace client adds a second authenticated
surface — a separate client identity domain, an invite-only, read-only portal
and a read-only Odoo seam. Its scope, threat note and control rows are in §4.5
and the [ASVS checklist](asvs-checklist.md) §3.9; the evidence recorded on that
date is in [evidence/2026-12-23-espace-client.md](evidence/2026-12-23-espace-client.md).
**Owner:** HAY2010 owns risk acceptance, the legal launch list and the quarterly
signature; the developer/operator owns implementation, evidence and the
dependency waiver register.
**Scope:** the Phase 1 institutional site — the public Next.js application, the
embedded Payload back office, the repository and its CI, the Coolify/Cloudflare
runtime, and the dependency and image supply chain.
**Companions:** [ASVS checklist](asvs-checklist.md) ·
[waiver register](waiver-register.md) · [quarterly checklist](quarterly-checklist.md) ·
[ADR-0006](../adr/0006-phase-1-security-program.md) ·
[evidence note](../research/ci-cd-workflow-improvements.md).

> **The rule this program is built on:** *a control that cannot fail is
> documentation.* A control is only claimed when it has an owner, a way to
> fail, and an evidence path that another operator can reproduce. Everything
> else is marked **planned** with the ticket that will make it real.

---

## 1. Why this exists

On 2026-12-13 the repository could not prove the site was safe to launch. The
signals it relied on were false or absent:

- `main` had no branch protection and no ruleset (`GET /branches/main/protection`
  returned 404, `GET /rulesets` returned `[]`), so no CI check could block a
  merge even though the documents said merges were blocked.
- The image smoke test failed on a passing assertion on six of the last eight
  `main` pushes, so no image reached GHCR and the red mark pointed at the build
  rather than at a test.
- The deploy job and the nightly backup watchdog reported success while doing
  nothing, because no Coolify or R2 credentials were configured.
- No browser security header was sent, while a forms document claimed CSP, HSTS,
  frame protection, referrer policy and permissions policy were implemented.
- The admin session cookie was issued with `Secure` off; the CMS secret was
  checked for presence only; there was no second login factor.
- `npm audit --omit=dev` reported 24 advisories (6 critical, 4 high, 14
  moderate) in the production dependency tree, while CI ran `npm ci --no-audit`.
- Uncaught rendering errors fell through to the framework's default 500 page and
  nothing was logged.

The evidence, commands and sources are in
[`docs/research/ci-cd-workflow-improvements.md`](../research/ci-cd-workflow-improvements.md).
This program is the answer to that evidence: one place that says what is
enforced, what is verified, what reports, and what is still a plan.

The merge-gate gap in the first bullet was closed on 2026-12-13: the
`Protect main` ruleset (id `29416178`) requires `CI required` on an up-to-date
branch, a pull request with zero required approvals, linear history, and no
force push or deletion, with an audited administrator bypass. The API state, the
probe refusals and the failing-pull-request observation are in
[`docs/security/evidence/2026-12-13-main-ruleset.md`](evidence/2026-12-13-main-ruleset.md)
(#117). The bullet is left as written because it is why this program exists.

---

## 2. Threat order

The order is deliberate. It is the order in which effort is spent, and the
order in which a control gap should be treated as urgent. Reordering it is a
program change, not a routine edit: record the reason in the checklist and in
the decision record.

| Rank | Threat | Why it ranks here | Primary controls | Status on 2026-12-13 |
|---|---|---|---|---|
| **1** | **Back-office compromise** | The back office is the only authenticated surface. A stolen password or a session bug lets an attacker deface published pages, read unpublished content and change media rights. There are staff roles only — developer, owner/Administrateur, editor — and no public account surface, so the blast radius is the whole site. | Cloudflare Access in front of `/admin` as the second factor; Better Auth staff sign-in (Google, LinkedIn, Facebook or e-mail/password) restricted to pre-provisioned allowlisted accounts; session cookie attributes and eight-hour lifetime; login lockout; role/field access; secret-strength floor; generic error page and structured logs; quarterly Access/Coolify/SSH evidence. | Partly operating (role/field access, session revocation, auth hardening), Access proof is a Phase 1 launch gate. |
| **2** | **Dependency and supply-chain compromise** | A compromised or vulnerable package reaches the server through the build or the runtime tree. The 2026-12-13 audit found 24 production advisories, and the release path itself was untrustworthy. | Grouped weekly Dependabot updates; runtime-reachability-aware audit gate; dated waivers; secret scanning with push protection plus gitleaks; CodeQL; digest-pinned bases and pinned runtime; image scan; SBOM and attestation; bounded GHCR retention. | Operating 2026-12-13: #111–#113 and #121–#126 landed; the waiver register and the runtime-reachability audit gate are #122/#123. |
| **3** | **Contact-form abuse** | When the Contact & Devis form ships it becomes the largest public input surface the site has ever had: spam, injection, resource exhaustion and personal-data handling. It is **not** part of Phase 1, so it is ranked third now and first-in-line when the form is scheduled. | Cloudflare WAF rate limit, Turnstile, honeypot and time trap, server-side validation, in-memory send limits, no storage, no PII in logs. | **Deferred.** No public input surface ships in Phase 1. The forms document is a target design, not a description of the current site. |
| **Verified only** | **Data leak and outage** | ADR-0004 already makes media withdrawal delete the bytes, and the backup design already rehearses restore. This program verifies those controls; it does not reopen their design. | Rights-state publication gate; withdrawal deletes objects; nightly dump to R2; watchdog; restore rehearsal. | Operating, with named external verification gaps (real R2 bucket and Postgres 17 restore). |

**What this order does not say.** It does not say the third threat is
unimportant, only that it cannot be attacked until the form exists. It does not
say the first two are solved; they are the reason most of this program is
planned work. It does not rank legal obligations: the CNDP filings and the
privacy position are a separate launch list owned by HAY2010 (§4.3).

**Post-Phase-1 addition — Espace client (#179/#186, 2026-12-23).** A second
authenticated surface now exists: invited client contacts at HAY2010 client
organisations read their organisation's dossiers and shared documents through
`/espace-client` while Odoo stays the system of record. It is **separate** from
staff auth and `/admin` (own Better Auth instance, `/api/client-auth`, cookie
prefix `hay2010-client`, manual `client_*` collections), invite-only (no public
sign-up, no implicit social sign-up), read-only, and disabled by default
(`CLIENT_PORTAL_SOURCE=disabled`). Its threat is a client-identity or scoping
failure exposing one client's dossiers or documents to another, or letting a
client session reach staff surfaces (and the reverse). Primary controls:
disjoint identity domain and cookies; invite-only membership bound to one
active organisation; server-side organisation-scope derivation on every read;
ownership checked inside the read-only Odoo adapter on detail/download; safe
404/503 with no existence leak; `noindex`/`no-store` and absence from sitemap
and public navigation; session parity (8 h absolute, `Secure`/`HttpOnly`/
`SameSite=Lax`, revocation on deactivation/organisation change); 5-attempt /
10-minute per-account lockout with a developer unlock; fail-closed source
selection with no fixture fallback; Odoo API key and `CLIENT_AUTH_SECRET`
handled as runtime secrets; Cloudflare volume rate limiting with no in-memory
app limiter; privacy-policy and CNDP gate before real client data. The rows and
their evidence are in the [ASVS checklist](asvs-checklist.md) §3.9. The
production enablement gate (real-Odoo staging, HAY2010/counsel/CNDP
confirmation, Cloudflare rule) remains **manual and open**; the repository
default stays disabled.

---

## 3. Standard

The standard is **OWASP Application Security Verification Standard (ASVS)
5.0.0**, Level 1 across the application, plus **six Level 2 controls** in the
areas where this application carries real risk. ASVS 5.0.0 is the current
release (May 2025); references use its `V<chapter>.<section>.<requirement>`
form.

| # | Level 2 control | ASVS 5.0.0 | Why this application needs it | Implementation | Status |
|---|---|---|---|---|---|
| **L2-1** | **Authentication** — a second factor in front of the back office | V6.3.3 | A password alone protects the only authenticated surface. Cloudflare Access is the second factor; no in-app MFA is added. | Cloudflare Access application on the staging/production back-office host, one-time PIN or SSO, service token for CI. | **Manual / Phase 1 gate.** Not yet demonstrated; the quarterly checklist is the evidence path. |
| **L2-2** | **Session management** — bounded, secure session | V7.3.2, V3.3.2, V3.3.4 | The admin session is the credential an attacker wants. It must be `Secure`, `HttpOnly`, `SameSite=Lax`, and expire after eight hours. | Better Auth session (`lib/auth/config.ts`: `expiresIn = 28800`, `useSecureCookies`) with the session cookie inspected over HTTP. | **Met.** The `__Secure-better-auth.session_token` cookie is `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=28800`; `tests/cms/cms.test.ts` asserts it. |
| **L2-3** | **Access control** — field-level authorization | V8.2.3 | Roles must not be able to edit fields they do not own (role, active switch, rights evidence), and anonymous readers must never see drafts or non-cleared media. | `access/roles.ts`, Payload `access` and field access, publication hooks. | **Operating.** Evidence in `tests/cms/cms.test.ts`; see checklist ACC-3. |
| **L2-4** | **Input validation** — related-data consistency | V2.2.3 | Publication decisions combine a page state with media rights and conditioned-element requirements. A field can be valid alone and invalid in combination. | Publication hooks and the code-owned conditioned-element registry. | **Operating on the publication path.** Contact-form validation is not applicable while the form is deferred. |
| **L2-5** | **Security headers** — CSP, frame protection, nosniff, referrer policy | V3.4.3, V3.4.4, V3.4.5, V3.4.6 | Every document response tells the browser what it may load and frame. | `proxy.ts` for document responses; `next.config.ts` for static-asset responses. CSP report-only first, then enforced. | **Met — #107 (baseline), #108 (report-only CSP); enforcement pending the observation window.** |
| **L2-6** | **Logging and error handling** — generic errors, useful logs | V16.5.1, V16.2.5, V16.3.4 | A stack trace leaks internals; a silent 500 leaves the operator blind. Logs must never contain message bodies, e-mails or tokens. | Error boundary; one JSON object per event with route, status and error class only. | **Met — #110.** |

**Level 1** is represented by the controls in the
[ASVS checklist](asvs-checklist.md). The checklist is the applicable control
set for this application, not a transcription of all 70 Level 1 requirements:
chapters that do not describe this surface (for example OAuth/OIDC and WebRTC)
are recorded as scope decisions rather than pretended to be met. The checklist
also marks where a requirement is **not applicable** because the feature does
not exist (the contact form) or is **manual** because it lives in a dashboard
(Cloudflare, Coolify, the VPS).

**No certification claim.** Passing this program does not make HAY2010 "ASVS
Level 1 certified"; OWASP does not certify ASVS compliance. It means the named
controls have evidence, and the gaps are visible.

---

## 4. Scope

### 4.1 Application, repository and CI — the enforcement scope

These controls belong in the application, the repository or CI: when they are
working, a failure blocks a merge, an image, a deploy or a release. The Status
column says whether that is true today.

| Area | What is enforced | Where | Status |
|---|---|---|---|
| Application auth, sessions and roles | Better Auth staff sign-in, Payload access functions, session revocation, publication and rights gates | `collections/`, `access/`, `lib/auth/`, `components/admin/auth/`, `lib/content/`, `tests/cms/**` | Partly operating; allowlisted staff sign-in and hardening |
| Browser surface | Header contract on document and static responses; CSP report-only then enforced | `proxy.ts`, `next.config.ts` | Implemented #107/#108 (CSP report-only; enforcement pending) |
| Errors and logs | Stable error page; one JSON log line per event; no PII | `app/`, error boundary | Implemented #110 |
| Merge gate | One required check `CI required` aggregating verification and CMS acceptance; docs-only skips count as a pass; image requires both; the `Protect main` ruleset enforces the check on an up-to-date branch | `.github/workflows/ci.yml`, `main` ruleset `Protect main` | **Enforced 2026-12-13** — job #115, ruleset #117 ([evidence](evidence/2026-12-13-main-ruleset.md)) |
| Deploy and rollback | One queue, no push cancellation, served-version assertion, honest unconfigured state | `.github/workflows/ci.yml`, `rollback.yml` | Implemented #118–#120 |
| Dependencies and secrets | Runtime-reachable high/critical advisories block; gitleaks; dated waivers; grouped updates; CodeQL; secret scanning and push protection | CI, `.github/dependabot.yml`, register | Partly operating: #113 records CodeQL, Dependabot alerts/security updates and secret scanning/push protection; #121–#123 implemented |
| Image and build | Digest-pinned bases and pinned runtime; image scan; SBOM and attestation; bounded GHCR retention | `Dockerfile`, `docker-compose.yml`, workflows | Implemented #111, #124–#126 (scan/retention first runs pending an image) |
| Espace client surface (post-Phase 1, #179) | Separate client identity domain and cookie namespace; invite-only membership; read-only, organisation-scoped portal and Odoo source; fail-closed `disabled` default; noindex/no-store; privacy policy and cookie disclosure; runtime secrets only | `lib/auth/client-*`, `collections/Client*.ts`, `lib/client-portal/`, `app/(client)/`, `proxy.ts`, `lib/legal/`, `tests/cms/client-auth.test.ts`, `tests/http/espace-client-*.test.ts` | Implemented and verified against the fixture source, loopback Odoo JSON-2 fake and real Postgres CMS stack (#182–#186); **production enablement pending** real-Odoo staging, privacy/CNDP confirmation and the Cloudflare rule (see §4.5) |

### 4.2 Verified quarterly from the dashboards

These controls cannot be proven from the repository. They are verified by a
named person, on a dated checklist, with the raw export or screenshot kept in a
private store. The checklist is in the repository; the evidence is not, because
it contains account identifiers, hostnames and tenant details.

| Check | Why it is dashboard-only | Evidence path | Owner |
|---|---|---|---|
| Cloudflare Access on the back office | Access applications, policies and session duration live in Cloudflare | [Quarterly checklist](quarterly-checklist.md), check INF-1 | Developer + HAY2010 owner |
| WAF and rate-limit rules | Rules are dashboard objects; the contact-form rule is not armed while the form is deferred | Checklist INF-2 | Developer |
| Coolify two-factor and exposure | Dashboard accounts, 2FA and host exposure live in Coolify and the VPS | Checklist INF-3 | Developer |
| SSH and firewall | Keys, password-auth setting, UFW/security-group rules and updates live on the host | Checklist INF-4 | Developer |
| R2 token scope | R2 API tokens are dashboard-only; the operator token is not a repository value | Checklist INF-5 | Developer + HAY2010 owner |
| Container options | Coolify's own container settings sit beside the repository compose file | Checklist INF-6 | Developer |

**Access is a hard Phase 1 gate.** If the Access application in front of the
back office cannot be demonstrated on the checklist with a date and a signature,
the public release does not open. That is not a merge-blocking condition; it is
a launch-blocking one.

### 4.3 Legal launch list owned by HAY2010

Legal items are not code work and are not presented as security controls. They
are tracked so they cannot hide inside a technical checklist.

| Item | Owner | Last recorded status | Source |
|---|---|---|---|
| CNDP **F-211** contact declaration | HAY2010 owner, with developer-prepared annexes | Not filed (2026-11-09) | [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) |
| CNDP **F-113** recruitment authorization | HAY2010 owner | Not filed (2026-11-09); careers route stays email-only and does not invite CVs until it exists | Same |
| CNDP **F-118** transfer authorization | HAY2010 owner | Not filed (2026-11-09) | Same |
| Privacy policy and rights contact | HAY2010 owner + counsel | Draft/plan; counsel review before launch | [`analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) |
| Espace client processing and the two client cookies | HAY2010 owner + counsel / CNDP | Repository-side review recorded 2026-12-23 ([privacy review](../legal/2026-12-23-espace-client-privacy-review.md)); **HAY2010/counsel/CNDP confirmation pending**; no receipt/authorization exists | [`cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) §2.4 |
| Publication rules (see §9) | HAY2010 owner / Administrateur | Operating, unchanged by this program | ADR-0002, ADR-0004, ADR-0005 |

The legal list may block launch. It never blocks a pull request. A green CI run
is not evidence that HAY2010 may publish personal data.

### 4.4 Explicitly out of scope

- **The contact form itself**, Turnstile, mail transport, rate limiting and
  submission storage. Phase 1 ships no new public input surface; the form is a
  later release with its own spec.
- **In-app MFA or TOTP.** Cloudflare Access is the second factor.
- **HSTS `preload`.** The ramp starts at five minutes and stops at one year with
  `includeSubDomains`; preload is irreversible and is not used.
- **Paid scanners, hosted monitoring or any new vendor.** See §7.
- **Terraform or other infrastructure-as-code** for Cloudflare and Coolify.
- **A read-only container root filesystem** before it has been tested on
  staging. It is a follow-up, not a Phase 1 claim.
- **A coverage percentage.** The suite is acceptance and architecture testing; a
  line-coverage target would reward the wrong tests.
- **Any change to the Payload content model**, collections, globals, fields,
  migrations or the public media design of ADR-0004.

### 4.5 Espace client — post-Phase-1 scope and threat note (#179/#186)

The Espace client is a post-Phase-1, read-only client area and is **not** a
reopening of the Phase 1 gates. It is in scope of this program from 2026-12-23
because it is a second authenticated surface and reads client documents from
Odoo. The decisions are in [ADR-0011](../adr/0011-espace-client.md); the domain
terms are in [GLOSSARY.md](../../GLOSSARY.md).

| Aspect | Control in the codebase | Verification path |
|---|---|---|
| Separate identity domain | Standalone `betterAuth()` at `/api/client-auth`, cookie prefix `hay2010-client`, manual `client_organizations`, `client_users`, `client_sessions`, `client_accounts`, `client_verifications` collections — never `users` or the staff `/api/auth` plugin | [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts), [`lib/auth/client-policy.ts`](../../lib/auth/client-policy.ts), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) |
| Invite-only access | `disableSignUp` + `disableImplicitSignUp`, `validateUserInfo` / create hook, active contact in an active organisation required at sign-in; no public link, no self-service reset | Same + [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts) |
| Session parity | 8 h absolute (`CLIENT_SESSION_LIFETIME_SECONDS = 28800`), no sliding refresh, `Secure`/`HttpOnly`/`SameSite=Lax`; last-used cookie display only | [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) |
| Revocation | Deactivating a contact, changing its organisation, deactivating the organisation or deleting the contact revokes live `client_sessions`; reactivation does not restore them | [`collections/ClientUsers.ts`](../../collections/ClientUsers.ts), [`collections/ClientOrganizations.ts`](../../collections/ClientOrganizations.ts), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) |
| Lockout / unlock | Five failed password attempts lock for ten minutes; unified non-enumerating 401; developer-only `POST /api/client_users/unlock`; owner/editor 403 | [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts), [`tests/cms/client-auth.test.ts`](../../tests/cms/client-auth.test.ts) |
| Read-only, org-bound source | One `ClientPortalSource` seam; organisation reference derived from the active contact/session, never from the URL; Odoo provider re-checks organisation, exact returned dossier ID, sharing and revocation on detail/download; no write method; malformed/foreign/mismatched/unshared → 404; upstream failure → safe 503, never fixture fallback | [`lib/client-portal/`](../../lib/client-portal/), [`tests/client-portal-source.contract.ts`](../../tests/client-portal-source.contract.ts), [`tests/client-portal-odoo.test.ts`](../../tests/client-portal-odoo.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts) |
| Runtime fail-closed default | `CLIENT_PORTAL_SOURCE=disabled` in the committed template; `fixture` refused in production; missing/invalid Odoo connection is portal-local (portal 404, no cookie, no link; public site keeps serving); unknown source or `fixture`-in-production invalidates Runtime Config globally (portal page renders fail closed through the 500 error boundary with no portal content/cookie, portal/auth APIs answer 404, public site non-200, `/api/health` 503 `checks.config=error`); Odoo config validated in `lib/runtime-config.ts` with secret-free issues | [`lib/runtime-config.ts`](../../lib/runtime-config.ts), [`tests/runtime-config.test.ts`](../../tests/runtime-config.test.ts), [`tests/client-auth-config.test.ts`](../../tests/client-auth-config.test.ts), `scripts/test-http.mjs` boots |
| Private-by-default surface | Dynamic, `Cache-Control: no-store, private`, `X-Robots-Tag: noindex, nofollow`, absent from sitemap and public navigation; no analytics/tracker; existing security headers/CSP still applied | `proxy.ts`, [`tests/http/espace-client-fixture.test.ts`](../../tests/http/espace-client-fixture.test.ts), [`tests/http/espace-client-odoo.test.ts`](../../tests/http/espace-client-odoo.test.ts), [`tests/http/espace-client-disabled.test.ts`](../../tests/http/espace-client-disabled.test.ts) |
| Secrets and credentials | Developer-only write-only password virtual field + operator CLI; passwords hashed by Better Auth, never readable/printed; `ODOO_API_KEY`/`CLIENT_AUTH_SECRET` runtime-only, distinct, never baked or logged; compose passes them without exposing them; Docker build scrubs them | [`collections/ClientUsers.ts`](../../collections/ClientUsers.ts), [`scripts/create-client-contact.ts`](../../scripts/create-client-contact.ts), [`tests/architecture.test.ts`](../../tests/architecture.test.ts), [`tests/runtime-config.test.ts`](../../tests/runtime-config.test.ts), `scripts/verify-compose.mjs` |
| Privacy / CNDP gate | Espace client processing §2.6 and two client cookies in §7 of the code-owned policy; dated repository-side review; **HAY2010/counsel/CNDP confirmation, real-Odoo staging and Cloudflare rule remain manual pre-enablement gates** | [`lib/legal/politique-de-confidentialite.ts`](../../lib/legal/politique-de-confidentialite.ts), [`tests/http/legal.test.ts`](../../tests/http/legal.test.ts), [privacy review](../legal/2026-12-23-espace-client-privacy-review.md), [`external-steps.md`](../ops/external-steps.md) §7 |

**Not claimed:** the loopback JSON-2 fake is not a real Odoo instance; the
repository-side legal review is not Moroccan counsel advice, a CNDP filing or a
CNDP decision; no Cloudflare rate-limit rule is configured by this repository.
The production posture therefore remains `disabled` until those manual gates
are recorded, and this program does not claim the Espace client is launched.

---

## 5. What blocks and what reports

The distinction is the point of the program. A signal that reports is useful; a
signal that blocks is a gate. A signal that only turns green is neither.

| Signal | Kind | Blocks what? | Where it lives | Status on 2026-12-13 |
|---|---|---|---|---|
| `CI required` aggregate: typecheck, lint, HTTP acceptance, CMS acceptance | **Gate** | A merge to `main` | `ci.yml` job + `main` ruleset | **Enforced 2026-12-13** — job #115, `Protect main` ruleset #117 (id 29416178); [evidence](evidence/2026-12-13-main-ruleset.md) |
| `image` job requires verification and CMS acceptance | **Gate** | Publishing an image | `ci.yml` | Implemented #114 |
| Deploy asserts `/api/health.version` equals the commit | **Gate** | A deploy reporting success | `ci.yml` deploy | Implemented #119 |
| Unconfigured deploy reports `skipped`; watchdog fails after its deadline | **Honest signal** | A false green deploy/backup | `ci.yml`, `backup.yml` | Implemented #120 |
| Runtime-reachable high/critical advisory (`npm audit --omit=dev`) | **Gate** | A merge, unless a valid waiver exists | CI + [waiver register](waiver-register.md) | Implemented #122/#123: the validator and the runtime-reachability audit gate run in `CI required` |
| gitleaks and secret scanning with push protection | **Gate** | A merge / a pushed secret | CI + repository settings | Implemented — secret scanning/push protection (#113) and gitleaks in `CI required` (#123) |
| Dependabot grouped updates; seven-day merge-or-waive rule | **Report** | Nothing directly; an unmerged PR is visible | `.github/dependabot.yml` | Implemented #121 |
| Full development-tree audit | **Report** | Nothing | CI log | Implemented #123 (full development tree reported, never gated) |
| CodeQL on pull requests and weekly | **Report** | Nothing by default; alerts are triaged | GitHub code scanning | Operating since 2026-12-13 (#113); 6 initial results to triage |
| Trivy image scan and OpenSSF Scorecard | **Report for 30 days, then gate** | After the observation window, high/critical findings with an available fix | Scheduled workflow | Implemented #124 (report-only until 2027-01-12) |
| SBOM and artifact attestation per image | **Evidence** | Nothing | Image metadata | Implemented #125 |
| GHCR retention keeping at least ten versions | **Operational** | Nothing; protects rollback targets | Scheduled workflow | Implemented #126 |
| Quarterly infrastructure checklist | **Evidence** | Nothing in CI; Access failure blocks Phase 1 launch | [Quarterly checklist](quarterly-checklist.md) | Template created by this ticket |
| CNDP filings and legal items | **Launch list** | Public launch, by HAY2010 decision | Legal plan | HAY2010-owned |

**The blocking split in one sentence:** the merge gate, the dependency gate, the
secret gate and the served-version assertion must be able to stop a change; the
scanners, the dashboard checks, the SBOM and the legal list must be able to
inform a human, and only the ones with a stated observation window graduate to
blocking.

**Why the scanners start report-only.** A scanner that blocks on its first run
teaches the team to bypass it. Trivy and Scorecard therefore run report-only for
30 days; after that, high and critical findings with an available fix block.
The observation window is part of the control, not a loophole: it has an end
date and the end date is reviewed.

**Why the audit gate is reachability-aware.** A build-only tool cannot be
reached by an attacker through a request. Blocking every advisory in the
development tree would make the gate noisy and train people to ignore it. High
and critical advisories in runtime-reachable packages block; a build-only
package needs a dated, owned waiver. The full development tree is still
reported, never silently ignored.

---

## 6. Vocabulary

These are implementation words. They are defined here once so the documents,
the workflows and the validator use them the same way. They are **not** domain
language; `GLOSSARY.md` is unchanged.

**Control** — a check that something is true, with an owner and a way to fail.
A control is not a paragraph in a document. Example: "the admin session cookie
is `Secure`" is a control; "we care about cookies" is not.

**Gate** — a control that can stop a merge, an image, a deploy or a launch. A
gate must name what it blocks and where its result is read. Example:
`CI required` is a merge gate; the Access demonstration is a launch gate.

**Evidence** — the artefact that proves a control ran or was checked. Evidence
is reproducible: a command and its output, a test assertion, an HTTP header, a
screenshot with a date, or a signed checklist line. A claim without evidence is
a plan.

**Waiver** — a dated, owned exception to a gate. A waiver names the package and
advisory, explains why the risk is acceptable (usually build-only
reachability), names the owner, and expires within 90 days. An expired waiver
fails the build; it does not become a permanent exception. The format and rules
are in the [waiver register](waiver-register.md).

**Planned** — the control is agreed and has a ticket, but it is not operating.
**Manual** — the control is verified by a dated human check because no
repository test can see it. **Met** — a reproducible evidence path exists and
is part of the current suite or a recorded run.
**Not applicable** — the surface does not exist (for example, form input while
the form is deferred).

---

## 7. Budget

**The budget is zero.** The program uses free tools only:

- GitHub-native features on a public repository: Actions, Dependabot, CodeQL,
  secret scanning, push protection, artifact attestations, code scanning
  alerts, and the ruleset.
- Open-source and free scanners: Trivy, gitleaks, OpenSSF Scorecard.
- Cloudflare and Coolify features already included in the accounts HAY2010
  uses: Access, WAF, R2 tokens, Coolify's own 2FA and container options.
- The existing private evidence store (the owner's drive/password manager) for
  raw quarterly exports. No new subscription is created for it.

No paid scanner, no hosted error monitor, no log vendor, no preview environment
service. If a paid tool becomes necessary, it needs a new decision record, a
named owner and a budget line — not a quiet addition to a workflow. The rule
exists because a tool nobody pays for is a tool nobody maintains.

---

## 8. Quarterly practice

The infrastructure is dashboard-only, so the repository records the **check**,
not the tenant data.

1. **Cadence.** Complete the [quarterly checklist](quarterly-checklist.md)
   within the first ten business days of January, April, July and October. A
   quarter with no record is not "clean"; it is unverified.
2. **Who signs.** The developer performs the checks; the HAY2010 owner signs the
   quarter. One person may hold both roles at handover, but the checklist still
   records both names separately so the gap is visible.
3. **Where the evidence lives.** Raw exports, screenshots, API responses and
   account identifiers stay in the private evidence store. The repository
   records the date, the check, the result, a private evidence reference and the
   signature — never the raw object.
4. **What happens on a fail.** A failed check opens an action with an owner and
   a date. It cannot be closed by writing "known" beside it. A failed Access
   check is a Phase 1 launch blocker.
5. **What is not duplicated.** The restore rehearsal stays in
   [`docs/ops/runbook.md`](../ops/runbook.md) §5 and keeps its own record. The
   security checklist links to it rather than copying the output.
6. **Review.** The program note, the ASVS checklist and the threat order are
   reviewed at least once a year, and whenever a new public surface, dependency
   class, host or processor is added. The waiver register is reviewed on every
   waiver's `review` date.

---

## 9. Governance boundaries — unchanged by this program

This program verifies existing governance. It does not reopen it.

| Rule | Status | Authority |
|---|---|---|
| **Élément conditionné** eligibility is derived from recorded Preuves; a fact, figure, name or Qualification is public only when its requirements are complete and unexpired. | **Unchanged.** | [ADR-0005](../adr/0005-phase-1-conditioned-element-eligibility.md); [Registre des faits](../company/facts-register.md) |
| **Preuve documentaire** is recorded by the **Administrateur** in the back office; the repository records references, not the document. | **Unchanged.** | [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) |
| **Droits sur l'image** is `en attente` / `validés` / `retirés`; only `validés` lets an image illustrate a published page, and withdrawing it deletes the objects. | **Unchanged.** | [ADR-0004](../adr/0004-public-r2-media-with-delete-on-revocation.md) |
| **Contact form** | **Deferred.** Phase 1 ships no new public input surface; the forms document is a target design and the email fallback is the Phase 1 surface. | Spec #104; [`docs/forms/contact-careers-forms.md`](../forms/contact-careers-forms.md) |
| **Content model / migrations** | **Unchanged.** No collection, global, field or migration is added by this program. | Spec #104 contracts |

If a security ticket appears to require changing one of these rules, it is not a
security ticket: it is a governance change and needs its own decision record
and the **Administrateur**'s sign-off.

---

## 10. Where the program stands, and what happens next

**As of 2026-12-13 the program is adopted and partly delivered.** The controls
with executable evidence today are the published-only read model, role and
field access, session revocation on deactivation, the stable 404, the
repository automation settings recorded by #113, and the
backup/restore rehearsal. The browser headers, CSP, `Secure` cookie, secret
floor, error page and structured logs, the required check, the dependency and
secret gates, the image scanning and the quarterly practice are planned with
tickets. The checklist is deliberately not greener than the repository.

| Ticket | What it makes real | Status |
|---|---|---|
| #105 | Release path: the image smoke test stops failing on a passing assertion | Landed 2026-12-13 |
| #107 | Baseline security headers and HSTS at five minutes | Landed 2026-12-13 |
| #108 | Report-only CSP with a per-request nonce | Landed 2026-12-13 |
| #109 | `Secure` session cookie, eight-hour lifetime, CMS secret floor, lockout proof | Landed 2026-12-13 |
| #110 | Stable error page and structured logs without personal data | Landed 2026-12-13 |
| #111 | Pinned runtime and digest-pinned base images | Landed 2026-12-13 |
| #112 | Container capability drop, `no-new-privileges`, CPU/memory limits | Landed 2026-12-13 |
| #113 | CodeQL, Dependabot alerts, secret scanning and push protection | **Landed 2026-12-13**; evidence recorded, 6 CodeQL results to triage |
| #114 | CMS acceptance in the gate and parallel to verification | Landed 2026-12-13 |
| #115 | One required aggregate check named `CI required` | Landed 2026-12-13 |
| #116 | Documentation-only pull requests skip heavy jobs without blocking | Landed 2026-12-13 |
| #117 | `main` ruleset requiring `CI required` | **Landed 2026-12-13**; `Protect main` (id 29416178), evidence recorded |
| #118 | Deploy and rollback share one queue and never cancel | Landed 2026-12-13 |
| #119 | Served-version assertion after deploy | Landed 2026-12-13 |
| #120 | Unconfigured deploy and watchdog report honestly | Landed 2026-12-13 |
| #121 | Grouped weekly dependency updates | Landed 2026-12-13 |
| #122 | Waiver register validator | **Landed 2026-12-13**; the format and API are consumed by #123 |
| #123 | Runtime-reachability audit gate and gitleaks in the required check | Landed 2026-12-13 |
| #124 | Trivy and Scorecard on a schedule, report-only for 30 days | Landed 2026-12-13 |
| #125 | SBOM and artifact attestation per image | Landed 2026-12-13 |
| #126 | GHCR retention keeping at least ten versions | Landed 2026-12-13 |
| #106 | **This program, the checklist, the register, the quarterly template and the two claim corrections** | **This ticket** |
| #179–#186 | Espace client: separate client identity domain, invite-only read-only portal, Odoo `ClientPortalSource` adapter, privacy/cookies, runbook/handover, security evidence | #182–#185 merged; **#186** adds production enablement docs, privacy disclosure and acceptance with the manual activation gate still open; default stays `disabled` |

**Definition of done for the program.** When a ticket lands, its author updates
the matching row in the [ASVS checklist](asvs-checklist.md) with the evidence
that actually ran. A control moves to **Met** only when the evidence is
reproducible from a clean checkout. Code that merged without its test or
workflow is **Partial**, not Met. The program is done when every row is Met,
Manual with a dated record, or Not applicable — never "assumed".
