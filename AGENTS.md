<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Start here

- [docs/README.md](docs/README.md) — the index of every document.
- [verification.md](docs/build/verification.md) — the one test command and the merge gate.
- [worktrees.md](docs/agents/worktrees.md) — ticket worktrees, ports and the integration rule.
- [GLOSSARY.md](GLOSSARY.md) — the domain vocabulary.

Code map: `app/(frontend)` public routes · `app/(payload)` admin and API · `lib/content` content seam · `lib/payload` CMS wiring · `components/<domain>` · `tests/http` HTTP acceptance · `tests/architecture.test.ts` structural guards.

Active specs and tickets are GitHub issues; accepted specs live in `docs/spec/`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
