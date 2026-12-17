import { describe, expect, it } from "vitest"

import siteFixture from "../content/fixtures/site"
import type { CaseStudyDocument } from "../lib/content/types"
import { selectRelatedCaseStudies } from "../lib/site/domaines"
import {
  isOngoingCaseStudy,
  selectCompletedCaseStudies,
  selectOngoingCaseStudies,
  selectProjectBodySections,
} from "../lib/site/projects"

/**
 * The public case-study selection seam (#156/#162).
 *
 * `CaseStudyDocument.status` is optional: absent means a completed Réalisation,
 * exactly as before #162. An `ongoing` record is a Chantier en cours: it never
 * mixes into the completed tile grid or the featured selection, and the
 * conditional band order is newest first (publishedAt descending) with a
 * deterministic slug tie-break — never `featured`, which is the completed
 * homepage order. The related-Réalisations filter lives here too: it keeps
 * completed records of one Domaine, in seam order, capped at three.
 */

function project(
  slug: string,
  overrides: Partial<CaseStudyDocument> = {}
): CaseStudyDocument {
  return {
    slug,
    title: `Projet ${slug}`,
    service: "Service",
    location: "Rabat",
    year: 2026,
    scope: "Scope",
    ...overrides,
  }
}

describe("case-study status selection seam (#156/#162)", () => {
  it("treats an absent status as completed and only ongoing as a Chantier en cours", () => {
    expect(isOngoingCaseStudy(project("absent"))).toBe(false)
    expect(isOngoingCaseStudy(project("livre", { status: "completed" }))).toBe(
      false
    )
    expect(isOngoingCaseStudy(project("chantier", { status: "ongoing" }))).toBe(
      true
    )
  })

  it("keeps only completed Réalisations for the completed grids, in their original seam order", () => {
    const projects = [
      project("a", { status: "completed" }),
      project("b", { status: "ongoing" }),
      project("c"),
      project("d", { status: "ongoing" }),
      project("e", { status: "completed" }),
    ]
    expect(selectCompletedCaseStudies(projects).map((item) => item.slug)).toEqual([
      "a",
      "c",
      "e",
    ])
  })

  it("selects ongoing Chantiers en cours newest first, with a deterministic tie-break and an optional cap", () => {
    const projects = [
      project("old", { status: "ongoing", publishedAt: "2026-01-01" }),
      project("tie-b", { status: "ongoing", publishedAt: "2026-06-01" }),
      project("completed", { publishedAt: "2026-12-31" }),
      project("newest", { status: "ongoing", publishedAt: "2026-11-01" }),
      project("tie-a", { status: "ongoing", publishedAt: "2026-06-01" }),
      project("undated", { status: "ongoing" }),
    ]

    // `featured` is irrelevant to the ongoing order: the band is newest first.
    expect(
      selectOngoingCaseStudies(projects).map((item) => item.slug)
    ).toEqual(["newest", "tie-a", "tie-b", "old", "undated"])
    expect(
      selectOngoingCaseStudies(projects, 2).map((item) => item.slug),
      "the homepage caps the band at two, newest first"
    ).toEqual(["newest", "tie-a"])
    expect(selectOngoingCaseStudies(projects, 0)).toEqual([])
    expect(selectOngoingCaseStudies(projects, -1)).toEqual([])
  })
  it("omits the Résultats body of an ongoing Chantier en cours even when the record carries text", () => {
    const ongoing = project("chantier", {
      status: "ongoing",
      body: {
        challenge: "Contexte du chantier.",
        solution: "Solution du chantier.",
        results: "Résultat synthétique qui ne doit jamais s’afficher.",
      },
    })
    expect(
      selectProjectBodySections(ongoing).map((section) => section.key)
    ).toEqual(["challenge", "solution"])
    expect(
      selectProjectBodySections(ongoing).map((section) => section.text)
    ).not.toContain("Résultat synthétique qui ne doit jamais s’afficher.")

    // Missing sections stay omitted for any record.
    expect(
      selectProjectBodySections(
        project("chantier-sans-solution", {
          status: "ongoing",
          body: { challenge: "Contexte seul." },
        })
      )
    ).toEqual([{ key: "challenge", text: "Contexte seul." }])
    expect(selectProjectBodySections(project("vide"))).toEqual([])

    // A completed Réalisation keeps its verified Résultat.
    expect(
      selectProjectBodySections(
        project("livre", {
          status: "completed",
          body: {
            challenge: "Contexte.",
            solution: "Solution.",
            results: "Résultat vérifié.",
          },
        })
      ).map((section) => section.key)
    ).toEqual(["challenge", "solution", "results"])
  })
})

describe("domaine related Réalisations — selection seam", () => {
  const caseStudy = (
    slug: string,
    domains?: readonly string[],
    status?: CaseStudyDocument["status"]
  ): CaseStudyDocument => ({
    slug,
    title: slug,
    service: "Service",
    domains,
    location: "Rabat",
    year: 2024,
    scope: "Scope",
    ...(status ? { status } : {}),
  })

  it("keeps only the records of this Domaine, in seam order, capped at three", () => {
    const projects = [
      caseStudy("a", ["eclairage-public"]),
      caseStudy("b", ["installations-electriques"]),
      caseStudy("c", ["eclairage-public"]),
      caseStudy("d", ["eclairage-public", "installations-electriques"]),
      caseStudy("e", ["eclairage-public"]),
      caseStudy("f"),
    ]

    expect(
      selectRelatedCaseStudies(projects, "eclairage-public").map(
        (project) => project.slug
      ),
      "the first three matches of the Domaine, in seam order — no more"
    ).toEqual(["a", "c", "d"])
    expect(
      selectRelatedCaseStudies(projects, "installations-electriques").map(
        (project) => project.slug
      )
    ).toEqual(["b", "d"])
    expect(
      selectRelatedCaseStudies(projects, "inconnu"),
      "no Domaine match → the caller omits the band"
    ).toEqual([])
  })

  it("excludes an ongoing Chantier en cours from related Réalisations (#156/#162)", () => {
    // Only a completed Réalisation is related proof; an en-cours record of the
    // same Domaine never enters the band, and never displaces a completed one.
    const projects = [
      caseStudy("completed-a", ["eclairage-public"]),
      caseStudy("ongoing-b", ["eclairage-public"], "ongoing"),
      caseStudy("completed-c", ["eclairage-public"], "completed"),
      caseStudy("ongoing-d", ["installations-electriques"], "ongoing"),
    ]

    expect(
      selectRelatedCaseStudies(projects, "eclairage-public").map(
        (project) => project.slug
      ),
      "ongoing records are filtered before the at-most-three cap"
    ).toEqual(["completed-a", "completed-c"])
    expect(
      selectRelatedCaseStudies(projects, "installations-electriques"),
      "an ongoing-only Domaine has no related Réalisation"
    ).toEqual([])
  })
})

/**
 * The fixture corpus really carries the three #162 states: completed records
 * stay status-absent (completed) and the synthetic ongoing records carry no
 * client name, result or testimonial, with distinct publication dates.
 */
describe("ongoing fixture corpus (#156/#162)", () => {
  const ongoing = siteFixture.projects.filter(
    (project) => project.status === "ongoing"
  )

  it("marks three synthetic ongoing Chantiers en cours with distinct dates and no client, result or testimonial claim", () => {
    expect(ongoing.length).toBeGreaterThanOrEqual(3)
    for (const project of ongoing) {
      expect(project.clientName, "no client name on an ongoing fixture").toBeUndefined()
      expect(project.body?.results, "no result on an ongoing fixture").toBeUndefined()
    }
    expect(
      new Set(ongoing.map((project) => project.publishedAt)).size,
      "distinct publishedAt dates drive the newest-first order"
    ).toBe(ongoing.length)
    expect(
      ongoing.some((project) => project.expectedCompletion !== undefined),
      "one ongoing fixture carries the optional evidenced completion year"
    ).toBe(true)

    for (const project of siteFixture.projects.filter(
      (candidate) => candidate.status !== "ongoing"
    )) {
      expect(project.status, "completed fixtures rely on absent = completed").toBeUndefined()
    }
  })
})
