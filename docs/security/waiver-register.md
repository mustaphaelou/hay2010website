# Dependency waiver register

**Status:** format adopted 2026-12-13 (ticket #106); validator and CLI added
2026-12-13 (ticket #122). This register is the contract the validator reads.
**Scope:** high and critical advisories reported by `npm audit --omit=dev` for a
package that is **not reachable at runtime**. A runtime-reachable advisory
blocks the merge and is not eligible for a waiver.

A waiver is a dated, owned exception. It is not a way to make a red gate green:
the package, the advisory, the reachability argument, the owner and both dates
are visible in review, and the exception expires. An expired waiver fails the
build rather than becoming a permanent exception.

---

## 1. Format (machine-readable contract)

The validator reads **exactly one** fenced code block whose info string is
`yaml waiver-register`. §2 is that block. If the document contains no such
block, or more than one, validation fails: there is no "first match wins".
Prose outside the block is documentation and is ignored, as are the
`yaml waiver-format` skeleton below and the `yaml waiver-example` block in
§3.

```yaml waiver-format
waivers: []
```

Each entry under `waivers` has **exactly** these seven fields, with no extras:

| Field | Type | Rule |
|---|---|---|
| `package` | string | npm package name; non-empty. |
| `advisory` | string | Advisory identifier; non-empty. Use the GitHub advisory (`GHSA-…`) or CVE identifier the audit reports. |
| `reachability` | string | Why the package cannot be reached at runtime. Name the path: build-only CLI, absent from the standalone image, not imported by server code, no request path. "Build-only" alone is not a note. |
| `owner` | string | The person or role accountable for the exception; non-empty. The owner re-checks it on `review`. |
| `opened` | date | ISO 8601 `YYYY-MM-DD`, UTC. |
| `expiry` | date | ISO 8601 `YYYY-MM-DD`, UTC. Must be **at most 90 days after `opened`** and not in the past. |
| `review` | date | ISO 8601 `YYYY-MM-DD`, UTC. Must be on or after `opened` and on or before `expiry`. |

### Validation rules

A register **passes** when all of the following hold:

1. The `yaml waiver-register` block exists, parses as YAML, and has a `waivers`
   sequence (an empty sequence is valid).
2. Every entry has exactly the seven fields above; every field is a non-empty
   string; every date is a real calendar date in `YYYY-MM-DD` form.
3. `opened ≤ review ≤ expiry`, and `expiry ≤ opened + 90 days`.
4. No entry has `expiry` earlier than the validation date (UTC). An expired
   waiver is a failure, not a warning.
5. The pair `(package, advisory)` is unique. A duplicate is a failure.
6. The block is the only active register in the file. An example block is not
   an active register and is never parsed.

A `review` date that has passed while the waiver is still unexpired is a
**review overdue** warning, not an expiry: the exception is still valid, but
the owner must re-set `review` before the next validation. The validator's
failure set is the one #122 specifies: missing field, duplicate, expired.

### Validator and CLI

The pure validator is `validateWaiverRegister(markdown, { today? })` in
[`lib/security/waiver-register.ts`](../../lib/security/waiver-register.ts).
`today` accepts a `YYYY-MM-DD` string or a `Date`; it defaults to the current
UTC date, and tests pass an explicit date so they never depend on the wall
clock. The result carries `ok`, `today`, the accepted `waivers`, `errors` and
`warnings`. A passed `review` on an unexpired waiver is a warning, not an
error. `waivers` contains only entries that passed every check: callers such as
the #123 audit gate must require `ok` before using an entry to excuse an
advisory.

Run it from the repository root:

```bash
npm run verify:waivers
node scripts/validate-waivers.mjs [--file <path>] [--today YYYY-MM-DD]
```

`--file` defaults to `docs/security/waiver-register.md`. `--today` overrides
the current UTC date for tests and retroactive checks. Exit codes: `0` the
register is valid, `1` at least one validation error, `2` usage error or the
file cannot be read. Each problem is printed on its own line, for example:

```text
[validate-waivers] FAIL: 1 error, 0 warnings (today 2026-04-02)
  error    waivers[0]: expired on 2026-04-01; the validation date is 2026-04-02. Remove, renew or re-waive the entry
```

### Lifecycle rules

- **Open** a waiver only after the audit run that reports the advisory; record
  that run or its identifier in the pull request, not in the register.
- **Renew** by editing the same entry (new `opened`, `expiry`, `review`, and an
  updated reachability note). Do **not** add a second entry for the same
  `(package, advisory)`; that is a duplicate and fails.
- **Remove** the entry when the advisory is fixed, the package is removed, or
  the package becomes runtime-reachable and the advisory blocks. A register
  entry is not a historical archive.
- **Do not** waive a failing test, a missing header, a secret or an access-control
  gap. Those are not dependency advisories; a waiver here would hide a control
  failure. The register is only for the audit gate described above.

### Human-readable entry shape

```yaml
waivers:
  - package: "<npm package name>"
    advisory: "<GHSA-… or CVE-…>"
    reachability: "<why the package cannot be reached at runtime>"
    owner: "<person or role>"
    opened: "YYYY-MM-DD"
    expiry: "YYYY-MM-DD"   # at most 90 days after opened
    review: "YYYY-MM-DD"   # opened <= review <= expiry
```

Quote the dates. A YAML parser may otherwise turn them into date objects, and
the validator expects strings in `YYYY-MM-DD` form.

---

## 2. Active register (the only `yaml waiver-register` block)

The active register opened on 2026-12-13 with the #123 triage. Seven entries
cover the three high/critical roots in the production tree. Each note names the
path that keeps the package out of the public and server runtime; the static
scan that supports the `build-only` classification is
[`scripts/audit-dependencies.mjs`](../../scripts/audit-dependencies.mjs), and
`npm run audit:deps` prints the same classification on every run.

```yaml waiver-register
waivers:
  - package: "cross-spawn"
    advisory: "GHSA-ghv9-86vm-4v8m"
    reachability: "Build/CLI only: reached through cross-env in npm scripts and through execa/shadcn/@dotenvx command-line tooling; no app/, lib/, components/, collections/, globals/ or root config file imports it, and it is absent from the server and public bundles. The advisory is a Windows-only batch-file command injection with no request path."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "cross-spawn"
    advisory: "GHSA-m6qr-m48x-3xhh"
    reachability: "Build/CLI only: reached through cross-env in npm scripts and through execa/shadcn/@dotenvx command-line tooling; no application source or root config imports it, and it is absent from the server and public bundles. The advisory is Windows argument injection with no request path."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "cross-spawn"
    advisory: "GHSA-w3gc-668g-rf8f"
    reachability: "Build/CLI only: reached through cross-env in npm scripts and through execa/shadcn/@dotenvx command-line tooling; no application source or root config imports it, and it is absent from the server and public bundles. The advisory is Windows command injection with no request path."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "happy-dom"
    advisory: "GHSA-834v-8h66-3h79"
    reachability: "Not loaded at runtime: @lexical/headless imports happy-dom only from its ./dom subpath (withDOM); Payload's richtext package imports createHeadlessEditor from the package root, which does not load it, and this app's rich-text path is a pure JSON walk in lib/payload/rich-text.ts. happy-dom remains in the production tree only as a declared dependency of @lexical/headless."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "happy-dom"
    advisory: "GHSA-c8p4-j97h-3vg8"
    reachability: "Not loaded at runtime: @lexical/headless's ./dom subpath is the only module that imports happy-dom, and neither Payload's richtext package nor this app imports that subpath. No request path parses untrusted HTML with happy-dom; the public rich-text path is a pure JSON walk."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "dompurify"
    advisory: "GHSA-qm7q-q8h9-jg8q"
    reachability: "Admin bundle only: monaco-editor's DOMPurify ships inside @payloadcms/ui's code editor, reachable only after an authenticated Administrateur session; no public route imports it, all content is admin-authored, and the contact form is deferred. The advisory affects the opt-in SAFE_FOR_TEMPLATES mode, which Monaco does not enable."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
  - package: "dompurify"
    advisory: "GHSA-hrxw-jjj6-2g2j"
    reachability: "Admin bundle only: monaco-editor's DOMPurify ships inside @payloadcms/ui's code editor, reachable only after an authenticated Administrateur session; no public route imports it, all content is admin-authored, and the contact form is deferred. The advisory affects the opt-in SAFE_FOR_TEMPLATES mode, which Monaco does not enable."
    owner: "HAY2010 website maintainer"
    opened: "2026-12-13"
    expiry: "2027-03-01"
    review: "2027-02-01"
```

**Current advisory snapshot (2026-12-13, not an active register).**
`npm audit --omit=dev` reported 24 advisories in the production dependency tree:
6 critical, 4 high, 14 moderate. The full development tree reports 44. The
command and the raw counts are in
[`docs/research/ci-cd-workflow-improvements.md`](../research/ci-cd-workflow-improvements.md);
the gate classifies, prints the development tree and never gates it. A
runtime-reachable advisory blocks and cannot be added here.

---

## 3. Example entry (not a waiver)

This block exists only to exercise the format. It is **not** an active waiver:
the info string is `yaml waiver-example`, the package is not installed, and the
advisory is a sentinel (`GHSA-0000-0000-0000`) rather than a real advisory. The
validator ignores this block because it reads only `yaml waiver-register`.

```yaml waiver-example
# EXAMPLE ONLY — do not copy this into the active register as if it were real.
waivers:
  - package: "example-build-tool-not-installed"
    advisory: "GHSA-0000-0000-0000"
    reachability: "Build-only CLI; it is not imported by server or client code and is absent from the standalone runtime image, so no request path can reach it."
    owner: "example-owner (format demonstration, not an acceptance)"
    opened: "2026-12-13"
    expiry: "2027-01-12"
    review: "2026-12-27"
```

The example is deliberately within the 90-day limit and in the future. A real
entry must be opened on the date of its audit run, must name a real accountable
owner, and must be removed or renewed before `expiry`.

---

## 4. Where the rules come from

- The audit rule, the 90-day maximum and the validator's failure set are in
  spec #104 and ticket #122.
- The gate itself — runtime-reachability-aware audit and gitleaks in the
  required check — is ticket #123.
- The vocabulary (control, gate, evidence, waiver) is defined once in the
  [security program](security-program.md) §6.
