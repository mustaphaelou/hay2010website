# Change request — retire the superseded CDC and wayfinder records

This register records the documentation change of the 2026-12-05 session in the
two classes the build registers use: **decisions**, which change a treatment an
approved document names, and **repairs**, which restore consistency after that
change. Only CR-001 needs an acknowledgement; the repairs are listed so the
register is complete.

Authority: [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)
made the [Référentiel éditorial](../spec/referentiel-editorial.md) the single
structural baseline. Its consequences retained the superseded CDC comparison and
deviation register “with explicit supersession banners instead of being silently
deleted”. On 2026-12-05 the owner directed that the retired working records leave
the active tree. This register records that departure;
[ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md) remains the
historical decision record.

Status: **applied on the working tree, uncommitted**, against `main` @ `a50944a`.
Documentation-only: no application source, schema, migration, runtime
configuration or served surface changes.

Verification run on this tree:

- `vitest run tests/architecture.test.ts` → 50/50 pass, including the
  relative-link resolver over every active Markdown document;
- `tsc --noEmit` → clean;
- `eslint tests/architecture.test.ts tests/http/realisations.test.ts` → clean.

`npm test` (the HTTP suite) was not run: it asserts served behaviour, and this
change touches no rendered route.

---

## 1. Decision — acknowledgement wanted

| ID | Clause at stake | What changes | Basis and recommendation |
|---|---|---|---|
| CR-001 | ADR-0002, Consequences: the CDC comparison matrix and deviation register are “retained with explicit supersession banners instead of being silently deleted” | Remove the four retired layers listed below; keep ADR-0001 and the client’s CDC PDF | The CDC comparison and register carried a “historical record only — must not be implemented as written” banner; the wayfinder tree and the lamalifgroup teardown had been demoted by ADR-0001 and ADR-0002. Every search and every agent still read documents that no longer governed. ADR-0001 states the decision and its supersession in eleven lines; git history keeps the full text of everything removed. **Recommend keep the removal**; record the new retention policy as ADR-0005. |

### What leaves the active tree

| Path | Content | Why it is retired |
|---|---|---|
| `.scratch/hay2010-website/` | Wayfinder map, local GitHub-issue mirror and 15 resolved issue files | The page tree it records was superseded as IA by ADR-0001, then re-baselined by ADR-0002 and the Référentiel éditorial. GitHub keeps the issue history. |
| `docs/cdc/deviation-register.md` | DEV-001–DEV-006 register | Superseded 2026-11-28; the register preamble limited itself to CDC divergences, and the CDC baseline no longer governs. |
| `docs/spec/cahier-vs-spec.md` | 55-row cahier-des-charges comparison matrix | Superseded 2026-11-28; the Référentiel éditorial is the canonical structure. |
| `docs/research/lamalifgroup-architecture-style.md` | 294-line teardown of a WordPress site | ADR-0001 demoted it from IA reference to visual reference; the chosen brand direction lives in [brand-direction.md](../brand/brand-direction.md). |

Total: 20 tracked files, about 1,540 lines.

### What stays

- [ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md) — the retained
  historical decision record; its status line already names ADR-0002.
- `docs/spec/cahier-des-charges-site-web-2026-11-26.pdf` — the client’s original
  input, kept as provenance.
- Every live specification, evidence and handover document.

The decision departs from ADR-0002’s retention clause. ADR-0005 is the correct
home for the new policy (“deleted records live in git history; ADR-0001 is the
surviving decision record”); it is proposed and not yet written.

---

## 2. Repairs — applied, no sign-off needed

| ID | Defect after CR-001 | Evidence | Fix in this tree |
|---|---|---|---|
| CR-002 | The Référentiel still linked the removed comparison and register | `docs/spec/referentiel-editorial.md` §Vocabulaire and §11 Références | The prose now records the 2026-12-05 removal; the reference list points at ADR-0001 instead of the two deleted files. |
| CR-003 | Handover material promised the removed records were retained | `docs/handover/README.md`; `docs/handover/contenu-attendu.md` | Both now point at ADR-0001 and state that the CDC working records were removed. |
| CR-004 | Runbook step 7 required the structeur to sign the removed register | `docs/ops/runbook.md` §8 table | The obsolete step is removed and the remaining rows are renumbered 7–9. |
| CR-005 | The SEO doc named the deleted page tree as the route source | `docs/seo/seo-metadata.md` header and §12 Sources | Both now name the live [information architecture](../content/information-architecture.md). |
| CR-006 | The forms source list linked the removed register | `docs/forms/contact-careers-forms.md` §Sources | The link now points at ADR-0002; the DEV-003 identifier is dropped with the register. |
| CR-007 | Two change registers still named the removed path | `docs/build/change-request-homepage-css.md`; `docs/build/change-request-page-context.md` | Both say “the retired CDC deviation register” and keep their historical wording otherwise. |
| CR-008 | The architecture guard required the three retired files to exist | `tests/architecture.test.ts` §documentation integrity | Rewritten: ADR-0001 must keep its supersession marker and name ADR-0002; the two removed CDC files must stay absent. |
| CR-009 | The Réalisations suite comment cited the removed register | `tests/http/realisations.test.ts` header | The DEV-001 bullet is removed; the remaining sources already carry the credentials-led rule. |

---

## 3. Files in scope

**Deleted (20)**

| Path | Lines |
|---|---|
| `.scratch/hay2010-website/map.md`, `github-issues.md` | 96 |
| `.scratch/hay2010-website/issues/01-page-tree.md` … `15-public-launch.md` | 960 |
| `docs/cdc/deviation-register.md` | 20 |
| `docs/spec/cahier-vs-spec.md` | 170 |
| `docs/research/lamalifgroup-architecture-style.md` | 294 |

**Edited (10)**

| Path | Change |
|---|---|
| `docs/spec/referentiel-editorial.md` | Removal notice; references point at ADR-0001. |
| `docs/handover/README.md` | Historical reference points at ADR-0001. |
| `docs/handover/contenu-attendu.md` | Removal notice replaces the “retained” sentence. |
| `docs/ops/runbook.md` | Obsolete sign-off step removed; rows renumbered. |
| `docs/forms/contact-careers-forms.md` | Source list points at ADR-0002. |
| `docs/seo/seo-metadata.md` | Route source is the live information architecture. |
| `docs/build/change-request-homepage-css.md` | Prose refers to the retired register. |
| `docs/build/change-request-page-context.md` | Prose refers to the retired register. |
| `tests/http/realisations.test.ts` | Dead source bullet removed. |
| `tests/architecture.test.ts` | Guard asserts the new retention rule. |

Plus this register.

---

## 4. Reversibility and risk

- Everything removed is tracked. `git restore` or `git log -- <path>` recovers
  the full text until the change is committed; after that, history keeps it.
- The only content that now exists solely in git history is the DEV-001–DEV-006
  register. The decisions it mapped are still carried by live documents —
  [Réalisations strategy](../content/realisations-strategy.md),
  [Référentiel éditorial](../spec/referentiel-editorial.md),
  [content model](../content/content-model.md) and
  [forms](../forms/contact-careers-forms.md) — so no decision loses its
  authority; only the CDC-versus-decision mapping is archived.
- External readers are covered: the handover README, the expected-content
  checklist and the runbook no longer point at the removed files.
- CR-008 makes a silent return visible: re-adding either CDC file fails the
  architecture suite.

---

## 5. Related work from the session — not part of this change

- The architecture review produced nine deepening candidates and changed no
  repository file. Its report is a session artefact outside the repository.
- Candidate 01, “one gate rule for both adapters”, was selected and the grilling
  started; the five decisions remain open. No code, schema or test changed for
  it.
- ADR-0005 is offered, not written.

---

## 6. Open acknowledgement

1. **CR-001** — accept that the CDC working records leave the active tree, with
   ADR-0001 as the only retained historical decision record?
2. If yes — write **ADR-0005** to record the new retention policy, so a future
   architecture review does not propose re-adding the records?
