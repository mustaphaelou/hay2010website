# Scheduled image and posture scan evidence — 2026-12-13

Evidence for ticket [#124](https://github.com/mustaphaelou/hay2010website/issues/124)
under spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104):
the weekly Trivy image scan and the weekly OpenSSF Scorecard report.

**Status: configuration evidence only.** The workflow and its architecture
guard are committed; **no remote workflow run has happened, and no HAY2010 image
has been scanned.** The first real scan cannot run until CI has pushed an image
for the chosen commit. No Trivy finding, SARIF result or Scorecard score is
claimed in this file.

## What was added

Workflow: [`.github/workflows/security-scan.yml`](../../../.github/workflows/security-scan.yml).

| Item              | Value                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Triggers          | Weekly `17 4 * * 1`, plus `workflow_dispatch` with `image_tag`                                    |
| Default target    | Current `main` HEAD from the REST API                                                             |
| Digest resolution | `docker buildx imagetools inspect`, then `.Manifest.digest`                                       |
| Scan reference    | `ghcr.io/<repo>@sha256:<digest>`, never a tag                                                     |
| Trivy             | `aquasecurity/trivy-action@0.36.0`, HIGH/CRITICAL, `exit-code: "0"`, `TRIVY_PLATFORM=linux/arm64` |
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

- **No image to scan yet.** The first real Trivy run needs
  `ghcr.io/<repo>:<sha>` for a commit whose `image` job succeeded. Until then the
  workflow fails at "Resolve the commit sha and its immutable digest" by design.
- **Scorecard publication.** `publish_results: true` needs a real run on the
  public default branch with the OIDC `id-token`; no result exists at
  `api.scorecard.dev` yet. `workflow_dispatch` is documented by the action as
  experimental, so the on-demand path is only proven by its first dispatch.
- **Code scanning ingestion.** The two SARIF uploads (Trivy, Scorecard) have not
  been accepted by GitHub code scanning yet; the first run is the proof.
- **Artifact contents and retention.** The 30-day artifact names and paths are
  declared but have not been produced.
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
