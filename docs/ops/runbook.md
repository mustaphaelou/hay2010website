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
| `CLIENT_PORTAL_SOURCE` | runtime | Espace client source (#182/#185/#186, ADR-0011): `disabled` (committed default), `fixture` (local/staging tests only; refused in production), or `odoo` (Odoo 19+/20 read-only JSON-2 source). While `disabled` or when the Odoo connection is missing/invalid (portal-local), every `/espace-client` route and `/api/client-auth/*` request answers 404 with no client cookie and no link while the public site keeps serving. An unknown source or `fixture` in production invalidates Runtime Config globally: portal page renders fail closed through the 500 app error boundary (no portal content/cookie), portal/auth APIs answer 404, the public site answers non-200 and `/api/health` reports 503 `checks.config=error`. |
| `CLIENT_AUTH_SECRET` | runtime secret | Better Auth secret for the **separate** Espace client identity domain (`hay2010-client` cookie namespace, `/api/client-auth`). Required (32+ characters, 12+ distinct) and distinct from `PAYLOAD_SECRET` and `BETTER_AUTH_SECRET` when the portal is enabled in runtime CMS mode. Never reuse or print it. |
| `ODOO_URL`, `ODOO_DATABASE`, `ODOO_API_KEY` | runtime secret | Read-only Odoo 19+/20 JSON-2 connection (#185/#186), read only when `CLIENT_PORTAL_SOURCE=odoo`. All three are required together: `ODOO_URL` is an http(s) base URL without userinfo/query/fragment (optional path allowed, trailing slashes stripped), `ODOO_DATABASE` is the header-safe database name sent as `X-Odoo-Database`, `ODOO_API_KEY` is the bearer key of the dedicated read-only Odoo bot user. Missing/invalid values disable the portal (404) without bringing the public site down; never commit a real key or expose it in logs, health, browser output or a build arg. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | runtime (optional) | Google/Gmail staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/google` |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | runtime (optional) | LinkedIn staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/linkedin` |
| `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | runtime (optional) | Facebook staff sign-in; both or neither. Redirect URI: `${NEXT_PUBLIC_SERVER_URL}/api/auth/callback/facebook` |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | runtime secret | stable Server Action encryption |
| `REVALIDATE_SECRET` | runtime secret | bearer secret for the scheduled revalidation route (#32) |
| `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | runtime | R2 media bucket |
| `MAP_PMTILES_URL` | runtime | Absolute HTTPS URL of the self-hosted OpenStreetMap PMTiles archive (`morocco.pmtiles`) on HAY2010's Cloudflare R2 media origin, read by the **Carte de présence** ([ADR-0014](../adr/0014-first-party-pmtiles-presence-map.md)). Resolved at runtime via `lib/runtime-config.ts` — replacing the archive needs a restart, not an image rebuild. Defaults to the first-party R2 media origin path when unset; offline/CI falls back to the bundled Morocco GeoJSON basemap. Must stay on the first-party R2 origin allowed by CSP `connect-src`. |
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

### Espace client — activation, provisioning, revocation and unlock (#179/#186)

The Espace client is the invite-only, read-only client area at `/espace-client`
(sign-in at `/espace-client/connexion`). It has its **own** identity domain
(`client_organizations`, `client_users`, `client_accounts`, `client_sessions`
in Payload; Better Auth at `/api/client-auth`, cookie prefix `hay2010-client`).
Client contacts never sign in to `/admin`, and staff accounts never access the
Espace client. Odoo remains the system of record for dossiers and shared
documents; the portal stores only identity, membership, credential and session
records. The vocabulary and decisions are in ADR-0011 and [GLOSSARY.md](../../GLOSSARY.md).

**Activation prerequisites (do not skip).** In production the committed default
`CLIENT_PORTAL_SOURCE=disabled` keeps every Espace client route at 404 with no
cookie and no link. Before enabling real client identities:

1. The privacy policy (Espace client processing §2.6 and the two client cookies
   in §7) is published, and the HAY2010/counsel/CNDP confirmation is recorded —
   see [`docs/legal/2026-12-23-espace-client-privacy-review.md`](../legal/2026-12-23-espace-client-privacy-review.md)
   and [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md) §2.4.
   No receipt or confirmation exists until one is issued in writing; never invent one.
2. The real-Odoo staging checklist in [`docs/ops/external-steps.md`](external-steps.md) §7
   is executed and dated (Odoo 19+/20, portal module, read-only bot user and ACLs,
   server-side-only URL, exact bytes, 404/503, no leak).
3. The Cloudflare rate-limit rule covering `/api/client-auth/*` is armed and
   recorded (`external-steps.md` §7); there is no app-level in-memory limiter.

Then set in Coolify → application → Environment Variables:
`CLIENT_PORTAL_SOURCE=odoo`, `ODOO_URL`, `ODOO_DATABASE`, `ODOO_API_KEY` and a
dedicated `CLIENT_AUTH_SECRET` (32+ chars, 12+ distinct, distinct from
`PAYLOAD_SECRET` and `BETTER_AUTH_SECRET`), and redeploy. If an Odoo connection
value is missing or invalid the portal stays closed (404, no cookie, no link)
while the public site keeps serving. A missing/weak/reused `CLIENT_AUTH_SECRET`
when the portal is enabled, an unknown source or `fixture` in production
invalidates Runtime Config globally (fix the variables): portal page renders
hit the 500 error boundary, portal/auth APIs answer 404, the public site fails
closed and `/api/health` reports 503 `checks.config=error`. To roll back an enablement, set `CLIENT_PORTAL_SOURCE=disabled` (or
remove the Odoo values) and redeploy/restart: routes return 404, no cookie is
set and existing client sessions can no longer reach the portal. Never use
`fixture` in production; Runtime Config refuses it.

**Who can manage access.** Only the **Administrateur** (`owner`) and the
**Développeur** (`developer`) can see or change the group **Espace client** in
the Payload back office and can call `client_organizations` / `client_users`.
The **Contributeur** (`editor`) gets 403 on both collections. The internal
`client_sessions`, `client_accounts` and `client_verifications` collections are
developer-only (never readable from the admin UI). Granting fields
(organisation, active, e-mail verified, credential) are protected by field
access; the `Mot de passe` field is write-only and hidden.

**Invite an Organisation client.** In `/admin` → **Espace client** →
**Organisations client** → **Créer**:

- **Nom affiché** — the label shown to the client in the Espace client;
- **Référence externe (Odoo)** — the exact `externalRef` used by Odoo's
  `hay2010.dossier.organisation_ref` (the portal scopes every read by it;
  unique and required);
- **Active** — leave checked. Unchecking revokes every live session of every
  contact in the organisation and refuses their sign-in. An organisation with
  attached contacts cannot be deleted (409).

The same record can be created by the operator CLI when it does not exist
(below) — it creates an org from `--org-ref` / `CLIENT_ORG_REF` with the label
from `--org-label` / `CLIENT_ORG_LABEL` (defaults to the reference).

**Invite a Contact client.** In `/admin` → **Espace client** → **Contacts
client** → **Créer**:

- **E-mail** — required and unique; stored trimmed and lowercased
  (`Contact@Exemple.ma` → `contact@exemple.ma`). It is the identity matched
  against e-mail/password and social sign-in; a duplicate is rejected;
- **Nom** — required;
- **E-mail vérifié** — leave checked (default) for an invited contact;
- **Organisation client** — required, exactly one organisation; a contact
  without a valid organisation cannot be created or sign in;
- **Actif** — leave checked; unchecking is the revocation switch.

Changing the **Organisation client** of an existing contact also revokes all
its live sessions immediately (the new scope applies at the next sign-in).

**Issue or reset an e-mail/password credential.** Credentials are
operator-issued only; there is no self-service sign-up, magic link or password
reset (no mail adapter). Two developer-only paths:

```bash
# from a full source checkout on the server, with the app environment exported
# (DATABASE_URL, PAYLOAD_SECRET, CLIENT_AUTH_SECRET and the provider variables)
read -rs CLIENT_INITIAL_PASSWORD && export CLIENT_INITIAL_PASSWORD
CLIENT_EMAIL='contact@client.ma' CLIENT_NAME='Prénom Nom' \
CLIENT_ORG_REF='ODOO-ORG-REF' CLIENT_ORG_LABEL='Société Cliente' \
  npm run auth:create-client-contact
unset CLIENT_INITIAL_PASSWORD
```

The CLI also accepts flags `--email`, `--name`, `--org-ref`, `--org-label`,
`--password`. The password is **optional** and must be 12–128 characters when
provided: omit it for social-only access. The command is idempotent: it
creates the missing organisation, creates or updates the contact, stores only
Better Auth's hash in the linked `client_accounts` row and **never prints the
password**. Re-running it with the same e-mail and a new password resets the
credential. To reset without the CLI, a signed-in **developer** can call
Payload's REST update `PATCH /api/client_users/:id` with `{ "password": "…" }`
(the developer-only write-only virtual `Mot de passe` field; it is hidden in
the admin form and never returned). The Administrateur cannot set or read it.
A password reset does not by itself close existing sessions: to cut access
off, deactivate the contact (or change its organisation) and reactivate it;
the next sign-in is required.

**Social sign-in.** Google, LinkedIn and Facebook are offered only when the
corresponding `*_CLIENT_ID` / `*_CLIENT_SECRET` pair is configured (the same
provider credentials as staff sign-in). Register these additional callback URLs
at each provider:

- `${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/google`
- `${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/linkedin`
- `${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/facebook`

A social sign-in is admitted only when the provider-returned e-mail matches an
active **Contact client** in an active organisation; uninvited e-mails are
refused and no account is created implicitly. Password sign-in and social
refusals share the same generic French 401 so an outsider cannot enumerate
contacts.

**Revoke access.** Open the contact in **Espace client → Contacts client** and
uncheck **Actif**, then save. That is the revocation procedure: every live
`client_sessions` row for the contact is deleted immediately and further
sign-in attempts get the generic 401. Alternative equivalent revocations:
change the contact's **Organisation client**, uncheck **Active** on the
organisation (all its contacts), or delete the contact (also deletes its
credential accounts). **Reactivating does not restore old sessions** — the
contact must sign in again. Prefer deactivation over deletion to keep the
record; deletion is developer-only. Record the access change in the private
ownership/access log.

**Unlock a locked account.** Five failed password attempts lock the contact
for **10 minutes** (the generic 401 is returned even with the right password
while locked). Either wait ten minutes, or — signed in as the **developer** in
the back office — call Payload's developer-only endpoint with the contact's
e-mail and your staff session cookie:

```bash
curl -sS -X POST "$SITE_URL/api/client_users/unlock" \
  -H 'Content-Type: application/json' \
  -H 'Accept-Language: fr' \
  -H "Cookie: __Secure-better-auth.session_token=$STAFF_DEVELOPER_SESSION" \
  --data '{"email":"contact@client.ma"}'
```

The endpoint answers `{ "message": "Contact client déverrouillé." }` and clears
`loginAttempts` / `lockUntil`. The owner and editor get 403; an unknown e-mail
gets 404; a missing e-mail gets 400. Reactivating a contact does **not** clear
a lock. A successful sign-in after the lock expires also clears the counters.

**Forgotten password / support.** The sign-in page tells the contact to write
to `contact@hay2010.ma`; there is no self-service reset. Verify the identity
through the existing HAY2010 channel, then issue a fresh credential with the
CLI or developer REST update above. The client cookies are the strictly
necessary `__Secure-hay2010-client.session_token` (8 hours absolute, HttpOnly,
Secure, SameSite=Lax) and the display-only
`hay2010-client.last_used_login_method` (30 days); both are disclosed in the
privacy policy §7. No analytics or third-party tracker is loaded in the Espace
client.

### Carte de présence — updating `morocco.pmtiles` (ADR-0014)

The **Carte de présence** on **Accueil** and **Contact** reads a self-hosted
OpenStreetMap PMTiles archive from HAY2010's Cloudflare R2 media bucket
(`hay2010`, prefix `maps/`). One-time bucket CORS, cache-rule separation and
verification checklists live in [`docs/ops/external-steps.md`](external-steps.md) §8.
Never commit a `.pmtiles` binary to Git and never pass `MAP_PMTILES_URL` as a
Docker build arg.

**Refresh procedure (no image rebuild required):**

1. Generate a dated extract from an explicit Protomaps daily build using
   `pmtiles extract` (`go-pmtiles`) and record the build date, CLI version,
   file size and SHA-256 checksum:

   ```bash
   BUILD_DATE=20261225
   pmtiles extract \
     "https://build.protomaps.com/${BUILD_DATE}.pmtiles" \
     "morocco-${BUILD_DATE}.pmtiles" \
     --bbox=-17.2,20.7,-0.9,36.0
   pmtiles show "morocco-${BUILD_DATE}.pmtiles"
   shasum -a 256 "morocco-${BUILD_DATE}.pmtiles"
   ```

2. Upload to R2 under `maps/` with `content-type: application/vnd.pmtiles`.
   Prefer a dated key (`maps/morocco-${BUILD_DATE}.pmtiles`) so the switch is
   atomic and rollback is one variable change:

   ```bash
   npx wrangler r2 object put "hay2010/maps/morocco-${BUILD_DATE}.pmtiles" \
     --file="./morocco-${BUILD_DATE}.pmtiles" \
     --content-type=application/vnd.pmtiles \
     --remote
   ```

3. Verify HTTP Range (`206 Partial Content`) and CORS preflight headers before
   pointing the app at the new object (`external-steps.md` §8.2–§8.3):

   ```bash
   curl -sI -H "Range: bytes=0-126" \
     "https://media.hay2010.eguidar.com/maps/morocco-${BUILD_DATE}.pmtiles"
   ```

4. Update `MAP_PMTILES_URL` in **Coolify → application → Environment Variables**
   to the new HTTPS URL and restart the container. If you overwrote
   `maps/morocco.pmtiles` in place and a `/maps/` cache rule is enabled, purge
   that object URL in Cloudflare.
5. Check `/` and `/contact` in a browser: vector tiles render with
   `© OpenStreetMap` attribution, zero non-essential cookies, zero third-party
   requests, and `Permissions-Policy: geolocation=()`. Keep the previous dated
   object in R2 until the new archive is confirmed.

**Rollback.** Point `MAP_PMTILES_URL` back to the previous dated key in Coolify
and restart. If the R2 archive is temporarily unreachable, the site degrades to
the bundled offline Morocco GeoJSON basemap and the accessible « Liste des
implantations » view; it never falls back to a third-party map provider.

**Scope reminder.** Only the read-only `morocco.pmtiles` basemap uses the
`maps/` prefix and optional `/maps/` cache rule. Uploaded **Tracé
d'intervention** and **Réalisation** photographs remain regular Payload media
objects subject to **Droits sur l'image** and ADR-0004 delete-on-revocation.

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

**Espace client (#179/#186), not verified here:** real Odoo 19+/20 staging
(module install, read-only bot user and ACLs, server-side URL, dossiers and
shared-document bytes) — the repository tests use the loopback JSON-2 fake
only; HAY2010/counsel/CNDP confirmation of the client processing and the
cookie disclosure; the Cloudflare rate-limit rule for `/api/client-auth/*`;
and the production deployment with `CLIENT_PORTAL_SOURCE=odoo`. Until those
are executed and dated, the portal stays `disabled` in production and no real
client identity or document is admitted. See `external-steps.md` §7.

**Carte de présence (#224/#226), not verified here:** `pmtiles extract`
generation, R2 upload of `morocco.pmtiles`, bucket CORS policy, the `/maps/`
cache-rule separation from ADR-0004 media bypass, and live `MAP_PMTILES_URL`
Range/CORS checks. Repository checks run offline against the bundled Morocco
GeoJSON fallback. See `external-steps.md` §8.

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
| 10 | **Espace client activation gate (#186):** confirm the client processing and cookie disclosure with counsel/CNDP; execute the real-Odoo staging checklist; arm the Cloudflare rate-limit rule for `/api/client-auth/*`; record all three and only then set `CLIENT_PORTAL_SOURCE=odoo` | Owner + counsel; developer | Dated privacy/CNDP confirmation, `external-steps.md` §7 checked with date + observer, rule export kept private | [`docs/legal/2026-12-23-espace-client-privacy-review.md`](../legal/2026-12-23-espace-client-privacy-review.md), [`external-steps.md`](external-steps.md) §7 |
| 11 | **Carte de présence PMTiles/R2 setup (#226):** run `pmtiles extract` for Morocco, upload `morocco.pmtiles` under `hay2010/maps/`, configure R2 public-origin CORS (+ optional `/maps/` cache rule preserving ADR-0004 bypass for uploaded photos), set `MAP_PMTILES_URL` in Coolify, and verify `206` + CORS headers | Operator (developer) | Build date, SHA-256 checksum, `external-steps.md` §8 ticked with date + observer | [`docs/adr/0014-first-party-pmtiles-presence-map.md`](../adr/0014-first-party-pmtiles-presence-map.md), [`external-steps.md`](external-steps.md) §8 |

Re-run the technical verification any time with the commands in
[`docs/handover/README.md`](../handover/README.md) §2 (repo gate, local fixture site, local CMS, `npm run test:cms`).
