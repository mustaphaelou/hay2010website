# External steps — operator checklist (not executable from the repository)

Everything below needs accounts, the VPS, Cloudflare or GitHub repository settings.
Each item is an **operator action**; a step marked **VERIFICATION GAP** cannot be
proven from this repository and must be executed and recorded before it is
claimed. Track completion by editing this file (add the date and observer).

---

## 1. GitHub repository settings (owner)

- [ ] **VERIFICATION GAP — ARM64 runner availability.** The image job uses
      `runs-on: ubuntu-24.04-arm`, which GitHub provides for **public**
      repositories (GitHub changelog, 2025-08-07). This repository is public, so
      no extra setup is expected, but the first successful run is the proof. If
      the label is unavailable, use a self-hosted ARM64 runner — never cross-build
      with QEMU (decision §5).
- [ ] Repository secrets (Settings → Secrets and variables → Actions → Secrets):
      `COOLIFY_APP_UUID`, `COOLIFY_API_TOKEN` (abilities: **write + deploy**,
      not a root token), `R2_BACKUP_READ_KEY_ID`, `R2_BACKUP_READ_SECRET`
      (read-only R2 token scoped to `hay2010-backups`), `CF_ACCESS_CLIENT_ID`,
      `CF_ACCESS_CLIENT_SECRET` (Cloudflare Access service token, once Access exists).
- [ ] Repository variables: `COOLIFY_API_URL` (no trailing slash),
      `STAGING_URL`, `STAGING_SMOKE_ENABLED=true` once Access secrets exist,
      `R2_BACKUP_ENDPOINT`, `R2_BACKUP_BUCKET`. `NEXT_PUBLIC_SERVER_URL` is a
      Coolify runtime variable, not a CI variable (#80).
- [ ] Environment `staging`: created automatically by the first deploy run;
      optional deployment branch rules. Record it in the runbook.
- [ ] Branch protection / ruleset on `main` requiring the `verify` job, so a red
      suite blocks the merge. Without it "blocks on failure" is not true.
      **VERIFICATION GAP** until the ruleset is saved.
- [ ] GHCR package: after the first push, decide **private + read-only GHCR token
      on the VPS** (recommended) or public (irreversible). The image contains no
      secrets by construction.
- [ ] **VERIFICATION GAP — first ARM64 image run:** workflow `CI`, job
      `Build ARM64 image and push to GHCR` green, image visible in GHCR, the
      smoke-test step passes (health 200, `version` = sha, staging header,
      robots, then the same image under a second runtime origin).

## 2. VPS and Coolify (developer)

- [ ] Provision the VPS per decision §3.2: **ARM64**, Ubuntu 24.04 LTS, ≥4 GB RAM
      (8 GB recommended), ≥40 GB SSD, SSH keys only, UFW 22/80/443 only,
      unattended upgrades. Record provider + country.
- [ ] Install Coolify (self-hosted, current version; read release notes first).
      Dashboard not exposed publicly: SSH tunnel, IP allowlist or Access.
- [ ] **VERIFICATION GAP — Coolify application:** type *Docker Image*, image
      `ghcr.io/mustaphaelou/hay2010website`, tag = full commit sha, port `3000`,
      domain `staging.hay2010.ma` (or the Phase 0 protected hostname), no build
      commands, no previews, image retention ≥ 10.
- [ ] Health check: leave Coolify's dashboard HTTP check **disabled** (the image
      has no curl/wget) so Docker uses the image `HEALTHCHECK`, or configure a
      CMD check:
      `node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`.
- [ ] Runtime environment variables on the application (values from the
      password manager / repository secrets — never committed): decision §6 item 6 list
      plus `SITE_ENV=staging`, `FORMS_ENABLED=false`. No runtime value is a build
      arg: the image only receives `APP_VERSION` (#80).
- [ ] Registry login: if the GHCR package is private, add a **read:packages**
      token under Coolify → Registries. Rotate at handoff.
- [ ] **VERIFICATION GAP — deploy through CI:** first push to `main` runs the
      deploy job, Coolify pulls the sha tag, deployment status `finished`,
      `GET /api/health` reports `version` = the sha.
- [ ] **VERIFICATION GAP — rollback by tag:** run `Rollback staging image` with
      the previous sha; record the duration (target: 1–3 minutes) and the health
      `version` afterwards in the runbook.
- [ ] **VERIFICATION GAP — no automatic migrations:** confirm no start command or
      pre-deployment command runs `payload migrate`. Migrations become an explicit
      step in #29/#30 (deploy.md §4).
- [ ] Postgres 17 database resource `hay2010-postgres`, internal network only,
      generated credentials; `DATABASE_URL` given to the app when #29/#30 need it.
      **VERIFICATION GAP:** the health probe's database leg against the real
      production database (local proof used Postgres 16).
- [ ] Notifications: deployment failure, backup failure, disk threshold → the
      developer's email/webhook. Coolify instance backup monthly.
- [ ] Coolify scheduled task (later, #32): daily revalidation. Not part of #31.

## 3. Cloudflare / DNS (gated by #15)

- [ ] Zone `hay2010.ma` active in a HAY2010-owned Cloudflare account (decision
      §3.1: recover the existing zone or delegate a new one at NINDO; preserve MX,
      SPF, DKIM, autodiscover; do not enable Email Routing).
- [ ] `staging` DNS record proxied to the VPS (A/AAAA or Cloudflare Tunnel);
      TLS Full (strict).
- [ ] **VERIFICATION GAP — Cloudflare Access application** on the whole staging
      host: owner + developer emails with one-time PIN, 24 h session, plus a
      **Service Auth** policy for the CI/monitoring service token. Confirm a phone
      login works.
- [ ] Cache rule: bypass all caching on staging (Access responses must not be
      shared).
- [ ] Origin lockdown (Tunnel or Cloudflare IP allowlist) before trusting
      `CF-Connecting-IP` — prerequisite for #12's rate limiting.
- [ ] **VERIFICATION GAP — deploy smoke through Access:** rerun the CI smoke
      step (`STAGING_SMOKE_ENABLED=true`) and confirm 200 + `X-Robots-Tag`.
- [ ] External uptime check on `staging.hay2010.ma/api/health` using the Access
      service token (optional; Coolify notifications are the minimum).

## 4. R2 backups and the nightly dump (developer + owner)

- [ ] R2 bucket `hay2010-backups`: private, no custom domain, object versioning /
      object lock as available. R2 API token **scoped to this bucket only**
      (one token for Coolify's backup integration, one read-only token for the
      watchdog).
- [ ] Coolify → Storage → S3: endpoint `https://<account_id>.r2.cloudflarestorage.com`,
      bucket `hay2010-backups`, region default, R2 keys; *Validate connection*.
- [ ] Coolify → database `hay2010-postgres` → Backups: nightly cron, scope
      *Specific databases → `hay2010`* (custom format), S3 enabled, retention
      configured, `missing_backup_notification_days=2`.
- [ ] **VERIFICATION GAP — first nightly dump lands in R2** (`postgres/…dump`,
      non-empty) and the GitHub `Backup rehearsal and watchdog` workflow's
      watchdog job is green. Record the object key and date in the runbook.
- [ ] **VERIFICATION GAP — restore from the real bucket:** download an actual
      object and restore it into a scratch Postgres 17 database using
      `scripts/restore-postgres.sh`; record the output in the runbook
      (the local rehearsal used postgres:16 + a local stand-in for R2).
- [x] Media bucket `hay2010` created (WEUR, Standard jurisdiction `default`) —
      observed 2026-12-01 by the developer; rechecked 2026-12-02 by the agent.
- [x] Public origin attached: `media.hay2010.eguidar.com` is an R2 custom domain
      on the `eguidar.com` zone, with the CNAME to `public.r2.dev` created and
      proxied automatically. `media.hay2010.ma` stays the intended host once #15
      repairs the `hay2010.ma` delegation; moving is `S3_PUBLIC_URL` plus
      `lib/payload/media-host.ts` and a redeploy. Observed 2026-12-02 by the
      agent (`domains/custom` returns the host with SSL and ownership active).
- [x] The bucket's `r2.dev` managed domain stays **disabled**: only the custom
      domain is a public origin. Observed 2026-12-02 by the agent
      (`domains/managed` → `enabled: false`).
- [ ] **Dashboard-only — R2 API token.** No API or CLI endpoint exists for
      permanent R2 access keys. Cloudflare dashboard → R2 → *Manage R2 API
      Tokens* → Create API token: name `hay2010 website media`, Permissions
      **Object Read & Write**, *Specify bucket* → `hay2010`. One token for this
      bucket only; the backup token is separate. Record the Access Key ID and
      Secret Access Key in the password manager and write all six `S3_*` values
      into Coolify in one operation.
      **GAP:** the operator token created on 2026-12-02 can read the bucket but
      `PutObject` returns `AccessDenied` (it is read-only). Production is
      temporarily writing through a bridge credential; replace it with the
      scoped Read & Write token before handover, then redeploy and repeat the
      proof. The bridge secret must never be the documented long-lived token.
- [ ] **Dashboard-only — Cache Rule.** Cloudflare's default static-asset cache
      (`cache-control: max-age=14400`) already caches the media host. The
      2026-12-02 proof observed a withdrawn URL still answering `200` with
      `cf-cache-status: HIT` after its objects were deleted. Until withdrawal
      purges the URL (or the zone-scoped edge-purge token is wired), attach a
      **Bypass cache** rule for `media.hay2010.eguidar.com` — Stage 2 of
      `scripts/setup-r2.sh` now walks through exactly that rule. Do **not** set
      an Edge TTL or a Browser TTL override (the previously proposed 1-year
      rule): it is **withheld** by ADR-0004 until a purge path exists, because
      correctness must win over edge performance. **VERIFICATION GAP** — the
      rule is not attached.
- [x] Six `S3_*` values written to the production Coolify application in one
      bulk operation — 2026-12-02T21:11Z by the agent; `S3_BUCKET=hay2010`,
      `S3_PUBLIC_URL=https://media.hay2010.eguidar.com`, `S3_REGION=auto`.
      Preview environment `S3_BUCKET` is **empty** (2026-12-02), so a preview
      deploy cannot write into the production bucket.
- [x] Production database migrated — 2026-12-02T21:08Z. It was empty (no `users`
      table, `/api/users/init` failed); one deploy with `COMPOSE_PROFILES=migrate`
      started the one-shot migrator, then the profile was cleared. The health
      probe now reports `checks.schema: ok` and `/api/users/init` is 200.
- [x] **Real upload round-trip** — 2026-12-02T21:22Z. A 2000×1200 EXIF-bearing
      JPEG uploaded through the production REST surface (the back-office
      contract) created four objects in `hay2010`:
      `preuve-r2-hay2010-1796246520336-1.jpg` plus the 800×1333, 1200×630 and
      400×667 derivatives. The returned URL was absolute
      (`https://media.hay2010.eguidar.com/…-1.jpg`), the public GET was 200,
      the stored bytes were rotated to 1200×2000 with no EXIF, the published
      homepage rendered the image, and `/_next/image?url=…` returned 200.
      Proof content was deleted after the check; the bucket is empty again.
- [x] **Withdrawal deletes bytes** — 2026-12-02T21:22Z. A second upload's four
      objects were all present, `rightsStatus: revoked` removed every one from
      the bucket, the record survived with `rightsReference`
      `AUT-PREUVE-R2-2026-12-02`, and the origin URL answered 404. **Cache
      caveat:** a URL fetched before the withdrawal still answered 200 from the
      edge (`cf-cache-status: HIT`) until its TTL expires; see the Cache Rule
      item above. The site's own image optimizer no longer holds a copy either:
      media is rendered unoptimized and the media host is absent from
      `images.remotePatterns` (ADR-0004), so `/_next/image` refuses media URLs.
      See ADR-0004.
- [ ] No age-based lifecycle rule on the media bucket: any such rule would delete
      live photographs. R2 exposes no versioning control surface, so none is
      configured and `DeleteObject` is a permanent delete.

## 5. Secrets and handover hygiene

- [ ] No secret in the repository, the image or a build arg: `git log -p` /
      `docker history` spot-check. ✓ The repo-side work ships no secret values;
      `.env.example` documents names only.
- [ ] Real values recorded in the password manager with owner + developer access.
- [ ] Rotation on handoff: Coolify API token, GHCR read token, R2 tokens,
      GitHub secrets, Access list.
- [ ] Handover: this runbook + `deploy.md` + `external-steps.md` usable by a
      second operator without the original developer (#34 expands the handover:
      [`docs/handover/README.md`](../handover/README.md)).

## 6. Staff social sign-in (Better Auth)

- [ ] Generate `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) and set it in
      Coolify separately from `PAYLOAD_SECRET`; the running CMS refuses a
      missing or weak value.
- [ ] For each provider offered (Google/Gmail, LinkedIn, Facebook), create the
      OAuth app and register the exact callback URL
      `https://<host>/api/auth/callback/<google|linkedin|facebook>`; set both
      `*_CLIENT_ID` and `*_CLIENT_SECRET` in Coolify (both or neither; empty
      hides that button). Never commit the values.
- [ ] Confirm Cloudflare Access covers `/admin` (the login page and back
      office) while `/api/auth/*` callbacks remain reachable for the OAuth
      round-trip; the login page returns to `/admin/login` and the server-side
      role gate sends staff to `/admin`.
- [ ] With an allowlisted staff account, complete one real sign-in per offered
      provider on staging and confirm the login page shows
      "Dernière connexion : Google | LinkedIn | Facebook | E-mail".
- [ ] With an account that is not pre-provisioned, confirm the provider
      callback is refused and no `users` or `accounts` row is created.
- [ ] Provision real staff accounts (`npm run auth:create-user` from a full
      source checkout with the app environment, or Comptes in the admin) and
      record the names in the private ownership log; remove seeded `.test`
      accounts from any shared database.

## 7. Espace client (#179/#186) — Odoo, privacy/CNDP, rate limit

The Espace client stays `CLIENT_PORTAL_SOURCE=disabled` in production until
**every** item in this section is executed, dated and recorded. Everything here
is an operator, HAY2010 or external action; the loopback JSON-2 fake and the
HTTP/CMS suites in the repository prove the code path, not a real Odoo
instance, a CNDP confirmation or a Cloudflare rule. See
[`docs/adr/0011-espace-client.md`](../adr/0011-espace-client.md) for the settled
contract and [`docs/ops/runbook.md`](runbook.md) §3 for the operator procedure.

### 7.1 Odoo side (Odoo administrator + developer)

- [ ] Odoo **19 or 20**; install the read-only portal module that exposes the
      two models of ADR-0011 §Odoo-side portal projection:
      `hay2010.dossier` (`organisation_ref`, `kind` in request/quote/project,
      `reference`, `title`, `status_code`, `status_label`, `summary`, `details`,
      standard `write_date`) and `hay2010.document` (`dossier_id`, `shared`,
      `revoked_at`, `filename`, `media_type`, `size_bytes`, `shared_at`,
      `attachment_id`). The External JSON-2 API (`POST /json/2/{model}/{method}`)
      is the only transport; `/jsonrpc` is not used.
- [ ] Create a **dedicated bot user and API key** for the portal — not an admin
      account, not the owner's key. Give it **read ACL only** on
      `hay2010.dossier`, `hay2010.document` and `ir.attachment`; no write,
      create, unlink or settings access. Confirm a write attempt is denied.
- [ ] **Organisation client `Référence externe (Odoo)`** in Payload must equal
      the `hay2010.dossier.organisation_ref` value exactly; the portal passes
      it server-side as the only scope on every read. Never take it from a URL
      or query parameter.
- [ ] The Odoo URL is reachable **server-side only** from the app container
      (private network/VPN allowlist, or HTTPS with restricted access). The
      browser never receives the Odoo URL, API key, database name, attachment
      id or an unshared/revoked file. The adapter times out after ~10 s and
      does not retry.
- [ ] Set in Coolify, in one operation, with the privacy/CNDP gate already
      closed: `CLIENT_PORTAL_SOURCE=odoo`, `ODOO_URL` (http(s) base URL, no
      userinfo/query/fragment, optional path), `ODOO_DATABASE` (header-safe
      database name, sent as `X-Odoo-Database`), `ODOO_API_KEY` (bearer key of
      the bot user), and a dedicated `CLIENT_AUTH_SECRET` (32+ characters,
      12+ distinct, distinct from `PAYLOAD_SECRET` and `BETTER_AUTH_SECRET`).
      Never commit a value, pass one as a build arg or paste one into a log,
      ticket or evidence file. A missing or invalid Odoo value disables only
      the portal (404); the public site keeps serving.
- [ ] If client social sign-in is offered, register the exact callback URLs
      at the same providers used by staff:
      `${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/google`,
      `.../linkedin`, `.../facebook`. The provider credentials are the same
      `GOOGLE_CLIENT_ID/SECRET`, `LINKEDIN_*` and `FACEBOOK_*` runtime pairs;
      both values or neither. A provider-returned e-mail is admitted only when
      it matches an active **Contact client** in an active organisation.
- [ ] Rollback: set `CLIENT_PORTAL_SOURCE=disabled` (or clear the Odoo values)
      and redeploy/restart. Every `/espace-client` route and
      `/api/client-auth/*` request returns 404 with no client cookie and no
      public link; existing client sessions cannot reach the portal. Never set
      `fixture` in production — Runtime Config refuses it.

### 7.2 Real-Odoo staging verification checklist — **VERIFICATION GAP**

Not executed: no Odoo instance or bot credentials are available to this
repository. The adapter is proven only against the loopback JSON-2 fake
(`scripts/odoo-test-server.mjs`). Execute on staging, with synthetic client
data only, and record the date, observer and redacted evidence:

- [ ] The read-only module is installed and the bot user has read ACL on
      `hay2010.dossier`, `hay2010.document` and `ir.attachment` only; a write
      attempt is denied.
- [ ] The staging `ODOO_URL`, `ODOO_DATABASE` and `ODOO_API_KEY` are set in
      Coolify and the URL is reachable server-side only (private network/VPN
      allowlist or HTTPS); it is not reachable from the public internet.
- [ ] An invited staging contact signs in and sees its organisation's dossiers
      in `updatedAt` descending order across all three kinds (request, quote,
      project); a second organisation never appears. Only shared, non-revoked
      documents are listed or downloadable; unshared/revoked documents answer
      404 and their metadata never renders.
- [ ] Downloads return the exact bytes (including the `size_bytes` check and
      the ~10 s timeout/no-retry behaviour), with no-store/noindex headers.
      Foreign, malformed and no-longer-shared identifiers answer 404 without
      leaking existence; an upstream failure returns the safe "temporarily
      unavailable" state (503 on download), never fixture data or another
      organisation's content.
- [ ] An uninvited e-mail is refused at password sign-in and at the provider
      callback; no contact or account is created. Deactivating the contact (or
      changing its organisation / deactivating the organisation) revokes a
      live session immediately and reactivating does not restore it. Five
      failed password attempts lock the contact for ten minutes; the developer
      unlock path works.
- [ ] Captured responses, server logs and staging database state contain no
      Odoo URL, API key, database name, attachment id, unshared file or real
      client data; no real client data is committed to the repository.

### 7.3 Privacy / CNDP confirmation — manual pre-enablement gate

- [ ] Read the repository-side privacy review
      [`docs/legal/2026-12-23-espace-client-privacy-review.md`](../legal/2026-12-23-espace-client-privacy-review.md)
      and the policy texts (Espace client processing §2.6; client cookies in
      §7). The policy is code-owned: a live staging/production deployment
      publishes it with the same change.
- [ ] **HAY2010 owner + counsel / CNDP** confirm, in writing, the processing
      (invite-only client contact identity, organisation membership, credential
      hash, linked social accounts and their OAuth access/refresh/ID tokens,
      session identifier/IP address/user agent/expiry, login attempts/lockout;
      read-only dossier/document consultation), the legal basis (art. 4-b),
      retention (account duration; linked-account tokens deleted with the
      account; sessions 8 h; last-used cookie 30 days; security logs 6 months)
      and the filing route — whether an existing/updated declaration covers it
      or a filing is required, and the Odoo/hosting/transfer scope. Record the
      reviewer, date and written reference **outside** this repository (or a
      dated record here with the reference only, never a receipt number that
      does not exist).
- [ ] Until that written confirmation exists: **no real client identity,
      credential, e-mail or Odoo document is admitted**, and
      `CLIENT_PORTAL_SOURCE` stays `disabled` in production. Do not invent a
      CNDP receipt, authorization number, approval date or counsel sign-off;
      the repository-side review is not a counsel opinion or a CNDP decision.
- [ ] If the CNDP requires a filing, add it to
      [`docs/legal/cndp-filings-launch-compliance.md`](../legal/cndp-filings-launch-compliance.md)
      §2 only with the issued reference; then add the reference to the
      privacy-policy CNDP references through its publication rules (never a
      blank placeholder).
- [ ] Operational deletion check: contact deactivation/deletion removes
      sessions and credentials through the admin/hooks; confirm who performs
      the end-of-relationship account deletion (there is no automated purge
      job) and record the monthly check in the runbook.

### 7.4 Cloudflare rate limiting for `/api/client-auth/*` — **VERIFICATION GAP**

Cloudflare/WAF is the volumetric control for client sign-in; the app has
**no** in-memory per-IP limiter and Better Auth `rateLimit` stays disabled
(`lib/auth/config.ts` `rateLimit: { enabled: false }`; the client auth config
has no limiter either). Do not add an app-level limiter as a substitute. All
of this is dashboard-only; the repository cannot prove the rule exists.

- [ ] Cloudflare zone `hay2010.ma` → **Security → WAF → Rate limiting rules →
      Create rule**. Match the client auth surface only, for example:
      - **Rule A — password sign-in:** `http.request.method eq "POST"` and
        `starts_with(http.request.uri.path, "/api/client-auth/sign-in/")`
        (covers `/api/client-auth/sign-in/email`; keep the `sign-up`/other
        `/api/client-auth/*` routes under a rule too);
      - **Rule B — social callbacks / other client auth:** path starts with
        `/api/client-auth/` and method `POST` (covers
        `/api/client-auth/callback/google`, `.../linkedin`, `.../facebook` and
        the other auth endpoints).
      A single rule over `starts_with(http.request.uri.path, "/api/client-auth/")`
      for POST is acceptable if the threshold fits both.
- [ ] Start conservative, e.g. **10 requests per minute per IP** for Rule A
      with action **Block** (or Managed Challenge) and a short mitigation
      duration, and **30 requests per minute per IP** for the callback rule;
      tune from staging traffic. These numbers are a starting point for the
      operator, not a value the repository configures — record the chosen
      threshold, period, action and rule id in the private evidence store and
      in the quarterly checklist.
- [ ] Do **not** put a rate limit in front of the public pages, static assets
      or `/api/health`; scope the rule to `/api/client-auth/*`. The login page
      itself (`/espace-client/connexion`) is a normal dynamic page and needs
      no extra edge rule beyond the existing WAF.
- [ ] Verify from a non-production client (never lock ourselves out): repeat
      POSTs to `/api/client-auth/sign-in/email` above the threshold and confirm
      the edge returns 429 / challenge before the app; record the date,
      observer, rule id and the observed status in private evidence. The
      application itself keeps answering a single valid request normally.
- [ ] Re-check the rule in the quarterly infrastructure checklist (INF-2) and
      after any Cloudflare plan or zone change. Do not claim the rule is
      active until this line is ticked with a date.

---

## 8. Carte de présence — PMTiles archive, R2 upload and CORS (#224/#226)

The **Carte de présence** reads a self-hosted OpenStreetMap PMTiles vector
archive (`morocco.pmtiles`) from HAY2010's existing Cloudflare R2 media origin
(`https://media.hay2010.eguidar.com`, moving to `https://media.hay2010.ma`
once #15 repairs the delegation; see
[`docs/adr/0014-first-party-pmtiles-presence-map.md`](../adr/0014-first-party-pmtiles-presence-map.md)
and [`docs/spec/presence-map.md`](../spec/presence-map.md)). The binary archive
(typically ~30–70 MB depending on build date and max zoom) is **never**
committed to Git. Offline development, hermetic CI and non-WebGL browsers use
the bundled Morocco GeoJSON fallback instead.

### 8.1 Reproducible `pmtiles extract` generation — **VERIFICATION GAP**

- [x] Install the official `pmtiles` CLI (`go-pmtiles`) and record its version.
      Observed 2026-12-27 by the agent: `pmtiles 1.31.2`, commit
      `a3e4951ea6a0477b784c27c1dcbfd9c130878c5a`, built `2026-07-22T18:59:03Z`
      (`Darwin_arm64`, downloaded outside the repository).
- [x] Pick a dated daily build from `https://build.protomaps.com/`
      (`YYYYMMDD.pmtiles`), extract Morocco (including the southern provinces,
      approx. `-17.2°W` to `-0.9°W`, `20.7°N` to `36.0°N`), inspect the archive
      header, and record the SHA-256 checksum, byte size and build date:

      ```bash
      BUILD_DATE=20261225   # replace with the chosen Protomaps daily build
      pmtiles extract \
        "https://build.protomaps.com/${BUILD_DATE}.pmtiles" \
        morocco.pmtiles \
        --bbox=-17.2,20.7,-0.9,36.0

      pmtiles show morocco.pmtiles
      shasum -a 256 morocco.pmtiles
      ```

      Optional: add `--maxzoom=14` (or `15`) if needed to bound archive size
      while keeping street-level geometry detailed enough for **Tracés
      d'intervention**. Do **not** commit `morocco.pmtiles` to the repository.

      Observed 2026-12-27 by the agent: extracted `morocco-20261226.pmtiles`
      from `https://build.protomaps.com/20261226.pmtiles` (zoom `0–15`,
      bbox `-17.2,20.7,-0.9,36.0`, layers `boundaries`, `buildings`, `earth`,
      `landcover`, `landuse`, `places`, `pois`, `roads`, `water`;
      `859,638` tile entries, `690,357` unique tiles, `546,140,843` bytes /
      `521 MiB`, SHA-256
      `2d22cfdcf4b74e55567dc82b1bda790033e51d1ccda762409ca150627c2c096b`). Not
      committed to Git.

### 8.2 Upload `morocco.pmtiles` to Cloudflare R2 — **VERIFICATION GAP**

- [x] Upload the archive into the existing `hay2010` R2 bucket under the
      `maps/` prefix (keeping the read-only basemap separate from
      Payload-managed editorial uploads governed by ADR-0004). Prefer a dated
      key (e.g. `maps/morocco-20261225.pmtiles`) for atomic updates and instant
      rollback, or `maps/morocco.pmtiles` as the stable path:

      ```bash
      # Option A — Wrangler CLI (bucket hay2010, remote R2)
      npx wrangler r2 object put hay2010/maps/morocco.pmtiles \
        --file=./morocco.pmtiles \
        --content-type=application/vnd.pmtiles \
        --remote

      # Option B — rclone (using the R2 environment variables from runbook.md §5)
      rclone copyto ./morocco.pmtiles r2:hay2010/maps/morocco.pmtiles \
        --s3-content-type=application/vnd.pmtiles
      ```

      Observed 2026-12-27 by the agent: uploaded via S3 multipart upload
      (33 parts × 16 MiB) to `hay2010/maps/morocco-20261226.pmtiles` with
      `content-type: application/vnd.pmtiles`; Cloudflare API confirmed size
      `546,140,843` bytes and ETag `"5bc0bdd261a7eb3f68dd11a2d926aef5-33"`.

- [x] Do **not** register the archive in Payload's `media` collection — it is a
      public OpenStreetMap basemap, not a photograph subject to **Droits sur
      l'image** or delete-on-revocation.
- [x] Verify HTTP Range delivery over HTTPS (expect `HTTP/2 206`,
      `content-type: application/vnd.pmtiles`, `accept-ranges: bytes`,
      `content-range: bytes 0-126/…`, and an `etag`):

      ```bash
      curl -sI -H "Range: bytes=0-126" \
        https://media.hay2010.eguidar.com/maps/morocco.pmtiles
      ```

      Observed 2026-12-27 by the agent on
      `https://media.hay2010.eguidar.com/maps/morocco-20261226.pmtiles`:
      `HTTP/2 206`, `content-type: application/vnd.pmtiles`,
      `content-length: 127`, `content-range: bytes 0-126/546140843`,
      `accept-ranges: bytes`,
      `etag: "5bc0bdd261a7eb3f68dd11a2d926aef5-33"`,
      `access-control-expose-headers: ETag,Content-Range,Accept-Ranges,Content-Length`.

### 8.3 Public-origin CORS configuration — **VERIFICATION GAP**

MapLibre GL JS and the PMTiles client issue cross-origin `GET` and `HEAD`
requests with a `Range` header from the public website origin to the R2 media
origin. Without CORS exposing `ETag`, `Content-Range` and `Accept-Ranges`, the
browser blocks tile loading.

- [x] Apply a read-only CORS policy to the `hay2010` bucket (Cloudflare
      dashboard → **R2 → `hay2010` → Settings → CORS Policy**, or Wrangler):

      ```json
      {
        "rules": [
          {
            "id": "hay2010-pmtiles-read",
            "allowed": {
              "origins": [
                "https://hay2010.ma",
                "https://staging.hay2010.ma"
              ],
              "methods": ["GET", "HEAD"],
              "headers": ["Range", "If-Match"]
            },
            "exposeHeaders": [
              "ETag",
              "Content-Range",
              "Accept-Ranges",
              "Content-Length"
            ],
            "maxAgeSeconds": 3600
          }
        ]
      }
      ```

      ```bash
      npx wrangler r2 bucket cors set hay2010 --file ./r2-cors-maps.json
      ```

      Add a local origin only temporarily if testing against live R2 from a
      workstation; never allow write methods (`PUT`/`POST`/`DELETE`) in this
      public-origin CORS rule.

      Observed 2026-12-27 by the agent via Cloudflare API: applied rule
      `hay2010-pmtiles-read` with origins `https://hay2010.eguidar.com` (live
      Coolify host), `https://hay2010.ma`, and `https://staging.hay2010.ma`,
      methods `GET`/`HEAD` only, allowed headers `Range`/`If-Match`, exposed
      headers `ETag`/`Content-Range`/`Accept-Ranges`/`Content-Length`,
      `maxAgeSeconds: 3600`.
- [x] Verify the CORS preflight response returns `access-control-allow-origin`,
      `GET` in `access-control-allow-methods`, and `range` in
      `access-control-allow-headers`:

      ```bash
      curl -sI -X OPTIONS \
        -H "Origin: https://hay2010.ma" \
        -H "Access-Control-Request-Method: GET" \
        -H "Access-Control-Request-Headers: range" \
        https://media.hay2010.eguidar.com/maps/morocco.pmtiles
      ```

      Observed 2026-12-27 by the agent on `maps/morocco-20261226.pmtiles`:
      `OPTIONS` preflight returned `HTTP/2 204`,
      `access-control-allow-methods: GET, HEAD`,
      `access-control-allow-headers: range`, and matching
      `access-control-allow-origin` for both `https://hay2010.eguidar.com` and
      `https://hay2010.ma`.
- [x] If the object was previously fetched before the CORS policy existed,
      purge its URL in Cloudflare so stale responses without CORS headers are
      not served from the edge. *(Not needed: the dated key
      `maps/morocco-20261226.pmtiles` was uploaded after CORS was set.)*

### 8.4 Cache rule interaction with ADR-0004 — **VERIFICATION GAP**

- [ ] Keep the §4 **Bypass cache** rule active for Payload-uploaded media on
      `media.hay2010.eguidar.com` so withdrawn photographs disappear
      immediately (`rightsStatus: revoked`, ADR-0004). *(Open: as of 2026-12-27,
      the `eguidar.com` zone has no `http_request_cache_settings` entrypoint
      ruleset yet — §4 Bypass cache rule remains pending.)*
- [ ] The read-only `morocco.pmtiles` archive works with bypass cache, or — to
      cache immutable basemap byte-ranges at the edge **without** weakening
      ADR-0004 for photographs — add a separate cache rule scoped strictly to
      the `maps/` prefix (`starts_with(http.request.uri.path, "/maps/")` on
      hostname `media.hay2010.eguidar.com`), eligible for cache. When
      overwriting `maps/morocco.pmtiles` in place, purge that URL; when using a
      dated key (`maps/morocco-YYYYMMDD.pmtiles`), simply switch
      `MAP_PMTILES_URL`.

### 8.5 Runtime configuration (`MAP_PMTILES_URL`) — **VERIFICATION GAP**

- [x] Set `MAP_PMTILES_URL` in **Coolify → application → Environment Variables**
      to the exact HTTPS URL of the uploaded archive (for example
      `https://media.hay2010.eguidar.com/maps/morocco.pmtiles`). Never pass it
      as a Docker build arg.

      Observed 2026-12-27 by the agent: set runtime-only
      (`is_runtime: true`, `is_buildtime: false`)
      `MAP_PMTILES_URL=https://media.hay2010.eguidar.com/maps/morocco-20261226.pmtiles`
      in Coolify (`hay2010website:main-lq2pkkzpg5uibs6vseonanud`) and restarted
      (`ngqf9ihohawopzvzvsnpqcuz`, status `finished`); `/api/health` returned
      `200` `status: "ok"`.
- [x] Confirm the live response CSP allows that exact first-party R2 media
      origin in `connect-src` and `'self' blob:` in `worker-src`, with zero
      third-party tile hosts and `Permissions-Policy: geolocation=()`.

      Observed 2026-12-27 by the agent on `https://hay2010.eguidar.com/` and
      `/contact`: CSP report-only includes
      `connect-src 'self' https://media.hay2010.eguidar.com; worker-src 'self' blob:`,
      `permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`,
      zero `set-cookie` headers, HTML references
      `https://media.hay2010.eguidar.com/maps/morocco-20261226.pmtiles`, and
      live browser inspection confirmed street-level vector tiles loading via
      HTTP `206` with zero CORS/PMTiles errors and zero third-party map
      requests.
- [ ] When #15 switches the R2 custom domain to `https://media.hay2010.ma`,
      update the CORS origins if needed, update `MAP_PMTILES_URL` in Coolify,
      and restart (no image rebuild required). Record the archive build date,
      object key, SHA-256 checksum, observer and verification date in the
      runbook.
