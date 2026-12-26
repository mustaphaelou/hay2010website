# Phase 1 security is a verified program, not a claims document

Status: accepted (2026-12-13). Does not amend
[ADR-0002](0002-referentiel-editorial-and-admin-evidence-governance.md),
[ADR-0004](0004-public-r2-media-with-delete-on-revocation.md) or
[ADR-0005](0005-phase-1-conditioned-element-eligibility.md).

The repository could not prove the site was safe to launch. On 2026-12-13
`main` had no branch protection and no ruleset, so no CI check could block a
merge; the image smoke test failed on a passing assertion on most `main`
pushes; the deploy job and the backup watchdog reported success while doing
nothing; no browser security header was sent even though a forms document said
CSP, HSTS, frame protection, referrer policy and permissions policy were
implemented; the admin session cookie was issued with `Secure` off; the CMS
secret was validated for presence only; `npm audit --omit=dev` reported 24
advisories, 6 critical, while CI ran `npm ci --no-audit`; and uncaught render
errors fell through to the framework's default 500 page with no log. Those
signals are not a security posture; they are a set of green checks that cannot
fail. ["A control that cannot fail is documentation"](https://github.com/mustaphaelou/hay2010website/issues/104)
is the acceptance test this ADR adopts.

**Decision.** HAY2010 adopts a Phase 1 security program with five parts.
(1) **Standard:** OWASP ASVS 5.0.0 Level 1 across the application, plus six
Level 2 controls — authentication, session management, access control, input
validation, security headers, logging and error handling. (2) **One gate:** the
required check `CI required` aggregates verification and CMS acceptance, a push
never cancels a deploy, and a deploy succeeds only when `/api/health.version`
equals the commit. (3) **Browser hardening:** one declared header contract,
HSTS ramping from five minutes to one year without `preload`, CSP report-only
first with a per-request nonce, `Secure`/`HttpOnly`/`SameSite=Lax` eight-hour
sessions, a secret floor, a stable error page and one JSON log line per event
with no personal data. (4) **Supply chain:** grouped weekly Dependabot updates,
a runtime-reachability-aware audit gate, dated waivers with a 90-day maximum,
secret scanning with push protection plus gitleaks, CodeQL, digest-pinned bases
and runtime, image scanning, SBOM and attestation, and GHCR retention of at
least ten versions. (5) **Quarterly verification:** a dated checklist for the
dashboard-only infrastructure — Cloudflare Access, WAF and rate limits, Coolify
two-factor and exposure, SSH and firewall, R2 token scope and container options
— with raw exports kept private. The threat order is back office first,
dependency/supply chain second, contact-form abuse third only when the form
ships; data leak and outage are verified through ADR-0004 and the backup design,
not redesigned here. The budget is zero: GitHub-native features, Cloudflare and
Coolify features already in use, and open-source scanners only.

The program note is the operating document, the ASVS checklist is the live
status and evidence register, the waiver register is the machine-readable
exception format, and the quarterly checklist is the dated infrastructure
record: [program](../security/security-program.md),
[ASVS checklist](../security/asvs-checklist.md),
[waiver register](../security/waiver-register.md) and
[quarterly checklist](../security/quarterly-checklist.md).
No control is claimed because it appears in a plan: a control is either
**Met** with a reproducible evidence path, **Manual** with a dated record, or
**Planned** with a ticket. The ASVS checklist is deliberately not greener than
the repository.

**Trade-offs.** The gate is only genuinely blocking once the `main` ruleset
exists (#117); until then the documents say "intended", not "enforced", because
a false claim about the gate is the failure this program exists to stop. Access
is a launch gate, not a merge gate: it must be demonstrated with dated evidence
before the public release opens, and it is checked quarterly rather than on
every pull request. Trivy and Scorecard run report-only for 30 days before they
block, because a scanner that blocks on its first noisy run teaches the team to
bypass it; the observation window has an end date. The audit gate is
reachability-aware: a build-only advisory needs a waiver, which is visible,
owned and expires, instead of a blanket ignore that never does. A waiver is at
most 90 days; renewing means editing the same entry, not adding a second one.
HSTS starts at five minutes because a bad header must be recoverable; `preload`
is rejected because it is effectively irreversible. The read-only container
root filesystem waits for a staging test rather than shipping an untested
hardening option. The ruleset allows an audited admin bypass; that is a
deliberate escape hatch for a one-person operation, not an unrecorded one.
There is no coverage percentage: the suite is acceptance and architecture
testing, and a line-coverage target would reward the wrong tests.

**Rejected alternatives.**

- **Paid scanners or a hosted security/monitoring service.** Rejected on the
  zero budget and because the repository already has free, native equivalents
  for the controls it needs. A paid tool would need a new ADR with a named
  owner and a budget line.
- **In-app MFA or TOTP.** Rejected: it adds an authentication factor, a
  recovery flow and a new failure mode inside the application. Cloudflare
  Access is the second factor and sits in front of the whole back office,
  including Payload's login.
- **Terraform or infrastructure-as-code for Cloudflare and Coolify.** Rejected:
  the infrastructure is one VPS, one application and a handful of dashboard
  objects; a state file would be a new secret to protect, and both providers
  are dashboard-first. The exact `gh api` commands for the repository settings,
  and the dated checklist for the dashboard, are the auditable record instead.
- **A read-only container root filesystem now.** Rejected for Phase 1: it must
  be tested on staging first; the image has not been proven read-only-safe. It
  is a follow-up, not a claim.
- **A line-coverage target.** Rejected: this suite tests served documents,
  headers, cookies, workflow semantics and access decisions. A percentage
  encourages tests that execute lines rather than tests that can fail.
- **Sentry or an equivalent hosted error monitor.** Rejected before launch: it
  is a new vendor and a new data processor for a site with no public input. The
  error boundary and structured logs provide the diagnostic signal; revisit
  after launch only with evidence of a need.
- **HSTS `preload`.** Rejected: removal from the preload list is slow and
  outside HAY2010's control. The ramp stops at one year with `includeSubDomains`.
- **A merge queue.** Rejected: GitHub merge queues are not available to
  user-owned repositories. The strict "require branches to be up to date"
  setting plus linear history is the substitute.
- **Workflow-level path filters for documentation-only changes.** Rejected: a
  workflow skipped by a path filter leaves its required check pending forever.
  Documentation-only detection is a job-level condition that reports `skipped`,
  which a required check accepts.
- **Shipping the contact form in Phase 1.** Rejected: the form is the largest
  public input surface the site would have and its legal gate (F-211) is not
  filed. Phase 1 keeps the email fallback; the form returns in a later release
  with its own spec.
- **Changing the Payload schema to store security state.** Rejected: #104
  freezes collections, globals, fields and migrations. The program uses code,
  configuration, workflows and dated documents; it adds no schema.
- **`cosign` / a second signature system.** Rejected: the public-repository
  build already publishes provenance, and nothing verifies a signature at
  deploy. Adding a signature with no consumer is ceremony, not control.

**Consequences.** The security documents now distinguish enforced, verified,
reported and planned controls, and the two documents that claimed controls that
did not exist are corrected: the forms document describes headers and the
audit as target work tracked in #107/#108/#123, and the deployment document
describes `CI required` as the intended blocking check, enforced only once the
ruleset exists (#117). The publication rule for an **Élément conditionné**, the
**Preuve documentaire** workflow, the **Droits sur l'image** state and the
public media design of ADR-0004 are unchanged; this program verifies them, it
does not reopen them. The contact form stays deferred, so Phase 1 ships no new
public input surface. The program is reviewed annually, after a new public
surface, dependency class, host or processor, and whenever a waiver's review
date arrives. A future change to the standard (for example ASVS 5.1) or to the
zero-budget rule is a new ADR, not an edit to this one.
