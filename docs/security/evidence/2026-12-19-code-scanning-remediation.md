# Code scanning remediation — 2026-12-19

Evidence for the remediation of the 106 open GitHub code scanning alerts on
`main` at commit `9331c524` (5 CodeQL, 60 Trivy image, 41 OpenSSF Scorecard).
The work was verified locally and then through the merge gate; this note
records what changed and what remains a policy or lifecycle observation.

## CodeQL — 5 results

| Rules | Files | Change |
| --- | --- | --- |
| `js/bad-tag-filter`, `js/incomplete-multi-character-sanitization` (×2) | `tests/http/helpers.ts`, `scripts/audit/lib.mjs` | Replaced HTML-stripping regular expressions with DOM removal: parse the fragment/document with `node-html-parser`, then remove (`helpers.ts`) or replace with a space (`audit/lib.mjs`) the `script`, `style`, `template` and `noscript` nodes. This matches the parser's HTML model instead of assuming well-formed tags. |
| `js/clear-text-logging` | `scripts/test-http.mjs` | The production-server start log no longer interpolates `env.NEXT_PUBLIC_SERVER_URL`, which inherited taint from the `{ ...process.env }` runtime environment merge. The explicit runtime-origin log remains. |

## Trivy image — 60 results

- Bumped the digest-pinned base in [`Dockerfile`](../../../Dockerfile) from
  `node:22-bookworm-slim@sha256:bb1bfa8e…` (built 2026-12-09) to
  `node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e`
  (built 2026-12-19, still Node 22.24.0 and npm 10.9.9). This picks up the
  Debian fixes for the previously reported `util-linux` family, `libpam`
  family, `libc6`/`libc-bin`, `libzstd1`, `zlib1g` and `login`/`passwd`
  packages.
- Removed the unused package managers from the `runner` stage:
  `/usr/local/lib/node_modules`, `/opt/yarn-v*`, and the `npm`, `npx`,
  `corepack`, `yarn` and `yarnpkg` shims. The runtime only runs
  `node server.js`; this removes the bundled npm dependency tree (22 `tar`,
  5 `brace-expansion`, 3 `cross-spawn`, 2 `pacote`, 1 each `ip-address`,
  `picomatch` and `sigstore` findings) from the shipped image.
- Set `ignore-unfixed: "true"` on both Trivy steps in
  [`security-scan.yml`](../../../.github/workflows/security-scan.yml). Only
  HIGH/CRITICAL findings with an available fix enter the table and SARIF, which
  matches the security program's post-window gate rule (spec #104). Unfixed
  upstream findings have no remediation for this repository to apply.

Local verification on the arm64 image (`aquasec/trivy:0.70.0`, HIGH/CRITICAL):

| Image | Total | With an available fix | Unfixed upstream |
| --- | --- | --- | --- |
| Before (main `eb30b96e`) | 63 | 53 | 10 |
| After (`hay2010-scan-test:local`) | 10 | **0** | 10 |

The ten remaining upstream-unfixed Debian findings are: `CVE-2023-45853`
(`zlib1g`, critical), `CVE-2025-69720` (`libtinfo6`, `ncurses-base`,
`ncurses-bin`), `CVE-2026-16742` (`libsystemd0`, `libudev1`),
`CVE-2026-41992` (`gzip`), `CVE-2026-54369` (`libacl1`), `CVE-2026-91094`
(`dpkg`) and `CVE-2026-9538` (`perl-base`). The image runs as uid 1001
(`nextjs`); a runtime smoke test returned 200 for `/` and `{"status":"ok"}`
from `/api/health`.

## Dependencies and Scorecard — 41 results

OpenSSF Scorecard produced 41 results, most of them warnings rather than
vulnerabilities. The code/config ones were fixed:

- **Pinned-Dependencies (30 results):** every external `uses:` reference in
  `.github/workflows/*.yml` is now pinned to a full 40-character commit SHA
  with the tag in an adjacent comment (the form Dependabot updates). All ten
  action repositories were resolved from their official tags and each SHA was
  confirmed through the GitHub commits API.

  | Action | Tag | Pinned commit |
  | --- | --- | --- |
  | `actions/checkout` | `v7` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
  | `actions/setup-node` | `v7` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
  | `actions/upload-artifact` | `v7` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
  | `actions/attest` | `v4` | `1e69f48acb82d1966a394da916b4c1698aa569d6` |
  | `docker/setup-buildx-action` | `v4` | `f87e5991a6d7451dcb8d9637bfbc97413f497069` |
  | `docker/login-action` | `v4` | `8aa5831fb8d48d8f76594c7ddde61ae58019f550` |
  | `docker/build-push-action` | `v7` | `c3c9e263c25d99ce0380d002d59b67737d91b0dc` |
  | `aquasecurity/trivy-action` | `v0.36.0` | `ed142fd0673e97e23eac54620cfb913e5ce36c25` |
  | `github/codeql-action/upload-sarif` | `v4` | `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` |
  | `ossf/scorecard-action` | `v2.6.0` | `23f22cd43608bae7a1f1fa2603d7314dee9538a5` |

- **Token-Permissions (2 results):** moved the write scopes in
  `dependabot-auto-merge.yml` and `registry-retention.yml` from workflow level
  to the one job that needs them; both workflows now default to
  `contents: read`.
- **Vulnerabilities (1 result, previously 5 OSV advisories):** added root
  `overrides` for `dompurify` `3.5.1` (monaco-editor pinned `3.4.17`) and a
  scoped override for `esbuild` `0.25.12` under `@esbuild-kit/core-utils`
  (its legacy `0.18.20` dependency). DOMPurify 3.5.1 is above the patched
  floors for GHSA-qm7q-q8h9-jg8q (3.4.18) and GHSA-hrxw-jjj6-2g2j (3.5.0);
  esbuild 0.25.12 is above the 0.25.0 floor for GHSA-67mh-4wv8-2f99. Both
  DOMPurify waivers were retired; the active waiver register is now empty.
- **Security-Policy (1 result):** added root [`SECURITY.md`](../../../SECURITY.md)
  with private vulnerability reporting through GitHub Security Advisories.
- **License (1 result):** already addressed by the MIT `LICENSE` added in
  `c094abe`; Scorecard had not rerun since.
- **SAST (1 result):** CodeQL default setup is configured for pull requests
  and the default branch; Scorecard's 15/25 commit ratio is from history
  before setup and improves as new commits are scanned.

`npm audit --omit=dev` and the full development-tree audit both report zero
advisories after the overrides. `npm run verify:waivers` passes with 0 waivers
and `npm run audit:deps` passes with 0 unwaived advisories.

## Regression guards and local verification

`tests/architecture.test.ts` now fails when a workflow action loses its
40-character pin or version comment, when write permissions move back to
workflow level, when Trivy stops ignoring unfixed findings, when the runtime
stage keeps package managers, or when the lockfile resolves DOMPurify below
3.5.0 or esbuild below 0.25.0. Waiver tests assert the active register is
empty.

| Check | Result |
| --- | --- |
| `npm run typecheck` (Node 22.24.0) | pass |
| `npm run lint` (Node 22.24.0) | pass |
| `npm run check:docs` | 11 passed |
| `npx vitest run tests/architecture.test.ts tests/waiver-register.test.ts tests/audit-dependencies.test.ts` | 186 passed |
| `TEST_HTTP_PORT=3147 npm test` (Node 22.24.0) | 40 files, 722 passed, 5 skipped; 12 scenario groups |
| `npm run verify:waivers` | pass, 0 waivers |
| `npm run audit:deps` | pass, 0 advisories |
| `docker build` (linux/arm64, npm 10.9.9) | pass |
| Local Trivy scan of built image | 0 fixable HIGH/CRITICAL; 10 unfixed upstream |

## Remaining Scorecard observations

These are repository-posture signals, not code vulnerabilities:

- **Maintained** clears when the repository is 90 days old.
- **Code-Review** and **Branch-Protection** reflect the documented
  single-maintainer policy (`Protect main` ruleset with zero required
  approvals and an audited administrator bypass).
- **CII-Best-Practices** requires an external OpenSSF badge application.
- **Fuzzing** has no fuzzer integration; Phase 1 exposes no public input or
  parsing surface to fuzz.

## After merge — remote confirmation (2026-12-20)

- Pull request [#175](https://github.com/mustaphaelou/hay2010website/pull/175)
  was squash-merged to `main` as `6cd7e7db128da09d8252a2467814b56478417f32`.
  The pull-request gate passed: Docs integrity, Verify, CMS acceptance,
  CodeQL (0 results), gitleaks and `CI required`.
- The first post-merge CI attempt failed only at the backup rehearsal step: the
  disposable Postgres terminated the `createdb` connection. Re-running the
  failed job succeeded, and the main image
  `ghcr.io/mustaphaelou/hay2010website:6cd7e7db128da09d8252a2467814b56478417f32`
  resolved to the index digest
  `sha256:714605a707f87be51164138f11e6a9d8150e6d33b3c9d4bcab455be9724aa184`.
- Security scan run
  [`50607624415`](https://github.com/mustaphaelou/hay2010website/actions/runs/50607624415)
  (workflow_dispatch on `main` with `image_tag=6cd7e7db…`) succeeded for both
  `image-scan` and `scorecard`. The latest main analyses report **0 results**
  for CodeQL and **0 results** for Trivy (`trivy-image`), and the published
  Scorecard score rose from 4.7 to **7.1**.
- Scorecard's refreshed checks score **10** for the actionable checks:
  SAST 10, Vulnerabilities 10 (0 detected), Pinned-Dependencies 10,
  Token-Permissions 10, Security-Policy 10 and License 10.
- Five Scorecard posture alerts remained open after the rescan
  (`CIIBestPracticesID`, `MaintainedID`, `CodeReviewID`, `FuzzingID`,
  `BranchProtectionID`). They were triaged on 2026-12-20 and dismissed as
  **won't fix** with the rationale recorded above and repeated in each
  dismissal comment; the code scanning dashboard then showed **0 open
  alerts**. Dependabot also reported **0 open alerts**.
