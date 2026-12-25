/**
 * Site-module listing wrappers after the Publication reader cutover (#207).
 *
 * These tests use the real fixture source (no module mock on the content seam)
 * through the public site-module functions. They prove the Carrières wrapper
 * still preserves fixture order, explicit closing dates and public fields, and
 * that the Actualités listing reads through the Publication reader alone.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { getOpenJobs } from "../lib/site/careers"
import { getPublishedActualites } from "../lib/site/actualites"

const ENV_KEYS = [
  "CONTENT_SOURCE",
  "CONTENT_SCENARIO",
  "DATABASE_URL",
  "PAYLOAD_SECRET",
  "BETTER_AUTH_SECRET",
  "NEXT_PUBLIC_SERVER_URL",
] as const

let savedEnv: Record<string, string | undefined> = {}

beforeAll(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
  process.env.CONTENT_SOURCE = "fixture"
  process.env.CONTENT_SCENARIO = "p1-recrutement"
})

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe("Carrières listing wrapper (#207)", () => {
  it("delegates getOpenJobs to the reader, preserving fixture order and public fields", async () => {
    const openings = await getOpenJobs(new Date("2026-12-15T12:00:00.000Z"))

    expect(openings.map((opening) => opening.slug)).toEqual([
      "electricien-hta-bt",
      "chef-de-chantier-eclairage-public",
    ])
    expect(openings[0]).toMatchObject({
      slug: "electricien-hta-bt",
      title: "Électricien HTA-BT",
      contractType: "CDI",
      location: "Rabat",
      department: "Réseaux électriques",
      experience: "2 ans d’expérience",
      postedAt: "2026-11-02",
    })
    expect(openings[1]).toMatchObject({
      slug: "chef-de-chantier-eclairage-public",
      title: "Chef de chantier éclairage public",
      contractType: "CDI",
      location: "Rabat",
      department: "Éclairage public",
      experience: "5 ans d’expérience",
      postedAt: "2026-11-10",
    })
    for (const opening of openings) {
      expect("hasPublishedRevision" in opening).toBe(false)
      expect("openingStatus" in opening).toBe(false)
    }
  })

  it("evaluates the closing date with explicit asOf and the current clock by default", async () => {
    const early = await getOpenJobs(new Date("2026-01-15T12:00:00.000Z"))
    expect(early.map((opening) => opening.slug)).toEqual([
      "electricien-hta-bt",
      "chef-de-chantier-eclairage-public",
      "technicien-cfo-cfa",
    ])
    expect(early[2]?.closingAt).toBe("2026-02-28")

    const atEndOfClosingDay = await getOpenJobs(
      new Date("2026-02-28T23:59:59.000Z")
    )
    expect(atEndOfClosingDay.map((opening) => opening.slug)).toContain(
      "technicien-cfo-cfa"
    )

    const afterClosing = await getOpenJobs(
      new Date("2026-03-01T00:00:00.000Z")
    )
    expect(afterClosing.map((opening) => opening.slug)).not.toContain(
      "technicien-cfo-cfa"
    )

    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date("2026-12-15T12:00:00.000Z"))
      const current = await getOpenJobs()
      expect(current.map((opening) => opening.slug)).toEqual([
        "electricien-hta-bt",
        "chef-de-chantier-eclairage-public",
      ])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("Actualités listing wrapper (#207)", () => {
  it("returns no Actualité through the closed fixture family gate", async () => {
    expect(await getPublishedActualites()).toEqual([])
  })
})
