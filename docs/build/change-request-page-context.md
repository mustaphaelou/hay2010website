# Change request — deepen the page-context seam

This register proposes consolidating the per-page copy contract into
`lib/site/page-context.ts`. It covers **architectural refactors only**: it is not
a CDC deviation, so it would not have belonged in the retired CDC deviation
register (whose preamble limited itself to divergences the CDC speaks to).

Authority: `docs/build/content-seam.md` §1 (the single content seam) and
`docs/seo/seo-metadata.md` §3.5 (page copy and fallbacks). Every claim below is
a `path:line` reference into this repository, quoted so it can be re-checked.

Status: **shipped by #38 (PR #45).** CR-001, CR-002 and CR-003 were implemented
by the rubrique-page module; no row awaits a decision. The evidence below is
kept as the record of the friction the change resolved.

| ID | Rule / clause at stake | Change | Basis |
|---|---|---|---|
| CR-001 | SEO §3.5 "a published page cannot have an empty title or description" (`docs/seo/seo-metadata.md:185`); content-seam §1 "`PageDocument` / `DomainDocument` carry `title` and `description` for the page h1 and metadata" (`docs/build/content-seam.md:67-68`) | Make the copy contract a property of the seam read instead of a call-site assertion: the read that returns `{ model, seo }` also guarantees the copy its trame needs, and says so in the model's type. Delete the three `requireCopy` copies. | The guard is duplicated verbatim, differing only in the French page name in its error string: `app/(frontend)/page.tsx:33`, `app/(frontend)/a-propos/page.tsx:29`, `app/(frontend)/realisations/page.tsx:34`. Three sibling P1 pages enforce nothing at all: `app/(frontend)/contact/page.tsx:37`, `app/(frontend)/carrieres/page.tsx:63`, `app/(frontend)/domaines-activite/page.tsx:36` each only `notFound()` on a missing document. The same published-page rule is therefore applied to half the corpus, by hand. |
| CR-002 | The root cause of CR-001: `PageDocument.title` is optional while `DomainDocument.title` is required. | Decide whether a *published* `PageDocument` has a title by construction — either narrow the type at the seam, or introduce a distinct published form the page tree consumes. Keep the lenient form for the `getPage()` case the seam contract explicitly allows ("a document may exist while its gate is closed"). | `lib/content/types.ts:329` declares `readonly title?: string`; `lib/content/types.ts:343` declares `readonly title: string` on `DomainDocument`. The consequence is visible in `lib/site/page-context.ts:68`, where `domainPageSeo` reads `domain.title` with no guard because the type permits nothing else — while every `PageDocument` consumer must re-answer the same question. The optionality is deliberate (`types.ts:325-328`: "optional while a page only has its route; page tickets #22–#28 add it") and it is still load-bearing: every page document a page file actually reads now carries a `title` — accueil, a-propos, domaines-activite, realisations, contact, carrieres — but `description` is not universal. `/carrieres` has none in `content/fixtures/site.json`, because the page supplies the approved description from code (`lib/site/careers.ts:131-137`, `CAREERS_METADATA` at `:34-40`) and chooses it by gate state. A uniform "title and description required" guard therefore could not be reused there, which is exactly why the rule was copied per page instead of shared. (The two legal entries in the fixture carry neither field and are never read for copy: their pages render from `lib/legal/`.) |
| CR-003 | Content-seam §1 / `page-context.ts` stated purpose ("a page's model and its resolved metadata, read once") | Delete the five pass-through `*Context()` wrappers; `generateMetadata` and the page body call `getRubriquePageContext` directly. Keep `careersContext`. | Each wrapper holds one call and adds no decision: `app/(frontend)/domaines-activite/page.tsx:12`, `app/(frontend)/contact/page.tsx:24`, `app/(frontend)/realisations/page.tsx:54`, `app/(frontend)/a-propos/page.tsx:76`, `app/(frontend)/page.tsx:53`. Deletion test: remove them and the call sites lose one indirection — no complexity reappears, so they are pass-throughs, not modules. `careersContext` (`app/(frontend)/carrieres/page.tsx:38`) is the exception and earns its keep: it resolves the F-113 gate via `getCareersApplicationState()` and derives the description from that state. |

## The ambiguity CR-001 has to settle

`docs/seo/seo-metadata.md` §3.5 gives two rows that both apply to a page
document's `description`:

- `seo.description` → "The page default in §3.3" (`seo-metadata.md:183`);
- `Page copy` → "Build/test failure; a published page cannot have an empty title or description" (`seo-metadata.md:185`).

The code resolves this differently per page. `requireCopy` throws; the other
three pages let `resolvePageSeo` fall back to `PAGE_SEO[path].description`
(`lib/seo/metadata.ts:114-117`). Both behaviours are defensible, but the choice is
currently made six times, in six page files, implicitly. It should be made once,
where the fallback rules already live.

The corpus already contradicts a blanket rule, which is the practical reason the
guard could not simply be shared as written: `/carrieres` is a published P1 page
whose document has a `title` and **no** `description` (`content/fixtures/site.json`),
and its metadata description is chosen from the F-113 gate state. So "title and
description are required" is not true of the corpus — the requirement is
per-trame.

Note that `description` is never *strictly* needed on any of the three guarded
pages — `PAGE_SEO` has an entry for `/` (`lib/seo/pages.ts:37`), `/a-propos`
(`:43`) and `/realisations` (`:55`), so the head is never empty either way. What
the guard actually protects is the **h1**: `AProposIdentity title={page.title}`
(`app/(frontend)/a-propos/sections.tsx:35-41`) and `RealisationsPage`'s prop type
`page: PageDocument & { readonly title: string }`
(`components/realisations/realisations-page.tsx:516`). The homepage is the third
case and the only one where the title reaches the metadata: it passes
`phraseFromDocument: true` (`app/(frontend)/page.tsx:54`).

So the contract is not "title and description are required" — it is "a trame
that renders the document title requires it". That distinction is what CR-001
should encode, and what the three identical code comments currently overstate.

## Not in this change request

- No change to the `ContentBlock` union, the `ContentSource` interface, or
  either provider. CR-002 is the only row that may touch `lib/content/types.ts`,
  and only the `PageDocument` document header — never a block shape.
- No change to `resolvePageSeo`'s bounds, title pattern, or `PAGE_SEO` values.
- No change to gate semantics: `proxy.ts` rewriting and the
  `requirePublishedRubrique()` first-statement contract stay as documented in
  `docs/build/content-seam.md` §5.
- `careersContext` and the whole F-113 gate path stay untouched.

## Open questions to settle before implementation

1. **One function with an option, or two named functions?** A `copy` option keeps
   one interface; two names make the requirement legible at the call site. Not
   decided here on purpose — this register records the friction, not the
   interface.
2. **Where does the requirement live — the type or the read?** CR-002 can be
   satisfied either by narrowing `PageDocument` for published pages or by
   returning a narrowed model from the read. The first is cheaper and removes the
   question everywhere; the second preserves `getPage()`'s lenient contract
   without a second type.
3. **Does a declined candidate get an ADR?** If the answer to CR-002 is "keep the
   optional type, guard per page", that reason should be recorded so a future
   review does not re-open it.

## Exit criterion

All three rows left the table by shipping in #38 (PR #45): the copy rule lives
in `getPublishedRubriquePage()`, the published page returned by the module
narrows `PageDocument.title`, and the pass-through context wrappers were
deleted. The table below is left intact as the pre-change evidence record.

## How to re-check the evidence

```bash
grep -rn "requireCopy" --include=*.tsx app/
grep -rn "^async function .*Context(" --include=*.tsx app/
grep -n "readonly title" lib/content/types.ts
sed -n '178,190p' docs/seo/seo-metadata.md
```
