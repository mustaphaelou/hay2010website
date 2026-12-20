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
