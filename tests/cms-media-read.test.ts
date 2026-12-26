/**
 * CMS media read seam (spec #209, ticket #212).
 *
 * Database-free verification of `createCmsContentSource(payload).getMedia(id)`:
 * - rejects non-numeric and non-positive IDs before calling Payload;
 * - passes `disableErrors: true` so a missing row returns `null`;
 * - delegates rights mapping and visibility to `evaluatePayloadMediaRights`, so
 *   a blank `rightsReference` or invalid `releaseStatus` never leaves the seam;
 * - normalises valid cleared rows (including same-origin URLs and trimmed
 *   `rightsReference`);
 * - propagates database read failures unchanged (ADR-0008), never as `null`.
 */
import type { Payload } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createCmsContentSource } from "@/lib/content/providers/cms"

const SERVER_URL = "http://localhost:3112"

class MediaReadFailure extends Error {
  override name = "MediaReadFailure"
}

const clearedRow = (overrides: Record<string, unknown> = {}) => ({
  id: 42,
  alt: "Poste HTA-BT équipé à Rabat",
  caption: "  Intervention de maintenance  ",
  credit: "  Service communication HAY2010  ",
  width: 1920,
  height: 1080,
  url: `${SERVER_URL}/api/media/file/poste-hta.jpg`,
  sizes: {
    hero: {
      url: `${SERVER_URL}/api/media/file/poste-hta-1920.jpg`,
    },
  },
  rightsStatus: "cleared",
  rightsBasis: "client-supplied",
  rightsReference: "  AUTH-CLIENT-2026-07  ",
  peoplePresent: false,
  releaseStatus: "not-required",
  clientMarks: false,
  clientPermission: false,
  trademarkPermission: false,
  ...overrides,
})

function buildSource(findByID: ReturnType<typeof vi.fn>) {
  return createCmsContentSource({ findByID } as unknown as Payload)
}

describe("CMS media read (createCmsContentSource.getMedia)", () => {
  let savedServerUrl: string | undefined
  let savedContentSource: string | undefined

  beforeEach(() => {
    savedServerUrl = process.env.NEXT_PUBLIC_SERVER_URL
    savedContentSource = process.env.CONTENT_SOURCE
    process.env.NEXT_PUBLIC_SERVER_URL = SERVER_URL
    delete process.env.CONTENT_SOURCE
  })

  afterEach(() => {
    if (savedServerUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SERVER_URL
    } else {
      process.env.NEXT_PUBLIC_SERVER_URL = savedServerUrl
    }
    if (savedContentSource === undefined) {
      delete process.env.CONTENT_SOURCE
    } else {
      process.env.CONTENT_SOURCE = savedContentSource
    }
    vi.restoreAllMocks()
  })

  it.each(["abc", "", "1.5", "0", "-1"])(
    "returns null without calling findByID for invalid id %j",
    async (id) => {
      const findByID = vi.fn()
      const source = buildSource(findByID)

      expect(await source.getMedia(id)).toBeNull()
      expect(findByID).not.toHaveBeenCalled()
    }
  )

  it("queries with disableErrors: true and returns null when the row is missing", async () => {
    const findByID = vi.fn().mockResolvedValue(null)
    const source = buildSource(findByID)

    expect(await source.getMedia("42")).toBeNull()
    expect(findByID).toHaveBeenCalledTimes(1)
    expect(findByID).toHaveBeenCalledWith({
      collection: "media",
      id: 42,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
    })
  })

  it.each(["", "   "])(
    "returns null for a cleared row with blank rightsReference %j",
    async (rightsReference) => {
      const findByID = vi.fn().mockResolvedValue(clearedRow({ rightsReference }))
      const source = buildSource(findByID)

      expect(await source.getMedia("42")).toBeNull()
    }
  )

  it("returns null for a cleared row with peoplePresent: true and an invalid releaseStatus", async () => {
    const findByID = vi.fn().mockResolvedValue(
      clearedRow({
        peoplePresent: true,
        releaseStatus: "approved-by-email",
      })
    )
    const source = buildSource(findByID)

    expect(await source.getMedia("42")).toBeNull()
  })

  it("returns a normalised MediaRecord for a valid cleared row", async () => {
    const findByID = vi.fn().mockResolvedValue(clearedRow())
    const source = buildSource(findByID)

    expect(await source.getMedia("42")).toEqual({
      id: "42",
      src: "/api/media/file/poste-hta.jpg",
      srcLarge: "/api/media/file/poste-hta-1920.jpg",
      alt: "Poste HTA-BT équipé à Rabat",
      caption: "Intervention de maintenance",
      credit: "Service communication HAY2010",
      width: 1920,
      height: 1080,
      rights: {
        status: "cleared",
        basis: "authorised",
        permissionReference: "AUTH-CLIENT-2026-07",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
        clientPermission: false,
        trademarkPermission: false,
      },
    })
  })

  it("propagates a thrown database read error unchanged instead of returning null", async () => {
    const failure = new MediaReadFailure("connection reset")
    const findByID = vi.fn().mockRejectedValue(failure)
    const source = buildSource(findByID)

    await expect(source.getMedia("42")).rejects.toBe(failure)
  })
})
