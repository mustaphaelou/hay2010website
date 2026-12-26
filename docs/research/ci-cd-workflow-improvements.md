# CI/CD workflow improvements for hay2010website

**Last updated:** 2026-12-13
**Scope guard:** read-only research for `mustaphaelou/hay2010website` (`main`). No workflow, Dockerfile or application file was changed; this note is the only artefact. The stack (Next.js 16.4.6 App Router + embedded Payload 3.94.2, ARM64 VPS, Coolify, GHCR sha tags, Cloudflare) is treated as decided, per [`docs/hosting/deployment-decision.md`](../hosting/deployment-decision.md). Claims are tagged **verified** (a log, an API response, a source file or a primary doc says so) or **inference** (my reading of evidence that no single source states outright). Run data is from the GitHub Actions API on 2026-12-13; doc versions are noted where they matter.

## TL;DR

- **The pipeline's shape is right; its enforcement is absent.** `verify → image → deploy` with one immutable sha tag per merge is the correct design for a single ARM64 VPS. But `main` has **no branch protection and no rulesets** (verified: `GET /branches/main/protection` → 404 "Branch not protected"; `GET /rulesets` → `[]`), so nothing is actually required. The ci.yml comment calling `verify` "the merge gate" is aspirational.
- **P0, and the reason most releases have not shipped:** the image job's smoke test has been failing on most `main` pushes since 2026-12-03 with `echo: write error: Broken pipe`. `set -euo pipefail` + `echo "$home" | grep -q …` at [`.github/workflows/ci.yml:254`](../../.github/workflows/ci.yml) makes a *successful* assertion fail. Every `main`-push failure since 2026-12-03 is this one step — six failures across the eight most recent runs (one cancelled, one passed) — so no image is pushed and nothing deploys for those commits.
- **P0, gate topology:** `cms` declares `needs: verify` but nothing declares `needs: cms` (verified). On a `main` push `image` and `cms` start in the same second — run 49034785293 shows both at `22:34:37` — so CMS acceptance is a side branch the deploy never waits for.
- **P0, false green:** the deploy job and the nightly backup watchdog both report **success** while doing nothing. There are zero repository secrets and zero repository variables (verified), and the `staging` environment has 0 secrets / 0 variables, so `deploy` hits its "Coolify not configured" notice and exits 0 in ~4 s, and the watchdog exits 0 in ~3 s. A green checkmark currently means "configuration absent", not "deployed" or "backup is fresh".
- **Cost is not a problem, so stop optimising it.** The repository is **public** (verified), and standard GitHub-hosted runners are free and unlimited on public repositories — including the 4-core ARM64 `ubuntu-24.04-arm` label ([S7], [S8]). Every CI minute here is $0. Optimise wall-clock and signal quality, not spend.
- **Wall-clock is already fine: ~4–5 min per `main` push**, measured (verify 140–184 s, `cms` 87–100 s, `image` 108–119 s, `deploy` 4 s). The one free structural win is running `cms` in parallel with `verify` instead of after it: **~1.5 min off every PR** at zero cost to the push path.
- **Supply chain is thin but not exotic:** actions are on current majors (`checkout@v7`, `setup-node@v7`, `docker/*@v7`) **except `actions/upload-artifact@v4`** while v7.0.2 is current (verified); no Dependabot, no Renovate, no `persist-credentials: false`, no image scan, no SBOM. BuildKit already publishes **max-level provenance** because the repo is public ([S30]) — so `cosign` would be a second signature system nobody verifies.
- **Do not add:** self-hosted runners (GitHub's own docs say "almost never … public repositories" [S10]), a merge queue (**not available** to user-owned repositories [S4]), per-PR preview environments, Terraform-managed GitHub, Kubernetes, a separate CMS service, Nx/Bazel, or cosign.

## 1. What the pipeline is today (verified)

| Job | `runs-on` | `needs` | `if` | Timeout | Measured | Where |
|---|---|---|---|---|---|---|
| `verify` | `ubuntu-24.04-arm` | — | — | 30 min | 140–184 s | [ci.yml:49](../../.github/workflows/ci.yml) |
| `cms` | `ubuntu-24.04-arm` | `verify` | — | 30 min | 87–100 s | [ci.yml:123](../../.github/workflows/ci.yml) |
| `image` | `ubuntu-24.04-arm` | `verify` | `event == 'push'` | 30 min | 108–119 s (27 s when it failed) | [ci.yml:154](../../.github/workflows/ci.yml) |
| `deploy` | `ubuntu-24.04` | `image` | `push && ref == main` | 20 min | **4–5 s (no-op)** | [ci.yml:265](../../.github/workflows/ci.yml) |

Step-level timings from run **47823980274** (2026-12-07, the last `main` push where all four jobs reported green): `npm ci` 13 s, typecheck 5 s, lint 4 s, build + 6 HTTP scenario groups **82 s**, migrate 2 s, ops checks 8 s, rclone install 1 s, backup rehearsal 3 s; `cms` install 22 s + acceptance 68 s; image setup 6 s, build+pull 84 s, smoke test 9 s. Run **47540038715** (2026-12-05) matches within noise (verify 179 s, cms 87 s, image 108 s).

### 1.1 P0 — the smoke test fails when it succeeds

`ci.yml:234-263` boots the pushed image twice and asserts runtime-origin behaviour. Six of those assertions pipe a variable into `grep` (line numbers in comments):

```yaml
          echo "$headers"                                  # 242
          echo "$headers" | grep -qi '^x-robots-tag: …'    # 243
          echo "$robots"  | grep -qx 'Disallow: /'         # 246
          echo "$home"    | grep -q "rel=\"canonical\" href=\"${ORIGIN}\""   # 254
          echo "$sitemap" | grep -q "<loc>${ORIGIN}</loc>"                   # 256
          echo "$robots"  | grep -q "^Sitemap: ${ORIGIN}/sitemap.xml$"       # 258
```

The mechanism is documented on both sides. GNU grep: "`-q` … **Exit immediately with zero status if any match is found**, even if an error was detected" [S39]. Bash: with `pipefail`, "the return value of a pipeline is the value of the last (rightmost) command to exit with a non-zero status" [S38]. So `grep -q` finds the canonical link in `<head>` and exits while `echo` is still writing; `echo` gets `EPIPE`, reports `write error: Broken pipe` and returns non-zero; `pipefail` propagates it; `set -e` aborts a **passing** assertion. The exact log line (run 49034785293, "Build ARM64 image and push to GHCR"):

```
/home/runner/work/_temp/126772c4-451a-4ea7-9d06-a9eba307f583.sh: line 40: echo: write error: Broken pipe
##[error]Process completed with exit code 1.
```

Script line 40 maps to `ci.yml:254`, the production-posture canonical assertion. Lines 238–240 already use the safe form (`grep -q … /tmp/health.json`) — that is why only the production-posture block fails: the home page HTML exceeds the 64 KiB pipe buffer, while `robots.txt` and the header block usually do not (**inference**, supported by which line fails and which do not). **Every `main`-push failure since 2026-12-03 is this step — six failures across the eight most recent runs**: 49034785293, 49032975085, 49021098334, 49015424094, 48884370881, 48880681614 (I read five of those logs directly; all show `line 40`). The seventh run in that window, 49020708837, was cancelled; the eighth, 47823980274 on 2026-12-07, passed the same assertion, so this is a race rather than a deterministic error. Because `image` fails, `deploy` is skipped: **no artefact and no deploy for those merges**, and the red X points at the registry build rather than at a test.

**Fix (P0-1).** Never pipe into `grep -q` under `pipefail`. Use a file, or pure shell matching:

```yaml
      - name: Smoke-test the pushed image (runtime configuration, no rebuild)
        run: |
          set -euo pipefail
          …
          curl -fsS http://127.0.0.1:3000/ -o /tmp/home.html
          grep -q "rel=\"canonical\" href=\"${ORIGIN}\"" /tmp/home.html   # file, not a pipe
          # or, with no pipeline at all:
          # [[ "$(cat /tmp/home.html)" == *"rel=\"canonical\" href=\"${ORIGIN}\""* ]]
```

Do **not** "fix" it with `set +o pipefail` around the assertions: that hides real failures and leaves the next `echo | grep -q` just as broken. Expected effect: restores the only release path. Note what this bug has been hiding: with zero Coolify secrets (§5.2) the `deploy` job is *also* a no-op, so **as the repository stands today there is no working CI deploy path at all** — fixing the pipe is necessary, not sufficient. Effort: one 10-line edit + re-run of the failed commits.

### 1.2 P0 — `cms` is not in the gate

```yaml
cms:
  needs: verify          # ci.yml:130
image:
  needs: verify          # ci.yml:156
  if: github.event_name == 'push'
deploy:
  needs: image           # ci.yml:267
```

Nothing needs `cms`. GitHub's semantics are explicit: "Use `jobs.<job_id>.needs` to identify any jobs that **must complete successfully** before this job will run… If a job fails or is skipped, all jobs that need it are skipped unless the jobs use a conditional expression that causes the job to continue" [S1]. The run graph proves it: in run 49034785293 `cms` and `image` both started at `22:34:37Z`. A red `cms` therefore leaves `image` and `deploy` untouched — CMS acceptance is advisory today.

**Fix (P0-2) — parallel, then gate.** `cms` currently pays ~1.5 min of pure serialisation behind `verify` for a "fail fast" that costs nothing to lose on a public repo. Invert it:

| Topology | PR wall-clock (measured) | `main` push wall-clock | Gate correct? |
|---|---|---|---|
| today: `cms needs verify`, `image needs verify` | ~3 m 50 s (verify 2 m 20 + cms 1 m 28) | ~4 m 30 s – 5 m | **no** |
| `cms` parallel to `verify`; `image needs [verify, cms]` | **~2 m 20 s** | ~4 m 30 s – 5 m | yes |
| `image needs cms`, `cms needs verify` (serial) | ~5 m 40 s | ~6 m 30 s | yes, but slower |

```yaml
jobs:
  verify: { … }                       # unchanged
  cms:
    # drop `needs: verify` — nothing it asserts depends on verify's output
    runs-on: ubuntu-24.04-arm
    timeout-minutes: 20
  image:
    needs: [verify, cms]              # was: needs: verify
    if: github.event_name == 'push'
  deploy:
    needs: [image]                    # cms already gates image
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
```

`if:` interaction to keep in mind while editing: a bare `if:` (no `success()`/`always()`/`failure()`) does **not** override a failed dependency — only a status function "causes the job to continue" [S1]. Never put `always()` on `deploy`; it would deploy straight through a failed `image`.

### 1.3 P0 — required checks, the aggregate gate, and path filters

Required status checks "must have a `successful`, `skipped`, or `neutral` status before collaborators can make changes" [S2]. That single sentence decides three design questions:

1. **A job skipped by `if:` is fine as a required check** (it reports `skipped`). This is how the `image`-only-on-push and docs-only skips stay mergeable.
2. **A workflow skipped by `on.pull_request.paths` is not.** "If a workflow is skipped due to branch filtering, path filtering, or a commit message, then checks associated with that workflow will remain in a **"Pending"** state. A pull request that requires checks to be successful will be blocked from merging" [S3]. So workflow-level `paths` + required checks = a permanently blocked PR.
3. **A merge queue is not an option here.** "Pull request merge queues are available in any public repository **owned by an organization**…" [S4]. This repository is public but owned by a user account (verified), so the substitute for "branch is never broken" is the strict required-check setting ("Require branches to be up to date before merging", [S2]) plus a linear history.

The gap is already visible in prose: [`docs/ops/deploy.md:30`](../ops/deploy.md) says "Every merge is blocked on `verify`" — true of the intended design, false of the repository's current settings.

**Fix (P0-3) — one ruleset, one aggregate check.** Protect `main` with a repository ruleset (not classic protection: one rule, explicit bypass list, and it also covers tags), requiring the single check `CI required`:

```yaml
  required:
    name: CI required
    if: always()                       # must run even when a dependency failed
    needs: [verify, cms]
    runs-on: ubuntu-24.04
    steps:
      - name: Aggregate the gate
        run: |
          for r in "${{ needs.verify.result }}" "${{ needs.cms.result }}"; do
            case "$r" in
              success|skipped) ;;        # skipped = intentional (docs-only path filter)
              *) echo "::error::gate job was $r"; exit 1 ;;
            esac
          done
```

`always()` here is correct and is *not* the deploy footgun: this job asserts on `needs.*.result` and never deploys. Add `detect` (a `dorny/paths-filter` step, or `git diff --name-only` against `github.event.pull_request.base.sha` / `github.event.before`) as the first job, give `verify`/`cms` `if: needs.detect.outputs.code == 'true'`, and the docs-only case costs one ~10 s job instead of 4 min. How often that matters is a judgement call — this repository's research notes are Markdown-heavy, and run 49033682947 (`docs/tesla-design-research`) spent 5 m 17 s of runners on a Markdown-only diff. With free minutes the only cost is latency.

Letting the aggregate job absorb skips has a second benefit: if a future path filter, matrix leg or `if` swallows a gate job, `CI required` still reports, and the PR does not hang in "Pending".

**The remaining P0s live where their subject lives:** P0-4 (the deploy/watchdog "green no-op") is §5.2, P0-5 (the deploy/rollback race on Coolify's single mutable `docker_registry_image_tag`) is §4.2, and P0-6 (assert the served sha) is §4.3.

## 2. Speed and cost

**Verdict: the pipeline is fast enough, and cost is zero. Do the structural fix (P0-2) and stop.** Total CI compute per `main` push is ~5 job-minutes on free runners; a full rebuild of the Docker image is 84 s warm and 114 s including pull/smoke.

| Proposed optimisation | Evidence | Verdict |
|---|---|---|
| `setup-node` `cache: npm` vs manual `actions/cache` | already used at [ci.yml:74](../../.github/workflows/ci.yml); docs: "using their respective setup-* actions requires minimal configuration and will create and restore dependency caches for you" [S9] | **keep as is.** A manual `.npm` cache adds a key to maintain for no gain. `npm ci` is 13–22 s warm. |
| Cache `.next/cache` between runs | Next's own guide ships the exact `actions/cache` recipe for `~/.npm` + `.next/cache` [S28]; GitHub scopes caches per branch and PR caches to `refs/pull/.../merge` [S9] | **try, P1, low upside.** `build + 6 scenarios` is 82 s total; the build is maybe half, and Next 16.4's build "Bundles client, server, and edge code with Turbopack (or webpack)" [S28] — so the win is unproven here. Measure before keeping. |
| Remote build cache (Turborepo/Nx) | one package, one `next build` target, three builds in three *different* environments (verify, cms, Docker) | **overkill.** A remote cache needs a server/token and cannot dedupe the Docker build (different base image, different `output`). |
| Test sharding | 6 scenario groups run sequentially inside one `vitest run` in 82 s; each extra runner pays 13 s `npm ci` + orchestration | **not worth it** below ~3 min of tests. |
| Reuse the CI `.next` build in the image | `output: "standalone"` is only set when `NEXT_STANDALONE=1` ([next.config.ts:107](../../next.config.ts)), and `next start` is the suite's server — the two artefacts are not interchangeable ([S27]); the Docker build is also hermetic by design ([Dockerfile:28-56](../../Dockerfile)) | **do not.** The 84 s cached build is cheaper than an artefact-transfer contract. |
| `ubuntu-24.04-arm` for every job | ARM matters only where native binaries resolve (`sharp`, `@next/swc`, `@tailwindcss/oxide`). `deploy` and the watchdog run `curl`/`jq`/`aws` only | **keep ARM for `verify`/`cms`/`image`; pin the other two to `ubuntu-24.04`.** No billing difference ([S7]: both are 4-core/16 GB and free on public repos), but the ARM pool is smaller — one less queue to sit in. |
| Docker `gha` cache | already `cache-from/to: type=gha,scope=image` ([ci.yml:196-197](../../.github/workflows/ci.yml)); the backend is "Experimental", defaults its scope to `buildkit`, and a second image build overwrites the scope unless you name it [S29] | **keep.** Scope is already named; only the 10 GB repo cache limit [S8] constrains it. |
| `RUN --mount=type=cache,target=/root/.npm` in the Dockerfile | a BuildKit cache mount lives in the builder's local state, not in the registry; on an ephemeral runner it only helps within one build | **harmless, near-useless in CI.** Leave it for local `docker build` speed; do not count it as a CI cache. |

One real duplicate remains after P0-2: `npm ci` runs in three jobs (13 s, 22 s, ~15 s) and `next build` runs three times. Neither is worth a shared-artefact mechanism; both are already inside the noise of a 5-minute pipeline.

## 3. Supply-chain hardening

### 3.1 Pinning and update policy

Actions are referenced by major tag: `checkout@v7`, `setup-node@v7`, `docker/setup-buildx-action@v4`, `docker/login-action@v4`, `docker/build-push-action@v7`, `upload-artifact@v4`. That is **current except `upload-artifact`**: latest releases on 2026-12-13 were `checkout v7.0.1`, `setup-node v7.2.0`, `attest v4.2.2`, `build-push-action v7.4.0`, `login-action v4.8.0`, `setup-buildx-action v4.4.1`, **`upload-artifact v7.0.2`** while the repo pins `v4` (verified via the Releases API). Nothing has been nagging: there is no `.github/dependabot.yml` and no `renovate.json` (verified).

GitHub's current recommendation has changed twice, and both statements are worth reading together:

- "Pin references to actions to a commit SHA… When selecting a SHA, you should verify it is from the action's repository and not a repository fork" [S10].
- "The best measure is to **lock your workflow dependencies with a lockfile**… This is the strongest protection available, and **supersedes SHA pinning** for repositories that adopt it" [S10]. Lockfiles (`.github/workflows/actions.lock`, generated by `gh actions-lock`) went GA on 2026-10-28 and also pin transitive dependencies [S11].

Caveat, and it decides the plan: the concept page is unscoped [S11], but the how-to page is gated "**GitHub Enterprise Cloud**" [S12], while the GA changelog claims Enterprise Cloud, data residency, Team and Free. **Whether lockfiles are available to this personal-account repository is unverified** — check `gh extension install github/gh-actions-lock` before planning around it. Until then, SHA pinning with a version comment is the documented, available path, and Dependabot maintains exactly that form: it "updates the version documentation of GitHub Actions when the comment is on the same line, such as `actions/checkout@<commit> #<tag or link>`" [S10]. One trade-off to accept knowingly: "Dependabot only creates alerts for vulnerable actions that use semantic versioning and **will not create alerts for actions pinned to SHA values**" [S10] — so pinning trades vulnerability alerts for immutability; Dependabot *version updates* still work.

### 3.2 Dependabot vs Renovate

Dependabot is native, needs no installation, and now covers the three things people used to choose Renovate for: `groups`, `multi-ecosystem-groups` (one PR across npm + docker + actions) and per-ecosystem schedules [S17]. Renovate requires a hosted app (Mend), a self-hosted instance, or an action, plus an onboarding PR before it touches anything [S37]. For one maintainer and four ecosystems, **Dependabot, grouped** — the extra moving part buys nothing here.

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: github-actions     # directory MUST be "/" for Actions [S16]
    directory: "/"
    schedule: { interval: weekly }
    groups: { actions: { patterns: ["*"] } }
  - package-ecosystem: npm
    directory: "/"
    schedule: { interval: weekly }
    groups:
      payload: { patterns: ["payload", "@payloadcms/*"] }
      next:    { patterns: ["next", "react", "react-dom", "eslint-config-next"] }
      dev:     { dependency-type: development }
    open-pull-requests-limit: 5
  - package-ecosystem: docker
    directory: "/"
    schedule: { interval: weekly }
    # optional: add `multi-ecosystem-group: ci` to all three entries (plus a
    # top-level `multi-ecosystem-groups:` block) to fold them into one PR [S17]
  - package-ecosystem: docker-compose   # docker-compose.yml pins postgres:17-alpine
    directory: "/"
    schedule: { interval: weekly }
```

Two deliberate exceptions: do **not** group `@payloadcms/*` with anything else (the `@payloadcms/*` packages and `payload` are pinned to the same `3.94.2` and must move together), and do **not** let Dependabot auto-bump `next` across a major without a human, because AGENTS.md warns this Next is not the Next anyone remembers.

### 3.3 Permissions, credentials, provenance

| Item | Today (verified) | Change | Effect |
|---|---|---|---|
| Token scope | top-level `permissions: contents: read`; `image` adds `packages: write` | keep. Add `id-token: write` + `attestations: write` only to jobs that attest | least privilege already matches GitHub's guidance [S10] |
| Persisted git credentials | `actions/checkout@v7` with defaults in all three workflows — the token is written to the local git config [S36] | `with: persist-credentials: false` on every checkout | nothing in these jobs pushes; removes a live credential from the workspace during `npm ci`/tests |
| Provenance | `docker/build-push-action` already attaches **`mode=max` provenance for public repositories** automatically [S30][S31] | nothing, or `provenance: mode=max` explicitly for readability | you already have SLSA provenance in the registry; it is discoverable with `docker buildx imagetools inspect` |
| GitHub artifact attestation | absent | `actions/attest@v4` with `subject-name`/`subject-digest` from the build step's `digest` output, `push-to-registry: true` [S13] | a signed statement GitHub stores and `gh attestation verify oci://…` can check. Available: attestations on Free/Pro/Team are "*only* available for public repositories" [S13] — this repo qualifies |
| SBOM | absent | `sbom: true` on the build step (one input, `--attest=type=sbom`) [S30] or `anchore/sbom-action` if you want a file artefact | "SBOM attestations aren't automatically added" [S30] — this is the actual gap, not provenance |
| Image scan | absent | `aquasecurity/trivy-action` after push, `image-ref` by digest, `severity: HIGH,CRITICAL`, `ignore-unfixed: true`, `exit-code: "1"` (inputs verified in the action's `action.yaml` [S32]) | blocks a merge on a critical CVE in the base layer; ~10–20 s on a 420 MB image |
| cosign | absent | **skip** | keyless signing needs an OIDC identity per signature [S33]; Coolify does not verify signatures, so this adds a second signature system with no consumer. Revisit only when something verifies |
| dependency review | absent | `actions/dependency-review-action` on `pull_request` | available for "public repositories" [S14]; catches a vulnerable new dependency in the PR diff |
| CodeQL | absent | default setup (no YAML) | "Code scanning is available for… public repositories on GitHub.com" [S15]; TS/JS is supported by default setup |
| OpenSSF Scorecard | absent | weekly `push` + `schedule` workflow, `publish_results: true` | free for public repos; requires `id-token: write` to publish [S34]. It will immediately flag the unpinned actions, which is a useful forcing function |
| GHCR retention | one tag per merge, never pruned | `actions/delete-package-versions@v5` monthly, "delete all package versions except n most recent" | max 100 versions per run [S35]. **Keep N ≥ 10** to match Coolify's "images to keep" ≥ 10 in [`deploy.md` §5](../ops/deploy.md); pruning below the rollback window deletes your rollback targets |

**One caution on provenance before you add build args:** Docker warns that for public repositories the default provenance "contains the values of build arguments", and that secrets passed as build args are exposed in the attestation [S30]. Today's build args are `REQUIRE_ARM64` and `APP_VERSION` (the sha) — safe. Keep it that way; use `secret mounts`, never build args, for anything else.

## 4. Deploy mechanics and database migrations

### 4.1 The Coolify API contract (verified against source, not just docs)

| Question | Answer | Evidence |
|---|---|---|
| Can the deploy call pin a sha? | **No.** `docker_tag` is "Docker image tag for Docker Image **preview** deployments. **Requires `pull_request_id`**", and `tag` is a *Coolify resource tag*, not an image tag — `by_tags()` resolves `Tag::where(['name' => $tag, 'team_id' => …])` | [S22], [S23] |
| So PATCH-then-POST is required? | Yes. `PATCH /api/v1/applications/{uuid}` with `docker_registry_image_tag`, then `POST /api/v1/deploy?uuid=…` | [S22], [S23] |
| Is `cancel_previous=queued` real? | Yes: `none` / `queued` / `building`; "`building` also stops the ones that are still building; **a deployment that already started to replace containers always finishes**" | [S21], [S22] |
| Deployment statuses | `queued`, `in_progress`, `finished`, `failed`, `cancelled-by-user`, **`skipped`** | [S24], [S25] |

That last row is a latent bug: the poll loop ([ci.yml:332-341](../../.github/workflows/ci.yml), and the same loop in [rollback.yml:83-92](../../.github/workflows/rollback.yml)) matches `finished` and `failed|cancelled-by-user` and treats **everything else as "keep polling"**. `skipped` is only set by the GitHub PR-webhook path in Coolify's source (code search: `ProcessGithubPullRequestWebhook`, deployment Livewire components), so the practical risk is low (**inference**) — but any unknown final state costs a 15-minute hang and a red job. Add `skipped` to the success/failure cases and a default that fails after N consecutive unknown statuses.

### 4.2 P0-5 — two writers, one mutable field, no shared lock

`ci.yml` sets `concurrency: group: ci-${{ github.ref }}` with `cancel-in-progress: true` ([ci.yml:36-38](../../.github/workflows/ci.yml)) and `rollback.yml` uses `group: rollback-staging`, `cancel-in-progress: false` ([rollback.yml:36-38](../../.github/workflows/rollback.yml)). Those are two different groups, so a rollback and a deploy can run at once and interleave two PATCH/POST pairs against the same application: PATCH sha A → PATCH sha B → POST (deploys whatever is saved). Cancelling is also unsafe mid-flight: GitHub "sends `SIGINT/Ctrl-C` to the step's entry process" on cancellation [S6], which can leave Coolify pointed at a tag that is not running. A `main` push was in fact cancelled on 2026-12-12 (run 49020708837).

```yaml
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}   # never cancel a push mid-deploy
jobs:
  deploy:
    concurrency:
      group: coolify-staging        # shared with rollback.yml's job
      cancel-in-progress: false     # queue deploys; FIFO
```

Both workflows' deploy/rollback jobs must share `coolify-staging`; queueing (not cancelling) is the only behaviour that makes "last PATCH wins" true.

**Idempotency.** Re-running a deploy for a sha that is already serving is harmless — the tag resolves to the same digest and Coolify restarts the same container — but the *sequence* is not idempotent: the PATCH is global mutable state, and the migrator is a one-way door. If you want a cheap pre-check, list the application's recent deployments (`GET /api/v1/deployments/applications/{uuid}`) and skip the PATCH/POST when the newest successful deployment already carries this sha.

**Environment protection.** The `staging` environment exists and has no protection rules (verified). On a public repository, required reviewers and wait timers are available on all current plans [S18], but a required reviewer on a one-person team deadlocks every deploy, and "Prevent self-review" makes it worse. What is worth adding now is the cheap, no-human part: a **deployment branch rule** restricting `staging` to `main` (so a re-run from a feature branch cannot PATCH the staging tag), and a wait timer only if you want a deliberate canary window. Add required reviewers when a second operator exists — or for a future `production` environment, where the four-eyes cost is worth paying.

### 4.3 P0-6 — post-deploy assertion and automatic rollback

`finished` means Coolify finished; it does not mean the served sha is yours. The app already exposes the answer — `/api/health` returns `version` and a `checks.schema` leg ([`app/api/health/route.ts`](../../app/api/health/route.ts)), and the image smoke test already asserts `"version":"<sha>"` at [ci.yml:240](../../.github/workflows/ci.yml). The deploy job does not. Add, after the poll:

```yaml
      - name: Assert the served sha
        if: steps.config.outputs.configured == 'true'
        env:
          STAGING_URL: ${{ vars.STAGING_URL }}
          CF_ACCESS_CLIENT_ID: ${{ secrets.CF_ACCESS_CLIENT_ID }}
          CF_ACCESS_CLIENT_SECRET: ${{ secrets.CF_ACCESS_CLIENT_SECRET }}
        run: |
          set -euo pipefail
          for _ in $(seq 1 30); do
            body="$(curl -fsS -H "CF-Access-Client-Id: ${CF_ACCESS_CLIENT_ID}" \
                              -H "CF-Access-Client-Secret: ${CF_ACCESS_CLIENT_SECRET}" \
                              "${STAGING_URL}/api/health" || true)"
            if [[ "${body}" == *"\"version\":\"${GITHUB_SHA}\""* ]]; then
              echo "serving ${GITHUB_SHA}"; exit 0
            fi
            sleep 2
          done
          echo "::error::staging is not serving ${GITHUB_SHA}"; exit 1
```

(Note the `[[ … == *…* ]]` form: no pipe, so no repeat of P0-1.)

**Automatic rollback** should reuse `rollback.yml`'s existing `workflow_call` ([rollback.yml:26-31](../../.github/workflows/rollback.yml)), but that interface is not callable as-is: `on.workflow_call` declares **only `image_tag`**, so there is no `reason` input for [rollback.yml:104](../../.github/workflows/rollback.yml) to render. Add `reason` as a `workflow_call` input, and pass the caller's secrets with `secrets: inherit`; declaring them under `on.workflow_call.secrets` is only needed when the caller maps secrets explicitly, and `COOLIFY_API_URL` is a repository variable that called workflows in the same repository can already read ([S3], [S20]). Have `deploy` capture the previously-serving sha before PATCHing (a `gh api` read of the last successful deployment, or a repo variable updated by the deploy job). Then:

```yaml
  rollback:
    needs: [deploy]
    if: failure() && needs.deploy.result == 'failure'
    uses: ./.github/workflows/rollback.yml
    with: { image_tag: "${{ vars.LAST_GOOD_SHA }}", reason: "auto: deploy assertion failed" }
    secrets: inherit
```

Do **not** wire this for migration-bearing releases: an image rollback does not reverse a migration, which the runbook already says in capitals ([`deploy.md` §4](../ops/deploy.md), [rollback.yml:8-10](../../.github/workflows/rollback.yml)).

### 4.4 Migrations: keep them out of CI, and say so

Payload's own guidance: for Postgres, "migrations will be required for non-development database environments", `migrate` "will run any migrations that have not yet been run", and `migrate:status` "will check the status of migrations and output a table of which migrations have been run, and which migrations have not yet run" [S26]. It also suggests a CI tie-in (`"ci": "payload migrate && pnpm build"`) and an alternative — `prodMigrations` on the adapter, executing pending migrations at server start in production [S26]. This repo deliberately rejects **all three** placements: the build is hermetic (no database at build time), the image is environment-neutral, and the standalone runtime image contains no Payload CLI — so the `migrator` stage exists and runs only on purpose ([Dockerfile:58-80](../../Dockerfile), [`deploy.md` §4](../ops/deploy.md)).

There is **no documented `--force` for `migrate`**: the flags Payload documents are `migrate:create --skip-empty` and `--force-accept-warning` [S26]. Any "`migrate --force`" in a runbook would be invented.

**Is a pre-deploy `migrate:status` gate worth adding? No — not from GitHub.** The database is internal-only by design ("a GitHub runner cannot reach the internal-only database", [backup.yml:4-6](../../.github/workflows/backup.yml)), so a CI gate would need a network hole punched for it. The schema assertion already exists where it matters: `/api/health` answers 503 with `checks.schema: "missing"` on an unmigrated database, Docker reports the container unhealthy, and Coolify keeps the previous release running ([`deploy.md` §5](../ops/deploy.md)). What *is* worth adding is an explicit, human-readable `migrate:status` line in the migrator's output and in the deploy summary — no new gate, no new network path. For schema changes, expand-contract remains the only pattern that keeps image rollback viable: add nullable → deploy code that tolerates both shapes → backfill → drop in a later release.

## 5. Reliability and observability

### 5.1 The nightly backup workflow

GitHub's scheduler is not a clock: "The `schedule` event can be delayed during periods of high loads… High load times include the start of every hour. **If the load is sufficiently high enough, some queued jobs may be dropped**" [S19]. Also, "Scheduled workflows will only run on the default branch", and in a public repository "scheduled workflows are automatically disabled when no repository activity has occurred in 60 days" [S19].

The measured drift is severe and worth stating plainly. The ten most recent `schedule` runs started at 02:05, 04:09, 11:50, 11:46, 13:10, 14:17, 16:30, 18:00, 19:24 and 18:01 UTC against a `17 3 * * *` cron (Actions API, 2026-12-13) — a spread of more than **17 hours** around a fixed daily slot, with the recent runs arriving up to ~15 h after it and drifting later each day. The watchdog's 36 h freshness tolerance silently absorbs that, which is the right call but should be documented as the reason it is 36 and not 6. A tighter SLA cannot come from GitHub's cron: it needs an external trigger (the VPS crontab or a Coolify scheduled task calling the workflow-dispatch API) — and that trigger is also the only real fix for "some queued jobs may be dropped", because a dropped run is invisible.

### 5.2 P0-4 — two green no-ops

| Job | What happens today | Why it is worse than a skip |
|---|---|---|
| `deploy` ([ci.yml:279-291](../../.github/workflows/ci.yml)) | zero secrets/vars ⇒ `::notice … configured=false` ⇒ both real steps `if`-skipped ⇒ job **success** in 4–5 s | the run summary says "Deploy to staging (Coolify) ✓" while staging was never touched |
| `watchdog` ([backup.yml:140-142](../../.github/workflows/backup.yml)) | zero secrets/vars ⇒ `::notice … not configured` ⇒ `exit 0` | the nightly "backup failure reaches a human" alert cannot fire; it is green every night |

The `staging` environment has no protection rules (verified: `protection_rules: []`), no secrets and no variables, and the two `hay2010website:main-<hash>` environments that exist look like records created by a deployment integration (provenance unverified). Pick one honest shape per job:

- **Before the milestone:** make the job report **skipped**, not success. Note that a job-level `if:` cannot read `secrets.*`; gate on a repository variable (e.g. `vars.COOLIFY_CONFIGURED == 'true'`) or move the check into a tiny preceding job and gate `deploy` on `needs.config.outputs.configured == 'true'`. A skipped required check is still mergeable [S2]; a green lie is not.
- **After the milestone:** a deadline. If `COOLIFY_API_TOKEN` is still absent after the staging cutover date, `::error` and `exit 1`. A red pipeline that says "staging is not configured" is information; a green one is not.

Do not solve this with `continue-on-error` — that converts a failure into a warning and keeps the same lie.

### 5.3 Timeouts, runner labels, annotations

- **Timeouts** exist on every job (30/30/30/20 min) but not on steps. The Coolify poll loops burn the *whole job* timeout on a hang. Add `timeout-minutes: 16` on the poll step and `--max-time`/`--connect-timeout` on every `curl`, so a stuck deploy fails at the poll, not 20 minutes later. `timeout-minutes` on a step is documented, maximum 360 [S3].
- **Floating vs pinned runners in one repo:** `backup.yml` uses `ubuntu-24.04` for the rehearsal and `ubuntu-latest` for the watchdog (verified). `ubuntu-latest` is the same 4-core image *today*, but the label rolls forward silently — and the watchdog depends on the preinstalled `aws` CLI. Pin every `runs-on` to `ubuntu-24.04` / `ubuntu-24.04-arm`; Dependabot does **not** bump runner labels, so this is a manual, deliberate move.
- **Annotations:** `::error`/`::notice` are already used well. Add a `$GITHUB_STEP_SUMMARY` block to `verify` (what ran, scenario count) and to `deploy` (sha, `deployment_uuid`, served version). Summaries survive log expiry; logs do not.
- **Alerting without a vendor:** the watchdog is already a scheduled job, so its failure is the alert — provided it can fail (§5.2) and provided someone is watching GitHub's failure notifications. If that is too weak for a backup SLA, the cheapest upgrade is the external trigger from §5.1 (the VPS already knows how to reach GitHub, and `workflow_dispatch` is one `curl`), which converts "GitHub may have dropped the run" into "the VPS noticed nobody ran it".

## 6. What NOT to add

| Tempting upgrade | Why not here | Evidence |
|---|---|---|
| Self-hosted runners | GitHub: self-hosted runners "should **almost never** be used for public repositories on GitHub, because any user can open pull requests against the repository and compromise the environment" | [S10] |
| Merge queue | "available in any public repository **owned by an organization**"; this repo is user-owned | [S4] |
| Per-PR preview environments | each preview needs its own database, wildcard DNS, Access policy and an empty `S3_BUCKET`; the decision already declined previews (§6.7) and the S3 half is a real footgun | [`deployment-decision.md` §6](../hosting/deployment-decision.md) |
| Terraform-managed GitHub | one repo, one maintainer, one ruleset. `gh api` + a committed ruleset JSON is auditable; a state file is a new secret to lose | [S2] |
| Kubernetes | one container, one VPS, one database. Coolify already does the scheduling and the health-gated rollout | [`deployment-decision.md` §5](../hosting/deployment-decision.md) |
| Separate CMS service | Payload is embedded by architecture; splitting it adds a network hop and a second deploy unit for no scaling need | [`deployment-decision.md` §2](../hosting/deployment-decision.md) |
| Nx / Bazel / Turborepo remote cache | single package, one build target, ~4.5–5 min end to end, $0 per minute | §2 |
| `cosign` image signing | provenance is already attached (`mode=max` by default on public repos) and nothing verifies a signature at deploy | [S30], [S33] |
| Playwright e2e as a gate | `tests/http/**` are plain Node HTTP assertions served by `next start` ([`scripts/test-http.mjs`](../../scripts/test-http.mjs)); functional coverage is already broad without a browser. The existing `scripts/audit/audit.mjs` (axe + keyboard + 3 widths) is the useful browser work — run **that** on a schedule, and do not turn it into a second merge gate | repo |
| A `paths` filter at workflow level | leaves required checks "Pending" and blocks the PR | [S3] |
| Renovate | Dependabot now has groups and multi-ecosystem groups; Renovate needs an app + onboarding PR | [S17], [S37] |

## 7. Prioritized work

| ID | Priority | Change (file:job) | Mechanism | Expected effect | Effort |
|---|---|---|---|---|---|
| P0-1 | correctness | `ci.yml`:image, smoke step 243–260 | file/matcher instead of `echo \| grep -q` under `pipefail` [S38][S39] | restores image push + deploy on every `main` merge; 6 of the last 8 failures gone | S |
| P0-2 | correctness | `ci.yml`:cms/image/deploy | `cms` parallel to `verify`; `image needs [verify, cms]` [S1] | CMS failures block deploys; −1.5 min per PR | S |
| P0-3 | correctness | repo ruleset + new `required` job | required check `CI required`, aggregate `needs.*.result`, accept `skipped` [S2] | the gate becomes enforced, not aspirational; path filters stay safe | M |
| P0-4 | correctness | `ci.yml`:deploy, `backup.yml`:watchdog | unconfigured ⇒ skipped, not success; deadline ⇒ `::error` | a green run means something again | S |
| P0-5 | correctness | `ci.yml`:deploy + `rollback.yml`:rollback | shared `concurrency: coolify-staging`, `cancel-in-progress: false` on pushes [S5][S6] | no PATCH/POST interleaving, no cancelled deploy | S |
| P0-6 | correctness | `ci.yml`:deploy | post-deploy `/api/health` `version` assertion | "finished" becomes "serving the sha" | S |
| P1-1 | speed | `ci.yml` trigger + `detect` job | job-level `if` (skipped counts) instead of workflow `paths` [S2][S3] | ~4 min saved per docs-only PR | M |
| P1-2 | speed | `ci.yml`:verify | `actions/cache` on `.next/cache` [S28][S9] | unknown, likely 20–40 s; measure, keep only if real | S |
| P1-3 | speed | `backup.yml`, `ci.yml`:deploy | `ubuntu-latest` → `ubuntu-24.04`; ARM only where native modules matter [S7] | one less floating label; no cost change | S |
| P1-4 | speed | `ci.yml`:image | delete the unused `outputs.ref`; no other change | removes a misleading interface | XS |
| P2-1 | hardening | new `.github/dependabot.yml` | 4 ecosystems, grouped, weekly [S16][S17] | `upload-artifact@v4 → v7`, and no more silent drift | S |
| P2-2 | hardening | all workflows | SHA pins with `# vX.Y.Z`, kept by Dependabot [S10] | tag-repoint attacks closed; alerts traded away knowingly | M |
| P2-3 | hardening | all checkouts | `persist-credentials: false` [S36] | no live git credential during `npm ci`/tests | XS |
| P2-4 | hardening | `ci.yml`:image | `sbom: true` + `actions/attest@v4` (digest from build step) [S13][S30] | SBOM + repo-visible attestation per image | S |
| P2-5 | hardening | `ci.yml`:image | Trivy image scan, `exit-code 1`, HIGH/CRITICAL [S32] | blocks a critical CVE before deploy | S |
| P2-6 | hardening | new PR job | `dependency-review-action`; CodeQL default setup; weekly Scorecard [S14][S15][S34] | supply-chain checks on the PR, not after the fact | S–M |
| P2-7 | hardening | new monthly job | `actions/delete-package-versions@v5`, keep ≥10 [S35] | stops unbounded GHCR growth without breaking rollback | S |

## What I would do first

1. **Fix the smoke test's `echo | grep -q` lines** (`ci.yml:254`, then 243/246/256/258/260) and re-run the failed `main` commits. Until this lands, nothing else in the pipeline matters: six of the last eight `main` pushes never produced an image, and the red X is a test bug, not a build failure.
2. **Re-shape the gate in one edit:** drop `needs: verify` from `cms`, set `image: needs: [verify, cms]`, add the `required` aggregate job, then create one ruleset on `main` requiring `CI required` (plus "require branches to be up to date"). This closes the CMS hole *and* saves ~1.5 min per PR.
3. **Stop the two green lies:** make `deploy` and `watchdog` report `skipped` while unconfigured (or fail after a stated deadline), and add the `/api/health` version assertion for when they are configured. A green check must never again mean "we did not try".
4. **Add `.github/dependabot.yml`** (actions + npm + docker, grouped, weekly) and pin every `uses:` line (11 across the three workflows) to a SHA with a version comment, plus `persist-credentials: false` on every checkout. That is the whole supply-chain posture change that fits this repo's size.
5. **Then, and only then, the image hardening:** `sbom: true`, `actions/attest@v4`, and a Trivy scan with `exit-code: 1` on HIGH/CRITICAL — one PR, ~20 lines, no new vendor.

## Sources

All URLs opened and read **2026-12-13** (Africa/Casablanca) unless a different retrieval date is noted in the row. `[S22]`, `[S23]`, `[S24]` are Coolify source files on `main`; the pinned contract in this repo was written against Coolify 4.7.9 (`docs/ops/deploy.md` §3), so behaviour changes between versions remain possible.

- **[S1]** GitHub Docs — *Using jobs in a workflow* (`jobs.<job_id>.needs`; "If a job fails or is skipped, all jobs that need it are skipped unless…") — https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs
- **[S2]** GitHub Docs — *About protected branches* (required checks accept `successful`, `skipped`, `neutral`; strict vs loose; require deployments; bypass) — https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
- **[S3]** GitHub Docs — *Workflow syntax for GitHub Actions* (path/branch filters leave checks "Pending"; `timeout-minutes` max 360; `secrets.inherit`; `shell: bash` applies `-o pipefail`) — https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- **[S4]** GitHub Docs — *Managing a merge queue* ("any public repository owned by an organization"; `merge_group` required) — https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue
- **[S5]** GitHub Docs — *Control the concurrency of workflows and jobs* (`cancel-in-progress`, one running + one pending per group) — https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency
- **[S6]** GitHub Docs — *Workflow cancellation reference* (SIGINT to the step, 7.5 s then SIGTERM, 5 min cap) — https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-cancellation
- **[S7]** GitHub Docs — *GitHub-hosted runners reference* (arm64 labels; 4-core/16 GB on public repos; 2-core/8 GB on private) — https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- **[S8]** GitHub Docs — *GitHub Actions billing* ("standard GitHub-hosted runners… free and unlimited on public repositories"; 10 GB cache per repo; arm64 $0.005/min on private) — https://docs.github.com/en/billing/concepts/product-billing/github-actions
- **[S9]** GitHub Docs — *Dependency caching reference* (setup-* actions; branch/PR cache scope; 10 GB; 7-day eviction) — https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching
- **[S10]** GitHub Docs — *Secure use reference* (SHA pinning; lockfiles "supersede SHA pinning"; Dependabot alerts skip SHA pins; self-hosted "almost never" for public repos; least-privilege token) — https://docs.github.com/en/actions/reference/security/secure-use
- **[S11]** GitHub Docs — *Workflow dependency lockfiles* (concept; `actions.lock`; transitive deps; reusable workflows excluded) — https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles
- **[S12]** GitHub Docs — *Locking action dependencies in a repository's workflows* (how-to; page scoped "GitHub Enterprise Cloud"; `gh actions-lock`) — https://docs.github.com/en/actions/how-tos/secure-your-work/lock-workflow-dependencies
- **[S13]** GitHub Docs — *Using artifact attestations to establish provenance for builds* (public-only on Free/Pro/Team; `actions/attest@v4`; `subject-digest`; `push-to-registry`; SBOM path) — https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations
- **[S14]** GitHub Docs — *About dependency review* (public repositories; GHAS for others) — https://docs.github.com/en/code-security/concepts/supply-chain-security/about-dependency-review
- **[S15]** GitHub Docs — *Code scanning* (public repositories on GitHub.com; CodeQL; Actions minutes) — https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning
- **[S16]** GitHub Docs — *Keeping your actions up to date with Dependabot* (`package-ecosystem: github-actions`, `directory: "/"`) — https://docs.github.com/en/code-security/dependabot/working-with-dependabot/keeping-your-actions-up-to-date-with-dependabot
- **[S17]** GitHub Docs — *Dependabot options reference* (`groups`, `multi-ecosystem-groups`, `cooldown`, ecosystem table) — https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuration-options-for-the-dependabot.yml-file
- **[S18]** GitHub Docs — *Managing environments for deployment* (public repos: all plans; required reviewers, wait timer, deployment branch rules; "Running a workflow that references an environment that does not exist will create an environment") — https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
- **[S19]** GitHub Docs — *Events that trigger workflows* (`schedule`: delay under load, dropped jobs, default branch only, 60-day disable) — https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
- **[S20]** GitHub Docs — *Reusing workflow configurations* (called workflows, inputs, and how caller secrets reach them) — https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations
- **[S21]** Coolify Docs — *Deploy by tag or UUID* (`tag`, `uuid`, `force`, `pr`, `docker_tag`, `cancel_previous`) — https://coolify.io/docs/api-reference/api/operations/deploy-by-tag-or-uuid
- **[S22]** Coolify — `openapi.yaml` (paths `/deploy`, `/applications/{uuid}`, `/deployments/{uuid}`; `CancelPreviousDeployments` enum) — https://github.com/coollabsio/coolify/blob/main/openapi.yaml
- **[S23]** Coolify — `app/Http/Controllers/Api/DeployController.php` (`by_tags()` resolves a resource tag; `docker_tag` requires `pr`) — https://github.com/coollabsio/coolify/blob/main/app/Http/Controllers/Api/DeployController.php
- **[S24]** Coolify — `app/Enums/ApplicationDeploymentStatus.php` (`queued`, `in_progress`, `finished`, `failed`, `cancelled-by-user`, `skipped`) — https://github.com/coollabsio/coolify/blob/main/app/Enums/ApplicationDeploymentStatus.php
- **[S25]** Coolify Docs — *Get deployment by UUID* (response shape; free-form `status`) — https://coolify.io/docs/api-reference/api/operations/get-deployment-by-uuid
- **[S26]** Payload Docs — *Migrations* (`migrate`, `migrate:status`, `migrate:create --skip-empty`, `prodMigrations`, CI example; no `--force` for `migrate`) — https://payloadcms.com/docs/database/migrations
- **[S27]** Next.js 16.4.6 docs, `next-config-js/output` (standalone emits `server.js` usable "instead of `next start`"; `.next/static` and `public` are not copied) — `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`
- **[S28]** Next.js 16.4.6 docs, *CI build caching* (`.next/cache` recipe for `actions/cache`) and *Building your application* (compiles with Turbopack or webpack) — `node_modules/next/dist/docs/01-app/02-guides/ci-build-caching.md`, `…/building.md`
- **[S29]** Docker Docs — *GitHub Actions cache* ("Availability: Experimental"; `scope` defaults to `buildkit`; branch/default-branch cache restrictions) — https://docs.docker.com/build/cache/backends/gha/
- **[S30]** Docker Docs — *Add SBOM and provenance attestations with GitHub Actions* (public repo ⇒ `mode=max` provenance by default; `sbom: true` is not automatic; build-arg leakage warning) — https://docs.docker.com/build/ci/github-actions/attestations/
- **[S31]** `docker/build-push-action` README (`provenance`, `sbom` inputs) — https://github.com/docker/build-push-action
- **[S32]** `aquasecurity/trivy-action` `action.yaml` (`scan-type`, `image-ref`, `exit-code`, `ignore-unfixed`, `severity`, `format`; default branch `master`) — https://github.com/aquasecurity/trivy-action/blob/master/action.yaml
- **[S33]** Sigstore Docs — *Cosign signing overview* (keyless: Fulcio short-lived certs, Rekor transparency log, OIDC identity) — https://docs.sigstore.dev/cosign/signing/overview/
- **[S34]** `ossf/scorecard-action` README (free for public repos; `id-token: write` for `publish_results`; `push`/`schedule` only; pins actions to SHAs) — https://github.com/ossf/scorecard-action
- **[S35]** `actions/delete-package-versions` README ("delete all package versions except n most recent"; max 100 versions per run) — https://github.com/actions/delete-package-versions
- **[S36]** `actions/checkout` README (`persist-credentials: false`; v5+ stores credentials under `$RUNNER_TEMP`) — https://github.com/actions/checkout
- **[S37]** Renovate Docs — *Installing and onboarding* (hosted GitHub App or self-host; onboarding PR) — https://docs.renovatebot.com/getting-started/installing-onboarding/
- **[S38]** GNU Bash manual — *The Set Builtin* (`pipefail`: "the return value of a pipeline is the value of the last (rightmost) command to exit with a non-zero status") — https://www.gnu.org/software/bash/manual/bash.html#The-Set-Builtin
- **[S39]** GNU grep manual — *General Output Control* (`-q`: "Exit immediately with zero status if any match is found") — https://www.gnu.org/software/grep/manual/grep.html#General-Output-Control

---

*Method note:* repository facts (visibility, protection, secrets, variables, environments, run and step timings) come from the GitHub REST API through `gh` on 2026-12-13, not from reading the YAML alone; the failing log line was read from run 49034785293 via `gh run view --log-failed`. Coolify's contract was re-verified against `openapi.yaml`, `DeployController.php` and `ApplicationDeploymentStatus.php` on `main` rather than against this repo's comments, which are dated 2026-11-26 and were written against Coolify 4.7.9. Not verified: whether GHCR tag growth is unbounded in bytes (`read:packages` is not granted to this token), whether workflow lockfiles are available on this account (§3.1), and whether the two `hay2010website:main-<hash>` environments are Coolify-created.
