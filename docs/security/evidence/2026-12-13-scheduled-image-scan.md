# Scheduled image and posture scan evidence — 2026-12-13

Evidence for ticket [#124](https://github.com/mustaphaelou/hay2010website/issues/124)
under spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104):
the weekly Trivy image scan and the weekly OpenSSF Scorecard report.

**Status: the first successful run happened on 2026-12-13.** Trivy scanned the
published digest `ghcr.io/mustaphaelou/hay2010website@sha256:1c83099e1bdb8cbf3417cc431b4374394ae6a70393674d69f66907a8d653df6f`
from commit `00111761a40d28bdbae68b081113f5682766a7cb`, uploaded the table and
SARIF reports, and the OpenSSF Scorecard job published its result. The first
dispatch failed only because the action was referenced as `@0.36.0` instead of
the published `@v0.36.0`; that is fixed in #144.

## What was added

Workflow: [`.github/workflows/security-scan.yml`](../../../.github/workflows/security-scan.yml).

| Item              | Value                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Triggers          | Weekly `17 4 * * 1`, plus `workflow_dispatch` with `image_tag`                                    |
| Default target    | Current `main` HEAD from the REST API                                                             |
| Digest resolution | `docker buildx imagetools inspect`, then `.Manifest.digest`                                       |
| Scan reference    | `ghcr.io/<repo>@sha256:<digest>`, never a tag                                                     |
| Trivy             | `aquasecurity/trivy-action@v0.36.0`, HIGH/CRITICAL, `exit-code: "0"`, `TRIVY_PLATFORM=linux/arm64` |
| Scorecard         | `ossf/scorecard-action@v2.6.0`, SARIF, `publish_results: true`                                    |
| Merge gate        | None: no `push`/`pull_request`, no `needs`, no required check                                     |

Permissions are declared per job so the Scorecard restriction holds: the
workflow itself has only `contents: read`; `image-scan` adds `packages: read`
and `security-events: write`; `scorecard` adds `security-events: write` and
`id-token: write` (needed to publish).

The workflow is a bootstrap control: with no image at
`ghcr.io/<repo>:<sha>` it fails at the digest step and says so. That failure is
expected until the `image` job in `ci.yml` has pushed the commit; it must not be
silenced into a green "skipped" run.

## Report-only window

| Start      | End            | Length  | What changes after the end                                                                                                                                        |
| ---------- | -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-13 | **2027-01-12** | 30 days | Trivy blocks on HIGH/CRITICAL findings that have an available fix (spec #104); Scorecard remains a report. A separate change must make that switch and record it. |

The same end date is recorded in the workflow's header comment. No scheduler
enforces the date automatically: after 2027-01-12 the `exit-code: "0"` setting
is a decision that has to be changed deliberately.

## First successful run (2026-12-13)

- run URL: https://github.com/mustaphaelou/hay2010website/actions/runs/49163424712
- trigger: `workflow_dispatch` with `image_tag=00111761a40d28bdbae68b081113f5682766a7cb`
- target: `ghcr.io/mustaphaelou/hay2010website@sha256:1c83099e1bdb8cbf3417cc431b4374394ae6a70393674d69f66907a8d653df6f`
- Trivy: action `v0.36.0`, version `v0.70.0`, severity HIGH/CRITICAL, `exit-code: 0`; table and SARIF produced and the artifact `trivy-image-49163424712` uploaded (25,577 bytes), SARIF accepted by code scanning.
- Scorecard: `ossf/scorecard-action:v2.6.0` succeeded with `publish_results: true`.
- The earlier dispatch (run `49162723811`) failed at action resolution because the workflow used `@0.36.0`; the corrected tag is `@v0.36.0`.

## Local verification (2026-12-13)

The YAML was parsed with the repository's `js-yaml` dependency and inspected;
the parsed document reports:

```text
triggers: schedule (17 4 * * 1), workflow_dispatch.image_tag (string, optional)
permissions: contents: read
jobs: image-scan {contents: read, packages: read, security-events: write}
      scorecard  {contents: read, security-events: write, id-token: write}
trivy steps: image-ref = ${{ steps.image.outputs.scan_ref }}, exit-code "0",
             severity HIGH,CRITICAL, reports trivy-image.txt / trivy-image.sarif
scorecard:   publish_results true, results_format sarif, SARIF uploaded
```

The architecture guard
[`tests/architecture.test.ts`](../../../tests/architecture.test.ts) adds a
`scheduled image and posture scan (#124)` block. It fails when the weekly
schedule or `workflow_dispatch` disappears, when a scan job gains a
`push`/`pull_request` trigger or a CI `needs`, when Trivy stops using
`exit-code: "0"`, when the digest reference is replaced by a mutable tag, or
when the report artifacts or Scorecard publication disappear. A mutation test
proves the guard rejects eight deliberately broken fixtures, so the guard is
not a comment that can never fail.

Local command results:

| Command                                                                           | Result   |
| --------------------------------------------------------------------------------- | -------- |
| `npm run typecheck`                                                               | exit 0   |
| `npm run lint`                                                                    | exit 0   |
| `npx vitest run tests/architecture.test.ts -t "scheduled image and posture scan"` | 4 passed |

The digest template was also exercised against a public manifest
(`alpine:3.20`) to confirm `{{json .Manifest}} | jq -r '.digest'` yields a
`sha256:<64 hex>` value. That is a command-shape check, not a scan of this
project's image.

## Remote-only gaps

These cannot be proven from the repository and remain open until a real run:

- **Schedule firing.** The first scheduled run is due 2026-12-14T04:17Z; GitHub
  disables scheduled workflows after 60 days of repository inactivity.
- **GHCR read access.** `packages: read` with the workflow `GITHUB_TOKEN` is
  declared; the package's visibility and access have not been exercised.

Not touched: `ci.yml`, branch protection and rulesets. This workflow is not a
required check and cannot block a merge while the report-only window is open.

## References

- [Ticket #124](https://github.com/mustaphaelou/hay2010website/issues/124) and
  [spec #104](https://github.com/mustaphaelou/hay2010website/issues/104).
- [Security program](../security-program.md) §4.2 and §8.
- [Quarterly checklist](../quarterly-checklist.md).
