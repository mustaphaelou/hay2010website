# HAY2010 operations runbook

**Status:** first deployment target decided — `docs/hosting/deployment-decision.md`.
**Scope:** what a second operator needs to run, deploy, roll back, back up, restore
and hand over the site without the original developer.
**This file contains no secret.** Real secrets are in Coolify (runtime) and
GitHub Actions (deploy/backup); their location is recorded here, never their value.

---

## 1. Ownership and where things live

Recorded at handover; fill in and keep the filled copy **outside the repository**
if it contains personal contact details. The written confirmation — titulaire réel de chaque actif,
comptes à énumérer, accès délégué, rotation et signature — is the template
[`docs/handover/ownership.md`](../handover/ownership.md); it must be completed, verified and signed.
The table below is the operational summary, not the legal record. Inventory of what must exist:

| Item | Owner | Where it lives | Access |
|---|---|---|---|
| Domain `hay2010.ma` | HAY2010 | NINDO HOST registrar | owner + developer |
| Cloudflare zone `hay2010.ma` | HAY2010 | Cloudflare account (HAY2010) | owner + developer |
| VPS (Coolify) | developer for first deployment (written agreement); target HAY2010 | Hetzner/provider account | developer, SSH keys only |
| Coolify dashboard | developer | `<VPS host>:<port>` behind SSH tunnel / Access | developer + owner |
| Postgres `hay2010-postgres` | HAY2010 (data) | Coolify database resource, internal network only | via Coolify |
| R2 `hay2010` (public, **not** versioned; revocation deletes) | HAY2010 | Cloudflare R2 | owner + developer |
| R2 `hay2010-backups` (private) | HAY2010 | Cloudflare R2 | owner + developer |
| GitHub repository | developer for now, HAY2010 at handoff | GitHub | owner + developer |
| GHCR package | GitHub repository | GitHub Packages | CI (`GITHUB_TOKEN`), VPS read token |
| SMTP / mailboxes | HAY2010 | HeberjaHiz cPanel (`mail.hay2010.ma`) | owner |

Exit path (decision §3.3): content exports as `pg_dump`/Payload JSON, media from R2,
DNS records, this repository and the image tags. The runbook must be usable
without the developer.

### Incident contacts (placeholders — fill at handover)

Names and channels are **not** stored in this public repository: they are completed in the signed
ownership record ([`docs/handover/ownership.md`](../handover/ownership.md)) and only the filled contact
block is copied here (or kept beside the printed runbook). The placeholders below are a reminder, not a
filled record.

| Role | Name | Channel |
|---|---|---|
| Technical owner (developer) | `<name>` | `<phone / email>` |
| HAY2010 owner | `<name>` | `<phone / email>` |
| VPS provider support | `<provider>` | `<support URL>` |
| Mail host (HeberjaHiz) | — | `<support URL>` |

Escalation: site down → developer; mail down → HAY2010 owner + HeberjaHiz;
Cloudflare account locked → HAY2010 owner (account holder).

---

## 2. Environments

| Environment | URL | Image tag | `SITE_ENV` |
|---|---|---|---|
| Staging | `https://staging.hay2010.ma` (Phase 0: temporary protected Coolify hostname) | full commit sha | `staging` |
| Production | later, #16 | full commit sha | unset / `production` |

Staging is protected by **Cloudflare Access** (owner + developer emails, one-time
PIN, 24 h session; decision §7) and is `noindex` twice over: Cloudflare Access
blocks crawlers and the app sends `X-Robots-Tag: noindex, nofollow` plus a
disallow-all `/robots.txt`. Do not weaken either.

A second operator's staging access = an Access policy entry + a Coolify account
(or the SSH tunnel + dashboard credentials). Access is managed in the Cloudflare
dashboard, not in this repository.

---

## 3. Environment variables

Names and purpose only; values are set in **Coolify → application → Environment
Variables** (runtime) and in **GitHub → Settings → Secrets and variables** (CI).
`.env.example` is the committed template.

| Variable | Scope | Purpose |
|---|---|---|
| `SITE_ENV` | runtime | `staging` = noindex + disallow-all robots; anything else = production |
| `FORMS_ENABLED` | runtime | forms kill switch, default `false`; P1 also has a code floor (`lib/runtime-config.ts`) |
| `NEXT_PUBLIC_SERVER_URL` | runtime (server-side only) | canonical site URL for metadata, sitemap, robots and Payload `serverURL` (#32), validated by `lib/runtime-config.ts`; change it in Coolify and restart — no image rebuild (#80) |
| `APP_VERSION` | image metadata (build arg on the `runner` stage only) | commit sha reported by `/api/health` as `version`; falls back to Coolify's `SOURCE_COMMIT`, then `dev` |
| `DATABASE_URL` | runtime secret | internal Postgres URL; absent in fixture mode |
| `PAYLOAD_SECRET` | runtime secret | Payload internal signing (#29); must be at least 32 characters with at least 12 different characters or the CMS refuses to start (#109) |
| `BETTER_AUTH_SECRET` | runtime secret | Better Auth staff sessions, OAuth state and last-used-method cookie signing. **Separate** from `PAYLOAD_SECRET`; same strength floor (32+ characters, 12+ distinct characters); the CMS refuses to start when missing or weak. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | runtime (optional) | Google/Gmail staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/google` |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | runtime (optional) | LinkedIn staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/linkedin` |
| `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | runtime (optional) | Facebook staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/facebook` |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | runtime secret | stable Server Action encryption |
| `REVALIDATE_SECRET` | runtime secret | bearer secret for the scheduled revalidation route (#32) |
| `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | runtime | R2 media bucket |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `MAIL_TO_CONTACT` | runtime secret | transactional mail / later contact form |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | runtime | keep unset while forms are disabled |

GitHub repository **secrets**: `COOLIFY_API_TOKEN`, `COOLIFY_APP_UUID`,
`R2_BACKUP_READ_KEY_ID`, `R2_BACKUP_READ_SECRET`, `CF_ACCESS_CLIENT_ID`,
`CF_ACCESS_CLIENT_SECRET`. **Variables**: `COOLIFY_API_URL`, `STAGING_URL`,
`STAGING_SMOKE_ENABLED`, `R2_BACKUP_ENDPOINT`, `R2_BACKUP_BUCKET`.

Rotate on handoff: Coolify API token, GHCR read token, R2 tokens, GitHub
secrets. Never put a value in an image build arg, a commit or a CI log.

### Staff accounts — bootstrap and recovery (Better Auth)

Since the Better Auth migration (`docs/adr/0010-better-auth-staff-sign-in.md`),
staff sign in through Better Auth: Google (Gmail), LinkedIn or Facebook, plus
e-mail/password for accounts that have a credential. Accounts are
**pre-provisioned** — there is no public sign-up, no create-first-user screen
and no `/api/users/first-register` route. Payload's local password strategy is
disabled; the `users` row is the staff allowlist. There is still **no email
adapter**, so no self-service password reset or magic-link sign-in: password
resets and lock lifts are performed by the developer.

**Bootstrap record — 2026-12-02 (historical).** The first production developer
account `developpeur@hay2010.ma` was created through Payload's
`/api/users/first-register`; its generated password is in the operator's local
`.env.prod-admin` (0600, never committed). That endpoint no longer exists after
the Better Auth migration: issue a fresh credential for the account with the
procedure below (or sign in socially), then treat the old password as retired.

**Fresh database (first deployment, or a recreated CMS database):**

1. Apply the migrations first (§4 and [`docs/build/cms.md`](../build/cms.md) §5).
2. Export the app environment from Coolify (at minimum `DATABASE_URL`,
   `PAYLOAD_SECRET`, `BETTER_AUTH_SECRET`, `NEXT_PUBLIC_SERVER_URL`) in a shell
   on the server, from a **full source checkout** (the standalone image has no
   Payload CLI). Create the **developer** account with the operator CLI:

   ```bash
   read -rs STAFF_INITIAL_PASSWORD && export STAFF_INITIAL_PASSWORD
   STAFF_EMAIL='developpeur@hay2010.ma' STAFF_NAME='Développeur' \
     STAFF_ROLE=developer npm run auth:create-user
   unset STAFF_INITIAL_PASSWORD
   ```

   The password (12–128 characters) is optional: without it the account exists
   for Google/LinkedIn/Facebook sign-in only. With it, the CLI stores only
   Better Auth's hash in the linked `accounts` row and never prints the
   password. The command is idempotent; re-running it with the same e-mail and
   a new `STAFF_INITIAL_PASSWORD` resets the credential.
3. Sign in at `https://<host>/admin/login` with one of the configured
   providers or the e-mail/password. Open **Comptes → Créer un compte** and
   create the **owner** account (**Rôle = Éditeur**): use the real e-mail
   address of the employee's Google/LinkedIn/Facebook account, keep **E-mail
   vérifié** checked and leave the password empty for social-only sign-in.
   Hand over the login method in person. For e-mail/password access, run
   `npm run auth:create-user` again with that e-mail and a one-time password, or
   `PATCH /api/users/:id` with `{ "password": "…" }` as the developer.
4. Optional contributor account (**Rôle = Contributeur**) — drafts only, unused
   at launch.
5. `npm run seed` on a development/staging database also creates three `.test`
   bootstrap accounts (`developpeur@`, `proprietaire@`, `contributeur@hay2010.test`)
   and their e-mail/password credentials. They exist to make a local CMS
   reproducible: **deactivate or delete them on any database that is not local**,
   and never publish the admin URL with a documented test password.
6. Register the exact callback URL at each provider that should be offered:
   `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/google` (or `linkedin`,
   `facebook`). Credentials live only in runtime env (`GOOGLE_CLIENT_ID`/
   `GOOGLE_CLIENT_SECRET`, `LINKEDIN_*`, `FACEBOOK_*`); both values or neither.

**Recovery:**

- **Lost password / no signed-in developer:** run the operator CLI from the
  server with `STAFF_EMAIL` and `STAFF_INITIAL_PASSWORD` set (step 2): it
  replaces the Better Auth credential without touching content or role.
- **Locked account (five failed logins, ten minutes):** wait ten minutes, or
  sign in as the developer and `POST /api/users/unlock` with
  `{ "email": "…" }` (the payload is the account e-mail). Deactivating then
  reactivating the account also clears sessions but not the lock — use unlock.
- **Deactivated account:** the developer re-enables **Actif** in Comptes.
  Existing sessions stay revoked; the employee signs in again.
- **Provider e-mail changed:** update the account e-mail in Comptes to the
  employee's new address at that provider. Remember that the account must have
  a staff role and be active to enter `/admin`.

Record the action in the ownership log and the real account list in
[`docs/handover/ownership.md`](../handover/ownership.md) §3; never in this
public repository.

Record the real account list in [`docs/handover/ownership.md`](../handover/ownership.md) §3; never in
this public repository.

---

## 4. Deploy and roll back

The pipeline and the manual commands are in [`docs/ops/deploy.md`](deploy.md).
Short version:

- merge to `main` → verify → ARM64 image `ghcr.io/mustaphaelou/hay2010website:<sha>`
  → Coolify PATCH tag + deploy + wait for the health check;
- rollback = pin the previous sha (Rollback workflow or Coolify UI) and redeploy,
  ~1–3 minutes including the image pull;
- verify with `GET /api/health` (`version` = the running sha).

**Migration rule:** take a dump before any migration-bearing deploy and run
migrations as an explicit pre-deploy step, never on app start. An image rollback
does not undo a migration; incompatible migrations require the pre-migration
dump. Details: `docs/ops/deploy.md` §4.

**A half-ready stack cannot look healthy.** Since the migration guard,
`/api/health` also proves the database carries the application schema
(`checks.schema`). On a database with no migration applied it answers **503**
with `"database":"ok","schema":"missing"`, the container shows `unhealthy`, and
nothing routes to it. Symptom to recognise: a deployment that is "healthy" but
404s every page means the schema was never migrated — run the migrator, no
restart needed.

### Bare VPS (this stack without Coolify)

Coolify routes with Traefik over the Compose network; a plain host needs the
opt-in proxy, which is the only service allowed to bind a host port:

```bash
docker compose up -d hay2010-postgres                 # wait for healthy
docker compose --profile migrate run --rm migrator    # after the backup
SITE_DOMAIN=<domain> docker compose --profile public up -d
```

`SITE_DOMAIN=:80` serves plain HTTP behind an external TLS terminator; Caddy
otherwise issues and renews the certificate itself (state in the `caddy_data`
volume). Set the `S3_*` variables before the first upload — without them media
lives inside the ephemeral `web` container and disappears on redeploy.

---

## 5. Backups

**Nightly job:** Coolify's native database backup schedule (decision §4.1/§4.5):
database `hay2010-postgres` → *Backups* → daily cron `0 0 * * *`, scope *Specific
databases → `hay2010`* (custom `pg_dump` format), **Enable S3** → storage
`hay2010-backups` (R2), retention 14 copies / 30 days / 10 GB, local retention 3,
`missing_backup_notification_days=2`. Configure Coolify notifications
(deployment failure, backup failure, disk threshold) so failures reach a human.

**GitHub Actions adds what CI is good at** (`.github/workflows/backup.yml`,
nightly 03:17 UTC):

1. **Rehearsal** — disposable `postgres:16-alpine` + `rclone serve s3` (a real
   S3 endpoint with SigV4, no container image to pull): dump → rclone upload →
   restore into a scratch database with a conflicting table → verify the rows.
   This proves the scripts still work, every night.
2. **Watchdog** — reads the real R2 bucket with a read-only token and fails when
   the newest non-empty object under `postgres/` is missing or older than 36 h;
   a failed scheduled workflow notifies the developer.

**On-demand dump** (also mandatory before a migration):

```bash
# on the VPS, database container running
PG_CONTAINER=hay2010-postgres PGDATABASE=hay2010 PGUSER=postgres \
BACKUP_RCLONE_REMOTE=r2:hay2010-backups/postgres \
  bash scripts/backup-postgres.sh
```

The script verifies the archive (`pg_restore -l`) before uploading, checks the
remote size, and applies retention. R2 rclone configuration (environment only):

```bash
export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
export RCLONE_CONFIG_R2_ACCESS_KEY_ID=…
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=…
export RCLONE_CONFIG_R2_REGION=auto
export RCLONE_CONFIG_R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
export RCLONE_CONFIG_R2_ACL=private
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true   # some R2 tokens need this
```

### Restore

```bash
# download the object you want to restore (rclone as above)
rclone copyto r2:hay2010-backups/postgres/<file>.dump /tmp/<file>.dump

# restore into a SCRATCH database first, never straight into the live one
RESTORE_PG_CONTAINER=hay2010-postgres RESTORE_DB=hay2010_restore_check \
RESTORE_CREATE_DB=1 RESTORE_ALLOW_PRODUCTION=0 \
  bash scripts/restore-postgres.sh /tmp/<file>.dump

# then verify the expected tables/rows, and only then plan the production restore
```

`scripts/restore-postgres.sh` refuses production-looking database names unless
`RESTORE_ALLOW_PRODUCTION=1` is set; it always restores with
`pg_restore --clean --if-exists --no-owner --no-privileges` so a retry is safe.

Cadence (decision §4.5): monthly backup verification (watchdog passes + spot-check
the newest object), **quarterly restore rehearsal** recorded below, plus one
before launch and after any Postgres major upgrade. Coolify's UI *Import backup*
is the no-shell alternative (restore into a disposable database).

### Restore rehearsal record

The rehearsal is executable: `scripts/rehearse-backup-restore.sh` (or
`npm run rehearse:backup`). It starts its own disposable container and deletes it
afterwards. It fails if the restored rows differ in count or content, or if the
pre-restore conflicting row survives `--clean --if-exists`.

| Date (UTC) | Environment | Result |
|---|---|---|
| 2026-11-26T16:59:11Z | local host, `postgres:16-alpine`, rclone local backend standing in for R2 | **PASS** — 3/3 rows restored, md5 fingerprint identical, stale pre-restore row removed, dump 3 266 bytes, `pg_restore 16.15`. Object store leg repeated nightly in CI against a real S3 endpoint (`rclone serve s3`, `.github/workflows/backup.yml`). |

Exact recorded output of that run:

```
source fingerprint: rows=3 md5=de75a2f7381726719ac0d019374f5565
backup:    verified custom-format archive: 3266 bytes, sha256 b5d6d905…e218f6bb
           upload verified (3266 bytes at destination)
restore:   archive verified: 3266 bytes, sha256 b5d6d905…e218f6bb
           restoring into container … database hay2010_rehearsal_restore
restored data verified: rows=3 md5=de75a2f7381726719ac0d019374f5565, stale row gone
PASSED  date_utc=2026-11-26T16:59:11Z  postgres_image=postgres:16-alpine
        backup_object=…/hay2010-postgres-20261126T165907Z.dump (3266 bytes)
        restored_rows=3  clean_restore=yes
```

Gaps for that record: the local run used rclone's **local** backend for the
object-storage leg (no R2 credentials on this host); the CI nightly runs the same
script against an S3 API endpoint (`rclone serve s3`). A rehearsal against the real `hay2010-backups`
bucket and a restore into a **Postgres 17** database are still operator actions.

---

## 6. Staging access and day-to-day checks

- Staging login: Cloudflare Access (email OTP / SSO) — owner + developer
  emails only — then the Better Auth staff sign-in (Google, LinkedIn, Facebook
  or e-mail/password for a provisioned account). Add/remove people in
  Cloudflare → Access → Applications → `staging.hay2010.ma`.
- CI/monitoring: Cloudflare Access **service token**; requests need
  `CF-Access-Client-Id` / `CF-Access-Client-Secret` headers.
- Health: `GET /api/health` → 200 `{"status":"ok"}`; 503 with
  `checks.config: "error"` means the deployment environment is invalid (fix
  the variables, do not redeploy blind), while `checks.database: "error"` means
  a configured database is unreachable (check Postgres first).
- Deploy history: GitHub Actions + Coolify deployment logs; GitHub `staging`
  environment records deploys.

### Monthly

- [ ] Coolify: OS/Docker/Coolify/Postgres minor updates after a backup; read
      release notes first (`docs/hosting/deployment-decision.md` §7).
- [ ] Backup watchdog has been green for the month; spot-check the newest object.
- [ ] Disk usage on the VPS below threshold; Coolify notifications working.
- [ ] Certificate renewed (Cloudflare origin / Let's Encrypt — automatic unless
      an alert says otherwise).
- [ ] Mailboxes: `contact@` cleanup per legal retention; **before #14** do not
      collect real contact data on staging.
- [ ] Access list still correct (owner + developer only).

### Quarterly

- [ ] Restore rehearsal recorded above (or Coolify *Import backup* into a
      disposable database).
- [ ] Complete the infrastructure security checklist
      ([`docs/security/quarterly-checklist.md`](../security/quarterly-checklist.md)):
      Cloudflare Access, WAF/rate limits, Coolify 2FA/exposure, SSH/firewall,
      R2 token scope and container options. Keep raw exports private; the
      checklist records the date, result and signature.
- [ ] Handover check: a second operator can deploy, roll back and restore using
      this runbook only.
- [ ] Handover check: the owner's training sign-off and the signed ownership record are still valid;
      new content evidence is recorded in [`docs/handover/contenu-attendu.md`](../handover/contenu-attendu.md).

---

## 7. Known verification gaps (repo-side vs infrastructure)

Verified from this repository/host: production build + HTTP suite, ops checks
(`/api/health` with no database / unreachable database / reachable database,
staging header + disallow-all robots, forms floor), Docker image build and
container smoke (amd64), backup → object storage → restore rehearsal, workflow
YAML validity.

**Not verified, operator actions (see [`external-steps.md`](external-steps.md)):**
native ARM64 build on `ubuntu-24.04-arm` and GHCR push; Coolify application,
deploy, rollback and health-check behaviour; Cloudflare zone/Access service
token; R2 buckets and the nightly Coolify backup schedule; an external uptime
check; a restore into the production Postgres 17. Do not claim these until they
have been executed and this section is updated with the date and observer.

---

## 8. Reste à faire côté HAY2010 / opérateur

These are **human or external actions**, not repository deliverables. The code and the procedures
exist; the items below are not done until the named proof is filed and dated. Do not report the
handover as complete while a line is open.

| # | Action | Who | Proof to file | Source |
|---|---|---|---|---|
| 1 | Hold and **record** the two-hour French training; the owner completes one real edit and one publish/unpublish unaided | Developer + owner | Signed session record; recording stored outside the repo | [`docs/handover/formation.md`](../handover/formation.md) §6 |
| 2 | Complete, verify and **sign** the ownership record; rotate delegated credentials | Owner + developer (+ counsel if needed) | Signed record outside the repo; rotation list dated | [`docs/handover/ownership.md`](../handover/ownership.md) |
| 3 | Deploy to the **real staging** and verify ARM64 image, Coolify, Access, rollback, health, backups | Operator | `external-steps.md` items ticked with date + observer | [`deploy.md`](deploy.md), [`external-steps.md`](external-steps.md) |
| 4 | File **CNDP F-211** (contact) and **F-118** (transfers) before public launch; **F-113** before any CV invitation; **F-214** only if analytics is enabled | Owner submits; developer prepares; counsel reviews | Receipt/authorization reference in the policy and the short notice | [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) §2, §12 |
| 5 | Create, **send/receive-test** and publish the mailboxes (`contact@`, `donnees@`, `no-reply@`; `recrutement@` after F-113) | Owner (cPanel) + developer | Test evidence in the filing dossier | `contenu-attendu.md`; facts register §8 |
| 6 | Supply the owner content and evidence per tier (RC extract, both ONEE certificates, permissions, logo ownership, jobs, MHVP) | Owner | Each row of the checklist dated and complete | [`docs/handover/contenu-attendu.md`](../handover/contenu-attendu.md) |
| 7 | Read the **P1 audit** (#33) before public launch and archive its evidence | Developer + owner | `docs/build/p1-audit.md` | [`docs/build/`](../build/) |
| 8 | Run a backup **restore test** against the real R2 bucket and the production Postgres major version; record it | Operator | Restore rehearsal record dated | §5 above; `external-steps.md` §4 |
| 9 | Complete the **contacts** block (names, phones, support channels) in the printed runbook | Owner + developer | Filled block kept outside the repo | §1 above |

Re-run the technical verification any time with the commands in
[`docs/handover/README.md`](../handover/README.md) §2 (repo gate, local fixture site, local CMS, `npm run test:cms`).
