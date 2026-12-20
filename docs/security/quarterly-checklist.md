# Quarterly infrastructure security checklist

**Status:** template adopted 2026-12-13 (ticket #106). **No infrastructure
quarter has been completed yet.** The repository automation section has its
first dated record from #113 (2026-12-13); that is configuration evidence, not
a quarterly infrastructure run.
**Cadence:** within the first ten business days of January, April, July and
October. A quarter with no record is **unverified**, not clean.
**Who:** the developer performs the checks and records the evidence; the HAY2010
owner signs the quarter.
**Companion:** [security program](security-program.md) §4.2 and §8; the
[repository automation evidence](#4-repository-automation-evidence-appendix-for-113)
section is append-only and was opened by #113.

> **Raw exports and screenshots stay private.** They contain account
> identifiers, hostnames, tenant IDs, IP addresses and policy details. The
> repository records the date, the check, the result, an opaque private
> reference and the signature — never the raw object.

---

## 1. Rules

1. **One table per quarter.** Copy §2 into a new section, newest first. Do not
   delete or rewrite a completed quarter; a correction is a new line with the
   correcting date and a note.
2. **Every row gets a result.** Allowed values: `PASS`, `FAIL`, `N/A` (with a
   reason) or `NOT CHECKED` (which counts as a fail for the quarter). Never
   leave a result blank.
3. **A failure opens an action.** Record the owner and the target date in the
   quarter's action table. "Known" is not a result. A failed **INF-1 Access**
   check is a Phase 1 launch blocker.
4. **The signature means "I saw the evidence".** Type the name and the date;
   the signed export can live in the private store. The developer performs the
   check; the owner signs that it happened.
5. **Evidence references are opaque.** Use `SEC-<YYYY>-Q<N>-<CHECK>` (for
   example `SEC-2027-Q1-INF-2`). Do not put a token, password, e-mail address,
   tenant ID or full host URL in this file.
6. **Private store layout.** Keep the current and previous four quarters under
   `security/<YYYY>-Q<N>/` in the owner's private store, with one object per
   check named `<CHECK>-<YYYY-MM-DD>.<ext>`. A screenshot or a JSON/text export
   is acceptable; both must show the date and the setting.
7. **Two-person check where possible.** At handover, the developer and the
   owner should be able to reproduce each other's checks. If one person holds
   both roles, record both names separately so the gap is visible.

---

## 2. Quarter record template

Copy this block for each quarter. The first line is the quarter; the header
table identifies who checked and who signed.

```markdown
## <YYYY>-Q<N> — <period, e.g. 2027-01-01 to 2027-03-31>

| Completed on (UTC) | Performed by | Signed by (HAY2010 owner) | Private store root |
|---|---|---|---|
| `<YYYY-MM-DD>` | `<name / role>` | `<name / date>` | `security/<YYYY>-Q<N>/` |

| Date (UTC) | Check | Result | Evidence (private reference) | Signature |
|---|---|---|---|---|
| `<YYYY-MM-DD>` | **INF-1** — Cloudflare Access on the back office | `PASS / FAIL / N/A / NOT CHECKED` | `SEC-<YYYY>-Q<N>-INF-1` — one-line description | `<name>` |
| `<YYYY-MM-DD>` | **INF-2** — WAF and rate-limit rules | | `SEC-<YYYY>-Q<N>-INF-2` | |
| `<YYYY-MM-DD>` | **INF-3** — Coolify two-factor and exposure | | `SEC-<YYYY>-Q<N>-INF-3` | |
| `<YYYY-MM-DD>` | **INF-4** — SSH and firewall | | `SEC-<YYYY>-Q<N>-INF-4` | |
| `<YYYY-MM-DD>` | **INF-5** — R2 token scope | | `SEC-<YYYY>-Q<N>-INF-5` | |
| `<YYYY-MM-DD>` | **INF-6** — Container options | | `SEC-<YYYY>-Q<N>-INF-6` | |

### Actions from this quarter

| Action | Owner | Opened | Target date | Closed | Evidence |
|---|---|---|---|---|---|
| `<what failed>` | `<name>` | `<YYYY-MM-DD>` | `<YYYY-MM-DD>` | `<date / open>` | `SEC-<YYYY>-Q<N>-A1` |
```

---

## 3. What each check means

The check descriptions are the minimum. Add detail, but do not remove a step
because "it looked fine last quarter".

### INF-1 — Cloudflare Access on the back office

**Why:** Access is the second factor in front of the only authenticated surface
(L2-1 / V6.3.3). A password alone must never reach the Better Auth staff
sign-in page.

Check, in the Cloudflare dashboard and from an unauthenticated client:

- Access → Applications: an application covers the back-office host and the
  `/admin` path (and the admin API path if it is on the same host).
- The application has a **deny by default** policy; only the owner, the
  developer and the CI/monitoring service token are allowed.
- The session duration is the documented value (24 hours for the human policy).
- There is no `Bypass` policy and no "public" application.
- The identity provider is the documented one (one-time PIN and/or SSO), and
  the owner can complete a login from a phone.
- TLS mode for the back-office host is **Full (strict)** and the certificate is
  valid; there is no plain-HTTP fallback.
- From a private browser with no Access cookie, `GET /admin` returns the Access
  login (or a 302 to it), not the Better Auth sign-in page. From the CI path, the
  service token returns the expected response.
- The OAuth callback path `/api/auth/callback/*` is reachable for the providers
  enabled in the back office, so an allowlisted employee can complete a real
  Google/LinkedIn/Facebook sign-in after passing Access.
- The Access application is not attached only to staging or only to production;
  the host in scope is the one that serves the back office.

**Evidence:** screenshot of the application and its policy list, plus the
unauthenticated request/response. **Fail = Phase 1 launch blocker.**

### INF-2 — WAF and rate-limit rules

**Why:** Cloudflare is the first line for the future contact form and the
current edge. The rule set must match the phase: the form rule is not armed
while the form is deferred.

Check:

- WAF managed rules are enabled at the documented sensitivity.
- The zone's TLS mode is Full (strict) for the public host, and the edge
  certificate is valid and renewing.
- Rate-limit rules are listed with their path, threshold and action. While
  `FORMS_ENABLED=false`, no `POST /contact` rule is armed and no rule blocks a
  normal page read.
- The rules cover the back-office login path at a sensible threshold if the
  plan allows it; record the plan's current rule limit and the trade-off.
- No rule is in "log only" without a stated reason and an end date.
- The plan limits are recorded (number of rules), so a future change is visible.
- A request that should be blocked is blocked (or a test rule is used and
  removed), and a normal request is not.

**Evidence:** WAF rule list export and the blocked/allowed request results.

### INF-3 — Coolify two-factor and exposure

**Why:** Coolify can deploy, read environment variables and restart the site.
It is as sensitive as the back office.

Check:

- Two-factor authentication is enabled for **every** Coolify account, including
  the owner's and any second operator's. A new invite is not "done" until 2FA
  is enrolled.
- The dashboard is not publicly reachable without a protection layer: SSH
  tunnel, IP allowlist or Cloudflare Access. Test from an external network.
- TLS is valid on the dashboard host and the API endpoint.
- API tokens are scoped to the minimum abilities; there is no root token in
  use. The deploy token is write + deploy on the application, not instance-wide.
- Notifications are configured for deployment failure, backup failure and disk
  threshold, and a test notification reaches a human.
- Coolify and Docker versions are current enough to receive security fixes;
  read the release notes before upgrading.

**Evidence:** 2FA status per account (names redacted in the private store is
fine), external reachability test, token ability list, notification test.

### INF-4 — SSH and firewall

**Why:** The VPS is the last line behind Cloudflare. A public SSH password or an
open database port bypasses every application control.

Check:

- SSH accepts keys only: `PasswordAuthentication no`, no root password login.
  The developer and owner keys are the only authorized keys; a departed key is
  removed.
- The firewall (UFW or provider security group) exposes only the intended ports
  (22, 80, 443; the Coolify dashboard is not public). The database port is not
  reachable from the internet.
- Unattended upgrades are enabled, and a reboot-required state is handled.
- Fail2ban or the provider's equivalent is active if SSH is exposed.
- The host clock is synchronised (logs and dated evidence depend on it).
- No `.env`, dump or backup file is world-readable on the host.

**Evidence:** `sshd -T` excerpt (redact keys), firewall rule list, update
status, clock status.

### INF-5 — R2 token scope

**Why:** R2 tokens are the only way to read the public media bucket and the
private backup bucket. An account-wide token turns one leak into the whole
account.

Check:

- The media token is scoped to the `hay2010` bucket only, with the minimum
  permission needed (Object Read & Write; no admin).
- The backup watchdog token is **read-only** and scoped to
  `hay2010-backups` only.
- No token is account-wide, no token is shared between the two buckets, and no
  token is stored in the repository or the image.
- Token creation dates and rotation dates are recorded; a token older than the
  documented rotation interval is rotated.
- The bucket's public access is the intended one: the media bucket is public
  only through its custom domain, the backup bucket is private and has no
  public domain.
- The operator token's current state is honest: if the production bridge
  credential is still in use, record it and its replacement date; the bridge
  secret is not the documented long-lived token.

**Evidence:** token list with names, bucket scope and permission (secrets
redacted), bucket public-access settings, rotation record.

### INF-6 — Container options

**Why:** The compose file is code, but Coolify has its own container settings.
Both must agree, and the runtime must be bounded.

Check:

- The image is referenced by digest (or the deploy tag resolves to the expected
  digest) and the runtime version is pinned.
- The container runs as a non-root user.
- `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]` and CPU/memory
  limits are present in the compose path; on the Coolify path, the equivalent
  options are set in the dashboard and recorded.
- No privileged mode, no host network, no Docker socket mount.
- The health check is active and the container is healthy after a deploy.
- A read-only root filesystem is **not** claimed unless it has been tested on
  staging; record its current state explicitly (`read-only: no — deferred`).
- No migration runs automatically on start; the migrator is a separate,
  explicit step.
- The container's environment does not expose a secret to the build log or the
  image history.

**Evidence:** compose excerpt, Coolify container settings screenshot, health
status, `docker inspect` excerpt (secrets redacted), migration config.

---

## 4. Repository automation evidence (appendix for #113)

This section records the API-observable repository settings that are not
dashboard checks. It was opened by ticket #113 on 2026-12-13; rows for #117
(the `main` ruleset), #123 (gitleaks) and #124 (Trivy and Scorecard) are
attributed to those tickets.

### 2026-12-13 — repository automation (#113)

| Date (UTC) | Check | Result | Evidence | Recorded by |
|---|---|---|---|---|
| 2026-12-13 | **CodeQL default setup** — JavaScript/TypeScript, pull requests and weekly | Configured; setup run succeeded and the first analysis uploaded. The first analysis reported 6 results; triaging them is separate work, not a clean bill. | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) | #113 |
| 2026-12-13 | **Dependabot alerts and security updates** | Alerts enabled; automated security fixes enabled and not paused; Dependabot opened its first update pull requests. Grouped weekly version updates remain #121. | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) | #113 |
| 2026-12-13 | **Secret scanning and push protection** | Secret scanning and push protection confirmed on. Generic (non-provider) patterns and validity checks are blocked by the repository plan because it is user-owned, not organization-owned; the dashboard steps are recorded. | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) | #113 |

The raw API responses, exact commands and status codes are in the evidence file.
The settings were read back after each write; the file records the initial and
final state. Do not infer a clean scan from a configured scanner: the CodeQL
analysis has findings of its own, and the blocked plan features stay visibly
blocked rather than being claimed as enabled.

### Pending rows

| Check | Owner ticket | Status |
|---|---|---|
| gitleaks covers non-provider patterns in the required check | #123 | Pending |
| Trivy image scan and OpenSSF Scorecard | #124 | Pending |
| Grouped weekly Dependabot version updates and the auto-merge rule | #121 | Pending |

Do not overwrite a recorded row; add a new dated row when a setting changes. Do
not paste a token, a secret value or a full webhook URL. This is evidence of
configuration, not proof that a scanner found nothing; findings belong in the
scanner's own alert list.

### 2026-12-13 — main branch ruleset (#117)

| Date (UTC) | Check | Result | Evidence | Recorded by |
|---|---|---|---|---|
| 2026-12-13 | **`main` ruleset** — `Protect main` (id `29416178`), enforcement `active` | `GET /rules/branches/main` reports all five rules for `refs/heads/main`: `required_status_checks` (context `CI required`, strict up-to-date), `pull_request` (0 required approvals), `required_linear_history`, `non_fast_forward`, `deletion`. A temporary no-bypass probe ruleset refused the force push (`422 Cannot force-push to this branch`) and the branch delete (`422 Cannot delete this branch`); a pull request with a failing `CI required` stayed blocked while a passing one is mergeable. Administrator bypass is allowed and audited. | [2026-12-13-main-ruleset.md](evidence/2026-12-13-main-ruleset.md) | #117 |

The ruleset is repository configuration, so the evidence is the API state, the
refusals and the pull-request observation, replayed with `gh api`. Do not
force-push or delete `main` to test it: the probe uses a temporary branch and a
temporary ruleset instead.

---

## 5. Completed quarters

None yet. The first completed quarter is appended here, newest first, using the
template in §2. The absence of a quarter is itself a finding: it means the
infrastructure was not verified, not that it was fine. The dated repository
automation record in §4 is not a substitute for an infrastructure quarter.
