# Main branch ruleset — 2026-12-13

Ticket: [#117](https://github.com/mustaphaelou/hay2010website/issues/117)
Scope: enforce the `CI required` aggregate on `main`, with up-to-date branches,
linear history, no force push and no branch deletion. Administrator bypass is
allowed and audited. This note is the raw evidence; the quarterly checklist
records the dated row.

Recorded 2026-12-13T15:00:00Z.

## 1. Live ruleset state

`GET repos/mustaphaelou/hay2010website/rulesets/29416178` (2026-12-13 UTC):

```text
HTTP/2.0 200 OK
```

```json
{
  "id": 29416178,
  "name": "Protect main",
  "target": "branch",
  "enforcement": "active",
  "conditions": {
    "ref_name": {
      "include": ["refs/heads/main"],
      "exclude": []
    }
  },
  "bypass_actors": [
    { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }
  ],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": true,
        "do_not_enforce_on_create": false,
        "required_status_checks": [{ "context": "CI required" }]
      }
    },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "required_reviewers": [],
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false,
        "require_extra_approval_for_unattributed_changes": true,
        "allowed_merge_methods": ["merge", "squash", "rebase"]
      }
    }
  ]
}
```

`GET repos/mustaphaelou/hay2010website/rules/branches/main` returns the same
five rule types (`deletion`, `non_fast_forward`, `required_linear_history`,
`required_status_checks`, `pull_request`) with `ruleset_id: 29416178`.

```text
HTTP/2.0 200 OK
```

The ruleset was created with:

```text
POST repos/mustaphaelou/hay2010website/rulesets
HTTP/2.0 201 Created
```

and is listed by:

```text
GET repos/mustaphaelou/hay2010website/rulesets
HTTP/2.0 200 OK
```

Exact check name: the job id is `required`, its `name:` is `CI required`. The
ruleset refers to the check-run name, verified on pull request #130:
`CI required — SUCCESS`.

## 2. Refusals observed on a throwaway branch

Two rules (`non_fast_forward`, `deletion`) were applied to a temporary branch
`probe/ruleset-117` through a temporary, no-bypass ruleset
(`probe-117-no-bypass`, id `29429032`), so `main` was never touched:

```text
$ gh api -X PATCH repos/mustaphaelou/hay2010website/git/refs/heads/probe/ruleset-117 \
    -f sha=f33410df38555cf9d8d5cf36eafea9896aaf7b26 -F force=true
gh: Repository rule violations found
Cannot force-push to this branch

$ gh api -X DELETE repos/mustaphaelou/hay2010website/git/refs/heads/probe/ruleset-117
gh: Repository rule violations found
Cannot delete this branch
```

Both commands exited non-zero. The temporary branch and ruleset were then
deleted; the probe ruleset no longer exists.

## 3. Pull-request enforcement

- Failing case: temporary draft pull request #133
  (`probe/failing-check`) had a deliberately failing verification and
  `CI required` check. GitHub reported:

  ```text
  mergeable: MERGEABLE
  mergeStateStatus: BLOCKED
  failing checks: Verify …, CMS acceptance …, CI required
  ```

  It was never merged; it is closed with the branch deleted.
- Passing case: pull request #130 (the #104 integration) has
  `CI required — SUCCESS`, and `mergeStateStatus` becomes `CLEAN` once the
  draft flag is removed. The ruleset's `strict_required_status_checks_policy`
  also requires the branch to be up to date with `main`.

## 4. Administrator bypass

`bypass_actors` grants `always` bypass to the repository admin role
(`actor_type: RepositoryRole`, `actor_id: 5`). This keeps an incident
recoverable if CI itself is broken; it is not the routine path. GitHub records
a bypass in the repository audit log with the actor and ref, and the operator
records the reason in the ticket that required it. The ruleset does not grant
bypass to a deploy key, a bot or a team.

## 5. Reproduce

```bash
gh api repos/mustaphaelou/hay2010website/rulesets/29416178
gh api repos/mustaphaelou/hay2010website/rules/branches/main
gh pr view 130 --json mergeable,mergeStateStatus,statusCheckRollup
gh pr view 133 --json mergeable,mergeStateStatus,statusCheckRollup  # before deletion
```

Do not force-push or delete `main` to test the rules; the probe used a
throwaway branch and a temporary ruleset.
