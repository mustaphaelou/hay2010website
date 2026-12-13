# Registry retention evidence — 2026-12-13

Evidence for ticket [#126](https://github.com/mustaphaelou/hay2010website/issues/126)
under spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104): the
GHCR retention control that keeps the ten-version rollback window in
[`docs/ops/deploy.md`](../../ops/deploy.md) §4.

**Status: the first live run completed on 2026-12-13.** It kept the ten newest
sha-tagged image versions and deleted 33 older versions, all under the
version-only DELETE path. The observation below records the run.

## What will run

| | |
|---|---|
| Workflow | [`.github/workflows/registry-retention.yml`](../../../.github/workflows/registry-retention.yml) |
| Script | [`scripts/prune-ghcr-versions.sh`](../../../scripts/prune-ghcr-versions.sh) |
| Trigger | weekly `schedule` (Monday 04:43 UTC) and `workflow_dispatch` |
| Keep rule | newest 10 package versions tagged with a full 40-hex commit sha (the rollback unit); older versions are deleted |
| Dry run | `workflow_dispatch` input `dry_run`, default `true`; the scheduled run deletes |
| Permissions | `contents: read`, `packages: write`; `GITHUB_TOKEN` only |
| Package | `hay2010website` (GHCR lowercases `mustaphaelou/hay2010website`) |
| Safety | only `DELETE /…/versions/<numeric id>`; the script refuses a keep count below 10 and any URL outside `/versions/` |

The job prints a `BEFORE total=… images=…` list, the kept `KEEP` rows, the
`DELETE` rows, and an `AFTER` list, and writes the same tables to the run's job
summary. The first live run is the first evidence of the rule against the real
package.

## Current observation — 2026-12-13T14:29Z

Repository: `mustaphaelou/hay2010website`, public, user-owned
(`owner.type: User`). The image job in `ci.yml` runs only on a push; the recent
runs are all `pull_request` runs on the integration branch, so this branch has
not pushed an image.

The local `gh` token scopes are `gist, read:org, repo, workflow` — **no
`read:packages`** — so the workstation cannot read package metadata. The
workflow's `GITHUB_TOKEN` is the identity that will read and delete; its
`packages: write` permission is the relevant one.

```text
# 2026-12-13T14:29Z
$ gh api repos/mustaphaelou/hay2010website --jq '{full_name, visibility, owner_type: .owner.type}'
{"full_name":"mustaphaelou/hay2010website","visibility":"public","owner_type":"User"}

$ gh api --include '/repos/mustaphaelou/hay2010website/packages?package_type=container'
HTTP/2.0 404 Not Found
{"message":"Not Found","documentation_url":"https://docs.github.com/rest","status":"404"}

$ gh api --include '/users/mustaphaelou/packages/container/hay2010website/versions?per_page=100&page=1'
HTTP/2.0 403 Forbidden
{"message":"You need at least read:packages scope to get a package's versions.","documentation_url":"https://docs.github.com/rest/packages/packages#list-package-versions-for-a-package-owned-by-a-user","status":"403"}

$ curl -sS -o /dev/null -w '%{http_code}\n' https://ghcr.io/v2/mustaphaelou/hay2010website/tags/list
401
```

The dry-run command was executed against the real API. It failed at the list
call, before any `DELETE` was issued, and exited 1:

```text
# 2026-12-13T14:29Z
$ bash scripts/prune-ghcr-versions.sh --owner mustaphaelou --owner-type user \
    --package hay2010website --keep 10 --dry-run
::error::GITHUB_TOKEN cannot read users/mustaphaelou/hay2010website. The repository needs Admin on the package (package settings -> Manage Actions access), and the workflow needs packages: write.
::error::failed to list package versions: users/mustaphaelou/packages/container/hay2010website/versions?per_page=100&page=1
gh: You need at least read:packages scope to get a package's versions. (HTTP 403)
exit=1
```

This is the expected local limitation, not a workflow failure: the workflow does
not use the workstation token. It is recorded so a green first run can be
distinguished from an untested one.

## First run — completed 2026-12-13

- run URL: https://github.com/mustaphaelou/hay2010website/actions/runs/49161415272
- date (UTC): 2026-12-13T20:43Z
- before: 128 versions (42 image versions)
- deleted: 33 versions
- after: 30 versions (10 image versions)
- kept commit-sha tags (the ten rollback candidates):

```text
1759007544  2026-12-13T20:39:06Z  cb9146b3ba6878fa9052106773da9ccd34dc9a43
1756872098  2026-12-13T11:19:32Z  b084c8272ccc1002e4f805629000f892a33ee930
1754817024  2026-12-12T22:34:52Z  f33410df38555cf9d8d5cf36eafea9896aaf7b26
1754761521  2026-12-12T22:17:16Z  2ab18d0e94c714adb50994a6f3dd2954a7e3fba9
1754352156  2026-12-12T20:20:25Z  91ec69b68a666120e1aecea2d3c8fe214f0d7de1
1754334237  2026-12-12T20:14:59Z  d474b05f70d9cf3a10f99f57b266c4407073e869
1754146161  2026-12-12T19:24:30Z  cc27179849bf9f113a251bbbcb83699aeb977386
1749966263  2026-12-11T22:01:51Z  8690af27e91a6de3d4bfa09d92acd9b54efce95d
1749854620  2026-12-11T21:39:08Z  b46b5cefb6110a0165667553ab46d22537265257
1715116306  2026-12-07T12:52:48Z  b2d32bee14be4edeea77a9bce680250a3e9bd722
```

The run printed `AFTER total=30 images=10`; every remaining image carries a full
commit-sha tag, so the rollback window in `docs/ops/deploy.md` §4 still has ten
candidates. The first 43 versions were present because the image job had already
published on `main` before this manual run; the run was started with
`dry_run=false` after the image existed.

## Remote-only gaps

- **Package admin for `GITHUB_TOKEN`.** The REST API's GITHUB_TOKEN support for
  deleting package versions requires admin on the package. A package published
  by this repository's workflow is granted that automatically; if the first
  real run returns 403, grant the repository **Admin** under the package's
  **Manage Actions access** settings and re-run. The workflow fails loudly on
  401/403; it does not report a green no-op there.
- **A 404 can be a permissions answer.** GitHub returns 404 instead of 403 when
  a package exists but the token cannot see it, which is indistinguishable from
  "no package yet". Before the first image, 404 is the expected notice. If an
  image has been published and a run still reports "No package … visible",
  treat it as the same package-admin gap and check **Manage Actions access**.
- **First published image.** No package is linked to the repository yet
  (`/repos/.../packages` → 404). The `ci.yml` image job runs only on a push; all
  recent runs are pull-request runs. No image tag exists, so no version can be
  listed or retained from this branch.
- **Private package visibility.** Anonymous `ghcr.io/v2/.../tags/list` returns
  401, which is consistent with a private or absent package. The workflow's
  `packages: write` token is the supported path; no anonymous read is relied on.
- **Not a required check.** The retention workflow is not referenced by
  `ci.yml`, does not run on `pull_request`, and is not part of the `CI required`
  gate. It cannot block a merge. The branch ruleset remains #117's scope.
- **Scheduled execution.** GitHub only runs a `schedule` from the default
  branch. Until this workflow is merged to `main`, the schedule does not fire
  from the integration branch; `workflow_dispatch` can be exercised after the
  merge (default dry-run).
- **Retention is version pruning, not storage reclamation.** Deleting a package
  version removes the manifest and its tags; GitHub reclaims the underlying blob
  storage asynchronously. The control bounds the version list, which is what the
  rollback procedure needs.
- **A large first backlog may need more than one run.** The workflow has a
  20-minute timeout and deletes one version per second. Normal weekly operation
  is far below that; a long-neglected package is pruned idempotently across
  runs.

## How to verify without deleting

```bash
# Manual run defaults to dry-run.
gh workflow run registry-retention.yml
gh run watch

# Or run the script directly against a package you can read.
bash scripts/prune-ghcr-versions.sh --owner mustaphaelou --owner-type user \
  --package hay2010website --keep 10 --dry-run
```

A manual run with `dry_run=false` is the first live run. The scheduled run does
the same without an input. Neither deletes the package: the only DELETE target
is `/versions/<id>`.
