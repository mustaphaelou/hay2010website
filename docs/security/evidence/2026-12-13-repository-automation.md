# Repository security automation evidence — 2026-12-13

Evidence for ticket [#113](https://github.com/mustaphaelou/hay2010website/issues/113)
under spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104):
CodeQL default setup, Dependabot alerts and security updates, and secret
scanning settings for `mustaphaelou/hay2010website`.

All calls below were made with `gh api` on **2026-12-13** (UTC), GitHub REST API
version `2022-11-28`, authenticated as the repository owner. The `gh` token
scopes were `gist, read:org, repo, workflow`; `GET /repos/{owner}/{repo}`
reported `permissions.admin: true`. No token, secret or credential appears in
this file or in the recorded responses.

The repository is **public and user-owned** (`mustaphaelou/hay2010website`), not
organization-owned. That fact decides two of the results below.

## Result summary

| Control | Final state | How |
|---|---|---|
| CodeQL default setup (JavaScript/TypeScript, pull requests + weekly) | **Configured** — `state: configured`, `languages: [javascript, javascript-typescript, typescript]`, `query_suite: default`, `schedule: weekly`; setup run success; first analysis uploaded | `PATCH /repos/{owner}/{repo}/code-scanning/default-setup` (202) |
| Dependabot alerts | **Enabled** | `PUT /repos/{owner}/{repo}/vulnerability-alerts` (204), verified by `GET` (204) |
| Dependabot security updates | **Enabled** (`enabled: true`, `paused: false`) | `PUT /repos/{owner}/{repo}/automated-security-fixes` (204), verified by `GET` (200) |
| Secret scanning | **Already enabled** before this ticket | `GET /repos/{owner}/{repo}` → `security_and_analysis.secret_scanning: enabled` |
| Push protection | **Already enabled**, recorded only; not re-created | `GET /repos/{owner}/{repo}` → `security_and_analysis.secret_scanning_push_protection: enabled` |
| Secret scanning non-provider (generic) patterns | **Blocked by plan** — API returned 200 but the setting stayed `disabled` | `PATCH /repos/{owner}/{repo}` (200, no state change); see “Blocked by plan” |
| Secret scanning validity checks | **Blocked by plan** — not a writable field in the current API; setting stayed `disabled` | `PATCH /repos/{owner}/{repo}` (200, no state change); see “Blocked by plan” |

The two blocked settings are a **plan capability limitation, not a token
permission failure**: every write was authorized (`200`, never `403`), and the
token is the repository owner with `admin: true`. See the dashboard steps in
[Blocked by plan](#blocked-by-plan).

## Initial state (read before any write)

Captured immediately before the first write. The first logged write is at
`2026-12-13T13:17:00Z`.

```text
$ gh auth status
  ✓ Logged in to github.com account mustaphaelou (keyring)
  - Active account: true
  - Git operations protocol: https
  - Token scopes: 'gist', 'read:org', 'repo', 'workflow'
```

```text
$ gh api repos/mustaphaelou/hay2010website --jq '.security_and_analysis'
{"dependabot_security_updates":{"status":"disabled"},"secret_scanning":{"status":"enabled"},"secret_scanning_non_provider_patterns":{"status":"disabled"},"secret_scanning_push_protection":{"status":"enabled"},"secret_scanning_validity_checks":{"status":"disabled"}}

$ gh api repos/mustaphaelou/hay2010website/code-scanning/default-setup
{"state":"not-configured","languages":["actions","javascript","javascript-typescript","typescript"],"query_suite":"default","threat_model":"remote","updated_at":null,"schedule":null,"runner_type":"standard","runner_label":null}

$ gh api --include repos/mustaphaelou/hay2010website/vulnerability-alerts
HTTP/2.0 404 Not Found
{"message":"Vulnerability alerts are disabled.","documentation_url":"https://docs.github.com/rest/repos/repos#check-if-vulnerability-alerts-are-enabled-for-a-repository","status":"404"}

$ gh api repos/mustaphaelou/hay2010website/automated-security-fixes
{"enabled":false,"paused":false}
```

## CodeQL default setup

### Attempt 1 — rejected `schedule` key

`schedule` is not accepted by the current endpoint, so the first attempt was
rejected before any configuration changed.

```text
# 2026-12-13T13:17:00Z
$ printf '%s\n' '{"state":"configured","languages":["javascript-typescript"],"query_suite":"default","schedule":"weekly"}' \
    | gh api --include --method PATCH repos/mustaphaelou/hay2010website/code-scanning/default-setup --input -

HTTP/2.0 422 Unprocessable Entity
Date: Sun, 13 Dec 2026 13:17:01 GMT
X-Github-Request-Id: E3AB:24F098:1404950B:1EDD5DBC:6B1E9ACD
X-OAuth-Scopes: gist, read:org, repo, workflow

{"message":"Invalid request.\n\nInvalid input: \"schedule\" is not a permitted key.","documentation_url":"https://docs.github.com/rest/code-scanning/code-scanning#update-a-code-scanning-default-setup-configuration","status":"422"}
```

### Attempt 2 — configured without `schedule`

The endpoint applies its own default schedule, which the final `GET` reports as
`weekly` (next section). The response is a `202 Accepted` with the setup run.

```text
# 2026-12-13T13:17:06Z
$ printf '%s\n' '{"state":"configured","languages":["javascript-typescript"],"query_suite":"default"}' \
    | gh api --include --method PATCH repos/mustaphaelou/hay2010website/code-scanning/default-setup --input -

HTTP/2.0 202 Accepted
Date: Sun, 13 Dec 2026 13:17:07 GMT
X-Github-Request-Id: E3BB:177B:65FC315:9D6C359:6B1E9AD2
X-OAuth-Scopes: gist, read:org, repo, workflow

{"run_id":49114335114,"run_url":"https://api.github.com/repos/mustaphaelou/hay2010website/actions/runs/49114335114"}
```

Setup run `49114335114` completed successfully:

```text
# 2026-12-13T13:20:50Z
$ gh api repos/mustaphaelou/hay2010website/actions/runs/49114335114 \
    --jq '{name,event,status,conclusion,created_at,updated_at}'
{"name":"CodeQL Setup","event":"dynamic","status":"completed","conclusion":"success","created_at":"2026-12-13T13:17:07Z","updated_at":"2026-12-13T13:18:17Z"}
```

The first analysis uploaded by the setup run:

```text
# 2026-12-13T13:20:50Z
$ gh api 'repos/mustaphaelou/hay2010website/code-scanning/analyses?per_page=5' \
    --jq '.[] | {id,created_at,ref,commit_sha,category,results_count,rules_count,tool:.tool.name}'
{"id":2386805281,"created_at":"2026-12-13T13:18:03Z","ref":"refs/heads/main","commit_sha":"b084c8272ccc1002e4f805629000f892a33ee930","category":"/language:javascript-typescript","results_count":6,"rules_count":87,"tool":"CodeQL"}
```

### Final state

```text
# 2026-12-13T13:20:50Z
$ gh api --include repos/mustaphaelou/hay2010website/code-scanning/default-setup

HTTP/2.0 200 OK
Date: Sun, 13 Dec 2026 13:20:50 GMT
X-Github-Request-Id: E4B9:1777:90B8EE0:DF5C7EC:6B1E9BB2

{"state":"configured","languages":["javascript","javascript-typescript","typescript"],"query_suite":"default","threat_model":"remote","updated_at":"2026-12-13T13:18:18Z","schedule":"weekly","runner_type":"standard","runner_label":""}
```

```text
# 2026-12-13T13:20:50Z
$ gh api repos/mustaphaelou/hay2010website/actions/workflows \
    --jq '.workflows[] | select(.name=="CodeQL") | {name,path,state}'
{"name":"CodeQL","path":"dynamic/github-code-scanning/codeql","state":"active"}
```

`state: configured`, JavaScript/TypeScript languages and `schedule: weekly` are
the API-observable acceptance criteria. Default setup scans pushes **and pull
requests** in addition to the weekly schedule — see GitHub's changelog
(“In addition to scanning push and pull requests, code scanning default setup
now also analyzes repositories on a weekly schedule”,
[2023-08-22](https://github.blog/changelog/2023-08-22-code-scanning-default-setup-now-analyzes-on-a-weekly-schedule/))
and [About setup types](https://docs.github.com/en/code-security/concepts/code-scanning/setup-types).
The pull-request trigger has no separate API field; it is carried by the active
dynamic `CodeQL` workflow shown above. The initial analysis reported 6 results;
triaging them is outside #113.

## Dependabot alerts and security updates

```text
# 2026-12-13T13:17:13Z
$ gh api --include --method PUT repos/mustaphaelou/hay2010website/vulnerability-alerts

HTTP/2.0 204 No Content
Date: Sun, 13 Dec 2026 13:17:13 GMT
X-Github-Request-Id: E3D4:1777:9031366:DE8F8CE:6B1E9AD9
X-OAuth-Scopes: gist, read:org, repo, workflow
```

```text
# 2026-12-13T13:17:13Z
$ gh api --include --method PUT repos/mustaphaelou/hay2010website/automated-security-fixes

HTTP/2.0 204 No Content
Date: Sun, 13 Dec 2026 13:17:14 GMT
X-Github-Request-Id: E3D6:17BA0B:1385787A:1E2491FD:6B1E9ADA
X-OAuth-Scopes: gist, read:org, repo, workflow
```

Verification `GET`s (the `vulnerability-alerts` endpoint answers `204` when
alerts are enabled; the initial call answered `404` while they were disabled):

```text
# 2026-12-13T13:20:50Z
$ gh api --include repos/mustaphaelou/hay2010website/vulnerability-alerts
HTTP/2.0 204 No Content
Date: Sun, 13 Dec 2026 13:20:51 GMT
X-Github-Request-Id: E4BA:25311:140F8970:1EF172CA:6B1E9BB3

$ gh api --include repos/mustaphaelou/hay2010website/automated-security-fixes
HTTP/2.0 200 OK
Date: Sun, 13 Dec 2026 13:20:51 GMT
X-Github-Request-Id: E4BB:783D:135DE766:1DE16674:6B1E9BB3

{"enabled":true,"paused":false}
```

Corroboration: the dynamic Dependabot workflow is active and security updates
started immediately. Three Dependabot pull requests were opened at 13:18–13:19Z
([#127](https://github.com/mustaphaelou/hay2010website/pull/127),
[#128](https://github.com/mustaphaelou/hay2010website/pull/128),
[#129](https://github.com/mustaphaelou/hay2010website/pull/129)); they are
Dependabot's work, not this ticket's, and were not modified.

```text
$ gh api repos/mustaphaelou/hay2010website/actions/workflows \
    --jq '.workflows[] | select(.name=="Dependabot Updates") | {name,path,state}'
{"name":"Dependabot Updates","path":"dynamic/dependabot/dependabot-updates","state":"active"}
```

## Secret scanning: non-provider patterns and validity checks

Secret scanning and push protection were already enabled. Per the ticket they
are recorded, not re-created.

### Attempt 1 — two secret settings

```text
# 2026-12-13T13:17:18Z
$ printf '%s\n' '{"security_and_analysis":{"secret_scanning_non_provider_patterns":{"status":"enabled"},"secret_scanning_validity_checks":{"status":"enabled"}}}' \
    | gh api --include --method PATCH repos/mustaphaelou/hay2010website --input -

HTTP/2.0 200 OK
Date: Sun, 13 Dec 2026 13:17:19 GMT

# security_and_analysis block of the 200 response:
{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"},"dependabot_security_updates":{"status":"enabled"},"secret_scanning_non_provider_patterns":{"status":"disabled"},"secret_scanning_validity_checks":{"status":"disabled"}}
```

### Attempt 2 — include the already-on settings in the same write

Re-sent with `secret_scanning` and `secret_scanning_push_protection` also
`enabled` to rule out a dependency on those keys. Same result: `200`, both
target settings stayed `disabled`.

```text
# 2026-12-13T13:18:41Z
$ printf '%s\n' '{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"},"secret_scanning_non_provider_patterns":{"status":"enabled"},"secret_scanning_validity_checks":{"status":"enabled"}}}' \
    | gh api --include --method PATCH repos/mustaphaelou/hay2010website --input -

HTTP/2.0 200 OK
```

### Attempt 3 — identical replay to capture the response, 2026-12-13T13:22:48Z

Replayed the identical body once more so the full response could be captured.
`HTTP/2.0 200 OK`; `security_and_analysis` was unchanged (both target settings
`disabled`). See [Appendix A](#appendix-a--full-response-to-the-repository-patch).

### Final state

```text
# 2026-12-13T13:22:53Z
$ gh api repos/mustaphaelou/hay2010website --jq '.security_and_analysis'
{"dependabot_security_updates":{"status":"enabled"},"secret_scanning":{"status":"enabled"},"secret_scanning_non_provider_patterns":{"status":"disabled"},"secret_scanning_push_protection":{"status":"enabled"},"secret_scanning_validity_checks":{"status":"disabled"}}
```

```text
# 2026-12-13T13:20:50Z
$ gh api --include repos/mustaphaelou/hay2010website

HTTP/2.0 200 OK
Date: Sun, 13 Dec 2026 13:20:52 GMT
X-Github-Request-Id: E4BC:22E0AA:145936B8:1F6B7746:6B1E9BB4

# security_and_analysis block (the remainder is unchanged repository metadata):
{"dependabot_security_updates":{"status":"enabled"},"secret_scanning":{"status":"enabled"},"secret_scanning_non_provider_patterns":{"status":"disabled"},"secret_scanning_push_protection":{"status":"enabled"},"secret_scanning_validity_checks":{"status":"disabled"}}
```

## Blocked by plan

Both writes were **authorized** — `200 OK`, not `403 Forbidden`. The settings
did not persist because they are not available for this repository type/plan:

- **Non-provider (generic) patterns.** GitHub's documentation states generic
  patterns are available for “Organization-owned repositories on GitHub Team
  with GitHub Secret Protection enabled”
  ([docs](https://docs.github.com/en/code-security/secret-scanning/using-advanced-secret-scanning-and-push-protection-features/non-provider-patterns)).
  `mustaphaelou/hay2010website` is user-owned, so the setting is accepted by the
  API but not applied.
- **Validity checks.** The current `PATCH /repos/{owner}/{repo}` schema no
  longer lists `secret_scanning_validity_checks` as a writable key
  ([REST docs, Update a repository](https://docs.github.com/en/rest/repos/repos#update-a-repository));
  unknown keys are ignored rather than rejected, which is why the response was
  `200` with `disabled` still reported. Validity checks are gated behind GitHub
  Secret Protection for this repository type
  ([docs](https://docs.github.com/en/code-security/concepts/secret-security/validity-checks)).

### Dashboard steps (exact), for an owner with Secret Protection

1. Open `https://github.com/mustaphaelou/hay2010website/settings/security_analysis`.
2. Under **Security and quality → Advanced Security**, find **Secret Protection**.
3. **Generic patterns**: click **Enable** to the right of “Generic patterns”, then **Save changes**.
4. **Validity checks**: click **Enable** to the right of “Validity checks”, then **Save changes**.
5. Re-check with `gh api repos/mustaphaelou/hay2010website --jq '.security_and_analysis'`; both must read `"status":"enabled"`.

On this repository both controls are plan-gated: the **Secret Protection**
section cannot enable them for a user-owned public repository, so enabling them
requires moving the repository under an organization on GitHub Team with GitHub
Secret Protection (or GitHub Enterprise Cloud). Until then the expected API
state is `disabled`, and the free public-repository controls — secret scanning
and push protection — are already on.

**Push protection was not re-created**: it was `enabled` in the initial state
and remains `enabled`; no write targeted it.

## Appendix A — full response to the repository PATCH

Command (2026-12-13T13:22:48Z): `gh api --include --method PATCH repos/mustaphaelou/hay2010website --input repo-patch-body.json`
with the body shown in “Attempt 2”. Status `HTTP/2.0 200 OK`, `Date: Sun, 13 Dec 2026 13:22:49 GMT`.
The response is the whole repository object; only its `security_and_analysis`
block is reproduced here because the rest is unchanged metadata and contains no
setting under test.

```json
{
  "secret_scanning": {
    "status": "enabled"
  },
  "secret_scanning_push_protection": {
    "status": "enabled"
  },
  "dependabot_security_updates": {
    "status": "enabled"
  },
  "secret_scanning_non_provider_patterns": {
    "status": "disabled"
  },
  "secret_scanning_validity_checks": {
    "status": "disabled"
  }
}
```

## References

- [Ticket #113](https://github.com/mustaphaelou/hay2010website/issues/113) and [spec #104](https://github.com/mustaphaelou/hay2010website/issues/104).
- [CodeQL default setup](https://docs.github.com/en/code-security/code-scanning/automatically-scanning-your-code-for-vulnerabilities-and-errors/configuring-default-setup-for-code-scanning).
- [Secret scanning generic patterns](https://docs.github.com/en/code-security/secret-scanning/using-advanced-secret-scanning-and-push-protection-features/non-provider-patterns).
- [Validity checks](https://docs.github.com/en/code-security/concepts/secret-security/validity-checks).
- [Quarterly checklist](../quarterly-checklist.md).
