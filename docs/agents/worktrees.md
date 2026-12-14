# Ticket worktrees

Use one worktree per ticket when two or more tickets are in flight at once. The
lead cuts an integration branch from the base branch, `main` (for example
`integ/conditioned-element`), and the ticket worktrees start from its tip.

## Where things live

| Thing | Path |
|---|---|
| main checkout (never edited by a ticket agent) | the repository root |
| integration worktree | `.worktrees/integration` |
| ticket worktree | `.worktrees/ticket-<n>` |

Work only in your assigned worktree. Do not switch branches there and never
edit the main checkout. Before reporting done, merge the current integration
tip into your ticket branch (`git merge <integration-branch>`), resolve any
conflicts in your branch, and run verification again on the merged tree.

## Worktree rules

- `node_modules` is a symlink to the main checkout's `node_modules`. Keep it a
  symlink; do not run `npm ci` in a worktree unless your ticket explicitly
  needs a clean install or lockfile work.
- The agent never pushes and never opens the pull request. The lead pushes and
  merges the integration branch.
- The commands themselves — the gate, its scenarios and the merge rule — live in
  [verification.md](../build/verification.md). Do not restate them in a brief.

## Ports

`TEST_HTTP_PORT` is `31NN` for ticket `NN` (for example ticket 104 uses 3104),
never 3000. Set `OPS_CHECK_PORT` to `TEST_HTTP_PORT` + 100.

## The CMS lock

`npm run test:cms` is serialised: one agent at a time, because the harness owns
the fixed container `hay2010-pg-30` and ports 3129, 3130, 5530 and 5531. Take
the shared lock and release it in a `trap`:

```bash
while ! mkdir /tmp/hay2010-cms.lock 2>/dev/null; do sleep 5; done
trap 'rmdir /tmp/hay2010-cms.lock' EXIT
npm run test:cms
```

Wait for someone else's lock; do not remove it.
