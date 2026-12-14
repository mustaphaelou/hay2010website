# Agent orientation — a front door, a docs index and a workspace runbook

**Status:** proposed, 2026-12-13. Repository hygiene only: no runtime behaviour, no content decision, no ADR. Nothing here changes what the site serves.
**Evidence:** the retrospective of this workspace's 25 top-level sessions, including the ten from 2026-12-12/13; the measurements behind each requirement are in §9.
**Related:** [AGENTS.md](../../AGENTS.md) · [verification](../build/verification.md) · [CI](../../.github/workflows/ci.yml) · [architecture guards](../../tests/architecture.test.ts).

---

## 1. Problem

A coding agent starts every session without the repository's map. The map exists — in `docs/`, in the CI workflow, in the test suite — but nothing on the front door says where it is, so each session rebuilds it with `ls`, `find`, `cat` and guesswork.

That costs more than a few turns. In the ten most recent sessions:

- 6 of 10 ran a whole-tree listing (`ls -R app components docs`, `find docs -maxdepth 2`, `find .github`) before opening a file; 9 parsed `package.json` from the shell to discover commands.
- 310 bash calls carried `ls`, `find`, `cat` or `sed -n`, against 45 `read` calls, 5 `grep` and 3 `glob` for the whole corpus. Navigation happens through the shell because the agent does not know what is worth opening.
- The canonical test document, [verification.md](../build/verification.md), was referenced in 2 of 10 sessions. The repo has 61 Markdown documents in 17 folders (56 tracked, 14,619 tracked lines; 5 in flight) and no top-level index.
- 22 documents are longer than 300 lines; 3 have a summary or table of contents. The largest single reads were 52,909, 43,901 and 41,074 characters, for one section each.

The best orientation artefact produced in these sessions was `/tmp/hay2010-104-notes/ORIENTATION.md` (6.6 KB), written by the orchestrating agent because the repo lacked one. It was then re-sent, in pieces, inside 27 subagent briefs — 97,207 characters of prompt, with 25 briefs restating the worktree paths and 18 the port table. The worktrees are gone; the file survives only in `/tmp`.

Two guardrail facts make the fix cheap and durable:

1. [CI](../../.github/workflows/ci.yml#L252) skips `verify` when every changed path is documentation, and the documentation-integrity guards ([architecture.test.ts](../../tests/architecture.test.ts#L804)) run only inside `verify`. Link rot and missing docs ship green on exactly the pull requests that touch documentation.
2. The repo already treats tests as policy. An index that a test cannot verify will rot like every other unverified document.

## 2. Solution

Three artefacts and one check:

1. a front door in `AGENTS.md` and a real `README.md` (R1);
2. a maintained `docs/README.md` index with a task table and a status for every document (R2);
3. `docs/agents/worktrees.md`, the durable half of the `/tmp` orientation (R3);
4. `npm run check:docs` — index coverage, ADR numbering and link integrity — wired into a `docs` job that runs on every pull request and is part of `CI required` (R4).

Plus three reading and access repairs (R5–R7) and two defects (R8): section maps on the six longest docs agents actually open, a map at the top of the 5,656-line architecture suite and a corrected header, a `ci:log` wrapper for the sandboxed `gh` cache, the ADR-0006 numbering collision and the dangling `.worktrees/notes` pointer.

Everything here is documentation and CI. No route, component, fixture, migration, workflow gate or deployment behaviour changes.

## 3. Requirements

### R1 — Front door

**R1.1 `AGENTS.md`.** Add one section, `## Start here`, immediately after the managed Next.js block. It must contain, and nothing else:

- a pointer to `docs/README.md` as the index of every document;
- a pointer to [verification.md](../build/verification.md) as the one test command and merge gate;
- a pointer to `docs/agents/worktrees.md`;
- a pointer to [GLOSSARY.md](../../GLOSSARY.md) for domain vocabulary;
- one code-map line: `app/(frontend)` public routes · `app/(payload)` admin and API · `lib/content` content seam · `lib/payload` CMS wiring · `components/<domain>` · `tests/http` HTTP acceptance · `tests/architecture.test.ts` structural guards;
- one line stating that active specs and tickets are GitHub issues and accepted specs live in `docs/spec/`.

Constraints: at most 25 lines outside the managed block; no rule that a deterministic check already enforces; the `<!-- BEGIN:nextjs-agent-rules -->` … `<!-- END:nextjs-agent-rules -->` block stays byte-identical. `next dev` rewrites only the marked block, so the section survives it.

**R1.2 `README.md`.** Replace the unmodified Next.js/shadcn template (last touched in the initial commit) with a one-page introduction: what the site is (HAY2010 institutional website, Next.js App Router + Payload CMS, French public pages), the four commands a newcomer needs (`npm ci`, `npm run dev`, `npm run typecheck`, `npm test`), and a link to `docs/README.md`. No shadcn install instructions, no framework boilerplate.

### R2 — Docs index

Create `docs/README.md` with two tables and a one-line legend for the status values.

**Task table.** One row per task an agent actually arrives with, each naming the document *and the section*:

| I need to… | Read |
|---|---|
| run the gate, or debug a failing PR | [verification.md](../build/verification.md) §Merge gate, §Scenarios |
| work in a ticket worktree beside another agent | `docs/agents/worktrees.md` |
| change the header or navigation | [brand-direction.md](../brand/brand-direction.md) §2.5, [header-css-audit.md](../build/header-css-audit.md), `tests/http/header.test.ts` |
| change the CMS or content model | [cms.md](../build/cms.md), [content-model.md](../content/content-model.md) |
| deploy or roll back | [deploy.md](../ops/deploy.md), [runbook.md](../ops/runbook.md) |
| cite a fact or a gated claim | [facts-register.md](../company/facts-register.md), [GLOSSARY.md](../../GLOSSARY.md) |
| understand a decision | `docs/adr/` (oldest to newest) |
| add or change security evidence | [security-program.md](../security/security-program.md), `docs/security/evidence/` |

**Full table.** Section `## All documents`, one row per file:

```md
| Path | What it answers | Status |
|---|---|---|
| `docs/build/verification.md` | the one test command, ports, scenarios, merge gate | current |
```

Contract for the check in R4:

- `Path` is repo-relative and wrapped in exactly one code span; the first column is the only path source.
- `Status` is exactly one of `current` (authoritative; edit it), `record` (dated evidence; append only), `superseded` (kept for history; do not implement from it).
- A directory path ending in `/` covers every file beneath it; `docs/security/evidence/` is the only such row planned.
- `docs/README.md` is exempt from covering itself.
- Every other `docs/**/*.md` must be covered by an own row or a directory row.

Keep `What it answers` to about 15 words and phrase it as the question the document answers, not as a description of the document. The index is hand-maintained and is the single place where a document's status is declared; a superseded document must not be discoverable as `current` anywhere else.

### R3 — Workspace runbook

Create `docs/agents/worktrees.md` with the durable half of the `/tmp` orientation:

1. when worktrees are used (two or more tickets in flight) and where they live: `.worktrees/ticket-<n>`, `.worktrees/integration`;
2. integration branch and base branch, and the rule to merge the integration tip into the ticket branch before reporting done;
3. `node_modules` is a symlink to the main checkout's tree; do not run `npm ci` in a worktree unless the ticket needs it;
4. work only in the assigned worktree; the main checkout is never edited; the agent never pushes and never opens the pull request;
5. port allocation: `TEST_HTTP_PORT=31NN` per ticket (never 3000), `OPS_CHECK_PORT` = port + 100;
6. the `npm run test:cms` lock: fixed container name and ports, one agent at a time, take and release the lock in a `trap`;
7. a pointer to [verification.md](../build/verification.md) for the commands themselves — do not duplicate the gate text.

Subagent briefs then reference this file and the ticket, instead of restating paths, ports and rules. This is the one requirement whose saving is measured in prompts, not tool calls: one file replaces ~3.6 KB per dispatch.

### R4 — The check

Add `"check:docs": "vitest run tests/architecture.test.ts -t 'documentation integrity'"` to [package.json](../../package.json), and extend the `documentation integrity` block in [architecture.test.ts](../../tests/architecture.test.ts#L804) with:

1. **Index coverage** — parse `docs/README.md` §All documents, expand directory rows, and fail with the sorted list of uncovered files.
2. **Status vocabulary** — every row's third column is `current`, `record` or `superseded`.
3. **ADR numbering** — `docs/adr/[0-9]{4}-*.md` numbers are unique. This is the check that would have caught the two `0006` files.
4. **Links** — the existing relative-link resolution, unchanged.

Each new check needs a **mutation proof**: a test that builds a temporary fixture (one row removed, one ADR number duplicated, one status misspelled) and asserts the check fails. A check that has never failed is documentation, per the repo's own rule.

Add a `docs` job to [CI](../../.github/workflows/ci.yml):

```yaml
docs:
  name: Docs integrity
  needs: changes
  runs-on: ubuntu-latest
  timeout-minutes: 10
  steps:
    - uses: actions/checkout@v7
    - uses: actions/setup-node@v7
      with:
        node-version-file: .nvmrc
        cache: npm
    - run: npm ci --no-audit --no-fund
    - run: npm run check:docs
```

No `if:` — the job runs on every event, including the docs-only runs that skip `verify`. Add `docs` to the `needs` list of the `required` job; its shell reads every entry, so there is no second list. The docs-only fast path stays as it is: `verify`, `cms` and `image` are still skipped.

### R5 — Section maps on the six hot documents

Add a four-to-eight-line header to the top of each named document, after the title:

```md
> **Read this first if** you are changing the header — §2.5 and the audit below.
> **Sections:** 1 Tokens · 2 Header · 3 Buttons · 4 Page grammar · 5 Réalisations · 6 Gates · 7 Out of scope
```

Files, in this order: [verification.md](../build/verification.md) (544 lines), [cms.md](../build/cms.md) (762), [contact-careers-forms.md](../forms/contact-careers-forms.md) (806), [seo-metadata.md](../seo/seo-metadata.md) (1,099), [content-seam.md](../build/content-seam.md) (601), [brand-direction.md](../brand/brand-direction.md) (332). No prose rewrite, no reflow, no section renumbering. Extending the rule to every document over 300 lines is explicitly deferred.

### R6 — Map the architecture suite

At the top of [architecture.test.ts](../../tests/architecture.test.ts), replace the header comment that describes the file as content-seam and layout guards (it now also owns CI topology, workflow shell, rulesets and GHCR retention) and add a compact index: the `describe` names in file order, no line numbers (they rot; `grep -n` finds the name). At most 20 lines. Splitting the file is out of scope.

### R7 — CI log access

`gh run view … --log-failed` fails in the workspace sandbox because `gh` cannot create `~/.cache/gh` (`operation not permitted`); sessions hit it six times, twice in the session whose only task was fixing pull requests. Add `scripts/ci-log.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-${TMPDIR:-/tmp}/gh-cache}"
mkdir -p "${XDG_CACHE_HOME}"
exec gh run view "$@"
```

Add `"ci:log": "bash scripts/ci-log.sh"` to [package.json](../../package.json), and a two-line note under "Reading CI failures" in [verification.md](../build/verification.md). The script writes only under `TMPDIR` and reads no secret.

### R8 — Repairs

1. **ADR collision.** `docs/adr/0006-tesla-reference-trame.md` is `proposed` and untracked; [ADR-0006 on the security program](../adr/0006-phase-1-security-program.md) is `accepted`. Renumber the Tesla record to `0007-tesla-reference-trame.md`, update its "numbered 0006 because ADR-0005 is taken" sentence, and update the references in `docs/spec/tesla-redesign-plan.md`, `docs/spec/trame-reference-tesla.md`, `docs/research/tesla-com-structure-type-and-design.md` and `docs/research/tesla-layout-blocks-and-minimal-ui.md`. Coordinate with the in-flight Tesla work; the rename is a prerequisite for R4's numbering check to pass.
2. **Dangling pointer.** [lighthouse.mjs](../../scripts/audit/lighthouse.mjs#L8) cites `.worktrees/notes/verification-tooling.md` §4; that path is outside git and no longer exists. Move the method note into [verification.md](../build/verification.md) under a "Lab audit" subsection and point the comment there, or delete the parenthetical and keep the budgets it states.

## 4. Decisions

- **The index is hand-maintained, not generated.** A generated list can enumerate files but cannot answer "read this when…", which is the column that saves the read. The check makes the hand-maintained part safe.
- **Worktree rules are a separate document, not `AGENTS.md`.** Only orchestrated sessions need them; `AGENTS.md` pays its cost on every turn. This is the same split as the repo's existing docs: always-loaded pointers, disclosed detail.
- **No `CODING_STANDARDS.md` and no new steering rules.** The repo's mechanical rules already live in `tests/architecture.test.ts`, and the standards reviewer derives judgement calls from the diff. Adding prose would duplicate the tests.
- **The docs-only fast path stays.** The new job is additive and cheap (no build, no server); changing the skip semantics is not needed to close the gap.

## 5. Acceptance criteria

Each criterion names its proof; a criterion with no executable proof is not accepted.

| # | Criterion | Verified by |
|---|---|---|
| 1 | `AGENTS.md` contains `## Start here` with pointers to `docs/README.md`, verification, the worktree runbook and the glossary, plus the code map; ≤ 25 lines outside the managed block; managed block unchanged | `git diff AGENTS.md`, manual read |
| 2 | `README.md` no longer carries the template boilerplate ("This is a Next.js template", `npx shadcn@latest add`) and links `docs/README.md` | `rg -n "This is a Next.js template|npx shadcn@latest add" README.md` returns nothing |
| 3 | `docs/README.md` covers every `docs/**/*.md` (exempt: itself; directory rows allowed) | `npm run check:docs` |
| 4 | Every index row has a status in `current` / `record` / `superseded` | `npm run check:docs` |
| 5 | ADR numbers are unique | `npm run check:docs` |
| 6 | Each new check can fail: removing a row, duplicating an ADR number or misspelling a status makes `check:docs` fail with the offending path | mutation tests inside the documentation block |
| 7 | `npm run check:docs` passes locally in under 30 s warm and needs no build, server or database | timed run |
| 8 | A `Docs integrity` job runs on a documentation-only pull request and is part of `CI required` | open a docs-only pull request; `gh pr checks` names it |
| 9 | The six named documents carry a read-if/sections header, with no prose change beyond it | `git diff --stat docs/` |
| 10 | The architecture suite header states its real scope and lists the `describe` names in order | manual read |
| 11 | `npm run ci:log -- --job <id> --log-failed` prints the failure, not the cache error | run against a recent failed job, e.g. `151244667326` |
| 12 | `rg -n "0006-tesla-reference-trame|\\.worktrees/notes" docs scripts` returns nothing outside this spec | `rg`, ignoring `docs/spec/agent-orientation.md` |

## 6. Verification

```bash
npm run check:docs          # the new guard: index, statuses, ADR numbers, links
npm run typecheck
npm run lint
```

A documentation-only change does not need `npm test`; it does need the docs job to be green on the pull request. Any change that touches the guard itself runs `npm run check:docs` plus its mutation tests.

## 7. Ticket sequence

| # | Ticket | Depends on | Scope |
|---|---|---|---|
| 1 | `docs: give the repo a front door` | — | R1 |
| 2 | `docs: index every document` | — | R2 |
| 3 | `docs: publish the ticket-worktree runbook` | — | R3 |
| 4 | `ci: verify the docs tree on every change` | 2 | R4 |
| 5 | `docs: add section maps to the six hot documents` | — | R5 |
| 6 | `chore: repair the ADR collision, the dangling pointer and CI log access` | — | R7, R8 |

Tickets 1 and 2 can land as one pull request: ticket 1's pointer has no target until ticket 2 exists. Ticket 6's ADR rename must land before ticket 4's numbering check turns green.

## 8. Non-goals

- Splitting `tests/architecture.test.ts` into several files, or changing what it asserts.
- Rewriting, shortening or reflowing document prose beyond the R5 headers.
- Generating `docs/README.md` from the filesystem.
- Changing the docs-only skip, the gate topology, or any workflow other than adding the `docs` job and its `needs` entry.
- Removing `docs/security/evidence/` files or re-dating them.
- Any route, component, fixture, migration, runtime configuration or deployment change.

## 9. Evidence

| Measure | Value |
|---|---|
| Sessions read | 10 most recent top-level sessions (2026-12-12/13) plus all 25 top-level sessions for the cold-start pattern |
| Tool calls in the 10 sessions | 1,262 |
| Bash calls carrying `ls` / `find` / `cat` / `sed -n` | 310 |
| `read` / `grep` / `glob` calls in the same 10 | 45 / 5 / 3 |
| Sessions whose first command is a `pwd` / `ls` / `cd` line | 13 of 25 |
| Sessions running a whole-tree listing | 6 of 10 |
| Sessions parsing `package.json` from the shell | 9 of 10 |
| Markdown documents under `docs/` | 61 (56 tracked, 5 in flight), 17 directories, 14,619 tracked lines |
| Documents over 300 lines | 22, of which 3 have a summary or contents block |
| Largest single read | 52,909 chars (`docs/research/ci-cd-workflow-improvements.md`) |
| Subagent briefs in one orchestrated session | 27, 97,207 chars total (avg 3,600); 25 restated worktree paths |
| Ephemeral orientation file | `/tmp/hay2010-104-notes/ORIENTATION.md`, 6,648 bytes |
| `gh` cache failures | 6 across the repository's sessions, 2 in the pull-request repair session |

Sessions cited: `062c70fa` (spec orchestration), `447404f0` (CI research), `e112102f` (Tesla research), `988d9f81` (pull-request repair), `3fccb5d0` (header work), `5dd0ad0b` (repository analysis).
