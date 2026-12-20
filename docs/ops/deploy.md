# Deploying HAY2010 — CI → GHCR → Coolify

**Audience:** the developer/operator deploying the site, and whoever takes over.
**Decision record:** [`docs/hosting/deployment-decision.md`](../hosting/deployment-decision.md)
(the stack is decided; this document is the procedure). **Secrets live in Coolify
and GitHub, never in this repository.**

Staging URL: `https://staging.hay2010.ma` (behind Cloudflare Access, decision §1/§6).
Phase 0 before the zone is delegated: a temporary protected Coolify hostname.

---

## 1. The pipeline (one image per merge)

```
push to main ──► verify (ubuntu-24.04-arm)
                   npm ci · typecheck · lint · npm test · npm run check:ops
                   · backup/restore rehearsal on a disposable Postgres
                 └─► image (push only, native arm64, no QEMU)
                       docker build (REQUIRE_ARM64=1) → GHCR :<full-commit-sha>
                       pull the pushed tag · run it · check /api/health,
                       X-Robots-Tag, /robots.txt
                 └─► deploy (main only)
                       PATCH Coolify application docker_registry_image_tag=<sha>
                       POST /api/v1/deploy · poll until status=finished
                       optional: smoke the staging URL through Cloudflare Access
```

Workflow: [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).
The required check is `CI required`, which aggregates verification and CMS
acceptance; the image job runs only for pushes (PRs verify the code, not the
registry). The gate is **enforced** on `main` by the `Protect main` ruleset
(id `29416178`, enforcement `active`): it requires `CI required` on a branch
that is up to date with `main`, requires a pull request, requires linear
history, and refuses force pushes and branch deletion. The API state, the probe
refusals and the failing-pull-request observation are recorded in
[`docs/security/evidence/2026-12-13-main-ruleset.md`](../security/evidence/2026-12-13-main-ruleset.md)
([#117](https://github.com/mustaphaelou/hay2010website/issues/117)). The merged
commit is the image tag — the sha is the rollback unit, and `latest` is never
used (decision §5).

**Bypass.** The ruleset grants `bypass_mode: always` to the **repository admin**
role (`actor_type: RepositoryRole`, `actor_id: 5`), so an administrator can push
to `main` directly or merge without waiting for the check. That is deliberate:
it keeps a broken CI recoverable and lets the owner act during an incident
without editing the ruleset. Every use is auditable — a bypass appears in the
repository audit log against the actor and the ref, and the administrator
records the reason in the ticket that needed it. Bypass is for recovery, not for
routine merges.

The pull-request rule requires **zero approvals**: a change needs a pull
request, but no reviewer, so a solo owner is never blocked on a second person.
It cannot be used to skip CI — `CI required` is still required, and the zero
approval count changes nothing about that. Linear history also means an
integration pull request is merged with **squash** or **rebase**, never with a
merge commit.

The first run on `integ/p1-website` builds an image but does not deploy; staging
follows `main`, as the decision states.

## 2. What makes one image work on staging and production

The image is **identical** for both environments. Everything that differs is a
runtime variable set in Coolify:

| Variable | Staging | Production (later) |
|---|---|---|
| `SITE_ENV` | `staging` | unset or `production` |
| `FORMS_ENABLED` | `false` | `false` until F-211 |
| `NEXT_PUBLIC_SERVER_URL` | staging URL (runtime) | production URL (runtime) |

`SITE_ENV=staging` makes `proxy.ts` add `X-Robots-Tag: noindex, nofollow` to every
response and serve a disallow-all `/robots.txt`. Production behaviour is
untouched; flipping the variable needs a restart, not a rebuild.

## 3. Manual deploy (when CI is unavailable)

Prerequisites: `COOLIFY_API_URL` (e.g. `https://coolify.example.com`), an API
token with **write + deploy** abilities, the application UUID, and a commit sha
that already has an image in GHCR.

```bash
# Pin the image tag on the application
curl --fail --silent --show-error -X PATCH \
  "$COOLIFY_API_URL/api/v1/applications/$COOLIFY_APP_UUID" \
  -H "Authorization: Bearer $COOLIFY_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"docker_registry_image_tag":"<full-commit-sha>"}'

# Deploy and capture the deployment uuid
curl --fail --silent --show-error -X POST \
  "$COOLIFY_API_URL/api/v1/deploy?uuid=$COOLIFY_APP_UUID" \
  -H "Authorization: Bearer $COOLIFY_API_TOKEN"

# Watch it (repeat until finished / failed)
curl --fail --silent --show-error \
  "$COOLIFY_API_URL/api/v1/deployments/<deployment_uuid>" \
  -H "Authorization: Bearer $COOLIFY_API_TOKEN" | jq '.status'
```

Expected: Coolify pulls the tag (~420 MB the first time), starts the container,
waits for the health check and switches traffic. A container that starts but
fails `/api/health` keeps the previous release running.

**Why PATCH then POST:** Coolify's deploy webhook only deploys the application's
*saved* image tag — it cannot carry a new one. The `docker_tag` deploy parameter
only applies to preview deployments. Verified against the Coolify 4.7.9 API
contract (note §2, §7): `docker_registry_image_tag` on the application + the
deploy endpoint.

## 4. Rollback by tag (target: minutes)

The image tag is the rollback unit.

The GHCR package is bounded by the weekly **Registry retention** workflow
([`registry-retention.yml`](../../.github/workflows/registry-retention.yml)):
it keeps the ten newest image versions tagged with a full commit sha and deletes
older versions, including old attestation versions. Those ten tags are the
candidates this section rolls back through. Manual runs default to a dry run;
the scheduled run prunes. The first scheduled run is pending a published image —
no retention run has been recorded yet
([evidence](../security/evidence/2026-12-13-registry-retention.md)).

**Option A — GitHub Actions:** run **Rollback staging image**
([`.github/workflows/rollback.yml`](../../.github/workflows/rollback.yml)) with the
previous commit sha and a reason. It pins the tag, redeploys and waits.

**Option B — Coolify UI (second operator):** application → *General → Docker
Registry → Docker Image Tag or Hash* → previous full sha → **Save** → **Redeploy**
→ watch *Deployment Logs* until healthy.

**Option C — CLI:** the PATCH + deploy + poll sequence from §3 with the previous
sha.

After a rollback, verify the release actually serving:

```bash
curl -sS https://staging.hay2010.ma/api/health   # needs the Access service token
# -> {"status":"ok","service":"hay2010-website","version":"<sha>",…}
```

### Migration caveat (forward-only)

An image rollback does **not** reverse a database migration. There are no
migrations before Payload (#29/#30), but the procedure is decided now:

1. **No migration in the failed release** → rollback by tag only.
2. **Backward-compatible migration** → rollback by tag, fix forward.
3. **Incompatible migration** → stop the app, restore the pre-migration dump
   (Coolify *Import backup* or `scripts/restore-postgres.sh`), then roll back the
   image tag and redeploy.

Before any migration-bearing release, take a dump:

```bash
docker exec hay2010-postgres pg_isready -U postgres
PG_CONTAINER=hay2010-postgres PGDATABASE=hay2010 \
BACKUP_RCLONE_REMOTE=r2:hay2010-backups/postgres \
  bash scripts/backup-postgres.sh
```

**Migrations never run on application start.** With `output: "standalone"` the
runtime image contains only traced files — no Payload CLI, no `payload.config.ts`.
The `migrator` stage exists in the `Dockerfile` (verified 2026-11-26): build it as a
separate tag and run it once, before the new app container takes traffic:

```bash
docker build --target migrator -t <image>:<sha>-migrate .
docker run --rm --env-file /path/to/app.env <image>:<sha>-migrate npx payload migrate
```

**Status: no CI job runs this yet** (`.github/workflows/ci.yml` has no migration step, checked
2026-11-26). Running the migrator before the tag PATCH/deploy is therefore an **explicit operator
step**, not something the pipeline does for you. Run `npm run migrate:status` with the deployment's
`DATABASE_URL` afterwards and confirm every row shows `Ran = Yes`. Do not pin the new image tag before
the migration succeeded, and never run two versions concurrently against a half-migrated schema.

## 5. Coolify application configuration (operator, one-time)

Recorded in [`docs/ops/external-steps.md`](external-steps.md) §2. Summary:

- application type **Docker Image**: `ghcr.io/mustaphaelou/hay2010website`, tag
  = full commit sha, port `3000`, domain `staging.hay2010.ma`;
- health check: leave the dashboard HTTP check **disabled** (the image has no
  curl/wget) so Docker uses the image `HEALTHCHECK`, or use a CMD check with the
  same `node -e "fetch(...)"` command;
- runtime environment variables from the decision §6 item 6 plus `SITE_ENV=staging`,
  `FORMS_ENABLED=false`;
- image retention (“images to keep”) ≥ 10 so local rollback candidates survive
  Docker cleanup; Coolify's own rollback tab relies on images still on the host,
  which is why tag pinning is the documented path;
- no build commands, no automatic migrations on start, no preview deployments.

### Production Compose stack (ticket #76)

For a Coolify **Docker Compose** application deployed from `main`, the root
[`docker-compose.yml`](../../docker-compose.yml) is the single stack definition.
It builds the unmodified `Dockerfile`: `web` uses the `runner` target (internal
port 3000 only, no host port, Dockerfile healthcheck inherited, waits for a
healthy database), `hay2010-postgres` pins `postgres:17-alpine` by digest with
the sole named volume `postgres_data`, and `migrator` uses the `migrator` target
behind an opt-in `migrate` profile with `restart: "no"`. No service sets
`container_name`, so rolling deploys and co-located staging/production stacks do
not collide.

This is the Compose deployment path added by #76; it does not change the GHCR
image pipeline above for image-based Coolify applications. A Compose application
builds on the VPS, so use it only where the host meets the ≥8 GB guidance in
`docs/hosting/deployment-decision.md` §3.2; CI-built image tags stay the rollback
unit for image deployments. The `postgres_data` volume is persistence, not an
off-VPS backup: the nightly `pg_dump` to `hay2010-backups` remains a separate
operator/Coolify schedule (`scripts/backup-postgres.sh`).

Core production variables (`POSTGRES_PASSWORD`, `PAYLOAD_SECRET`,
`BETTER_AUTH_SECRET`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`,
`NEXT_PUBLIC_SERVER_URL`) fail fast at config time. `DATABASE_URL` is derived
from the `POSTGRES_*` values when unset
and an explicit value overrides it; `CONTENT_SOURCE=cms`, `SITE_ENV=production`
and `FORMS_ENABLED=false` are the overridable defaults. `APP_VERSION` falls back
to Coolify's `SOURCE_COMMIT` and is the only build argument `web` passes; the
site origin is runtime-only and `migrator` takes no build arguments (#80). See
[`.env.example`](../../.env.example) for the safe placeholders and the URL-safe
password guidance.

`PAYLOAD_SECRET` and the separate `BETTER_AUTH_SECRET` carry a strength floor
(#109): a running CMS refuses to start when either is shorter than 32
characters or uses fewer than 12 different characters, so generate each one
separately (`openssl rand -base64 32`) rather than inventing a passphrase. The
image build still runs without them. Staff social sign-in is optional per
provider: `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`,
`LINKEDIN_CLIENT_ID`/`LINKEDIN_CLIENT_SECRET` and
`FACEBOOK_CLIENT_ID`/`FACEBOOK_CLIENT_SECRET` are passed through by Compose;
both values of a pair or neither, and each enabled provider needs the callback
URL `https://<host>/api/auth/callback/<google|linkedin|facebook>` registered in
its console (see `docs/ops/runbook.md` §3 and `docs/ops/external-steps.md` §6).

Container hardening is repository-controlled (#112): `web` and `migrator` drop
every Linux capability, set `no-new-privileges:true` and are capped at 1 CPU and
1 GiB each. Postgres keeps its image defaults because its entrypoint drops from
root to the `postgres` user with setuid, which a capability drop would remove.
Coolify's own container options (such as a read-only root filesystem or further
resource caps) are dashboard evidence for the quarterly checklist, not settings
this repository enforces; the read-only root filesystem is adopted only after it
has been tested on staging (#104).

An ordinary deploy never runs migrations. After a backup, run them explicitly:

```bash
docker compose --profile migrate run --rm migrator
npm run migrate:status   # with the deployment's DATABASE_URL
```

On the Coolify application (no one-off exec endpoint), the equivalent is one
deploy with `COMPOSE_PROFILES=migrate` in the application environment: the
one-shot `migrator` service starts beside `web`, applies the migrations and
exits, then clear `COMPOSE_PROFILES` so later deploys never run it implicitly.
Verified 2026-12-02 on the empty production database: the deploy finished, the
migrator exited after applying both committed migrations, and
`/api/users/init` returned 200 (`initialized: false`) before the first admin
account was created.

**The stack now enforces that order.** `web` is unhealthy until the database is
migrated: `/api/health` answers 503 with `checks.schema: "missing"` while
`checks.database` stays `"ok"`. Docker reports the container `unhealthy`, the
`public` proxy keeps it out of rotation, and Coolify keeps the previous release
running — instead of a green deployment that answers 404 on every page (the
content seam fails closed on a missing table, so the failure used to be silent).
Run the migrator and the same container turns healthy without a restart.

### Deploying the Compose stack without Coolify (bare VPS)

The default stack publishes no host port, so a host without Traefik in front of
it needs the opt-in `public` profile, which adds a Caddy reverse proxy
([`deploy/Caddyfile`](../../deploy/Caddyfile)):

```bash
docker compose up -d hay2010-postgres                 # wait for healthy
docker compose --profile migrate run --rm migrator    # after the backup
SITE_DOMAIN=hay2010.ma docker compose --profile public up -d
```

`SITE_DOMAIN` is required by that profile only — it is deliberately *not* a
fail-fast `:?` interpolation, because Compose interpolates the whole file and a
Coolify deployment must keep resolving without it. Caddy obtains and renews the
certificate for that domain; set `SITE_DOMAIN=:80` to serve plain HTTP behind an
external TLS terminator, and `HTTP_PORT` / `HTTPS_PORT` when 80/443 are already
taken. Certificates and the ACME account survive a redeploy in the `caddy_data`
and `caddy_config` volumes. The default stack still binds no host port.

Media needs the `S3_*` block. With `S3_BUCKET` unset Payload writes uploads into
the ephemeral `web` container, so every redeploy deletes the images the owner
uploaded. `web` is deliberately given no volume: that misconfiguration must stay
visible rather than be masked by a durable container filesystem.

Storage is switched atomically: Runtime Config refuses a partial block (a
`S3_BUCKET` without its five companions fails the build and the boot), so write
all six values in one Coolify bulk update and redeploy. To roll the media switch
back, clear `S3_BUCKET` alone and redeploy: the app boots on the local-disk
fallback and every other storage value is ignored. Restoring the six values is
the roll-forward. `npm run test:cms` proves the same six-variable contract
against the loopback S3 server, including the withdrawal delete.

**Preview deployments** (if enabled later) must set an **empty** `S3_BUCKET` in
the preview environment, so a pull-request build can never write into the
production `hay2010` bucket. The production bucket token is not a preview
credential.

Verification path (config checks need only the Compose CLI; the live smoke test
needs a Docker daemon and uses an isolated project name with full `down -v`
teardown):

```bash
npm run verify:compose        # fail-fast, derivation, overrides, profile isolation, structure
npm run verify:compose:live   # + build both targets, the unmigrated-database guard,
                              #   migrations, /api/health, /admin/login, Caddyfile
```

## 6. Verification after a deploy

1. Deployment log: `finished`, container healthy.
2. `GET /api/health` → 200, `"status":"ok"`, `"checks":{"config":"ok"}`, `"version"` = the deployed sha.
3. `GET /` → 200 with `X-Robots-Tag: noindex, nofollow`.
4. `GET /robots.txt` → `User-agent: *` / `Disallow: /`.
5. The site renders (header, main, footer) — the full content/accessibility/performance check is the
   P1 audit, [`docs/build/p1-audit.md`](../build/p1-audit.md) (ticket #33); read it before public launch.

Handover context (training, editor guide, ownership record, remaining human actions):
[`docs/handover/README.md`](../handover/README.md) and [runbook §8](runbook.md).

## 7. What is verified, what is not (this repository, 2026-11-26)

Verified locally on this x86_64 host:

- production build, HTTP suite and ops checks (`/api/health` no-DB/down/up,
  staging header + robots, forms floor);
- Docker image builds and runs (amd64 locally), health + staging header +
  robots verified in the running container;
- backup → rclone → restore rehearsal with verified rows (see runbook record);
- workflow YAML valid per `actionlint 1.7.7`.

**Not verified here (operator/infrastructure):** the native ARM64 image build
and GHCR push (needs `ubuntu-24.04-arm`), any real Coolify deploy/rollback, the
real R2 bucket, Cloudflare Access, the nightly Coolify backup schedule, and
Postgres 17 production behaviour (the rehearsal uses 16). These are listed as
gaps in [`docs/ops/external-steps.md`](external-steps.md).
