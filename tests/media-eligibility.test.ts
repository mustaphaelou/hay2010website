/**
 * Pure Payload-row media-eligibility tests (ticket #211, parent spec #209).
 *
 * Covers the two seams owned by #211 without a database or server:
 * 1. `evaluatePayloadMediaRights` — normalises raw Payload `media` rows into
 *    seam `MediaRights`, delegates the visibility verdict to `mediaEligibility`,
 *    and projects unmet `cleared` requirements onto exact Payload save errors.
 * 2. `validateMediaRights`, `resolveMediaValue` and
 *    `enforcePublishedMediaRights` — consume that single evaluation and pass
 *    `disableErrors: true` when looking up an upload relation so a missing id
 *    reports `"Média introuvable."` instead of throwing an unhandled error.
 */
import { ValidationError, type PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import {
  evaluatePayloadMediaRights,
  type PayloadMediaRightsRow,
} from "../lib/payload/media-eligibility"
import {
  enforcePublishedMediaRights,
  resolveMediaValue,
  validateMediaRights,
} from "../lib/payload/media-rights"

const CLEARED_ROW: PayloadMediaRightsRow = {
  rightsBasis: "company-owned",
  rightsStatus: "cleared",
  rightsReference: "  HAY2010-OWN-001  ",
  peoplePresent: false,
  releaseStatus: "not-required",
  clientMarks: false,
  clientPermission: false,
  trademarkPermission: false,
}

const REFERENCE_MESSAGE =
  "Référence des droits requise : une image « cleared » doit porter la licence, l’autorisation ou la preuve de propriété."
const RELEASE_MESSAGE =
  "Personnes identifiables : l’autorisation de diffusion doit être enregistrée (« cleared ») avant de déclarer l’image utilisable."
const CLIENT_MARKS_MESSAGE =
  "Marques client : l’autorisation du client et celle du titulaire de la marque sont toutes deux requises."

describe("evaluatePayloadMediaRights", () => {
  it("normalises a cleared company-owned row with trimmed rightsReference", () => {
    const result = evaluatePayloadMediaRights(CLEARED_ROW)

    expect(result.rights).toEqual({
      status: "cleared",
      basis: "company-owned",
      permissionReference: "HAY2010-OWN-001",
      peoplePresent: false,
      releaseStatus: "not-required",
      clientMarks: false,
      clientPermission: false,
      trademarkPermission: false,
    })
    expect(result.eligibility).toEqual({ eligible: true, expiresAt: null })
    expect(result.saveProblems).toEqual([])
  })

  it.each([
    ["client-supplied", "authorised"],
    ["licensed", "licensed"],
    ["company-owned", "company-owned"],
    ["unknown", "unknown"],
    ["purchased", "unknown"],
    ["invalid", "unknown"],
    [null, "unknown"],
    [undefined, "unknown"],
    [42, "unknown"],
  ] as const)("maps rightsBasis %j to %s", (raw, expected) => {
    const result = evaluatePayloadMediaRights({ ...CLEARED_ROW, rightsBasis: raw })
    expect(result.rights.basis).toBe(expected)
  })

  it.each([
    ["cleared", "cleared"],
    ["pending", "pending"],
    ["revoked", "revoked"],
    ["invalid", "pending"],
    [null, "pending"],
    [undefined, "pending"],
    [1, "pending"],
  ] as const)("maps rightsStatus %j to %s", (raw, expected) => {
    const result = evaluatePayloadMediaRights({ ...CLEARED_ROW, rightsStatus: raw })
    expect(result.rights.status).toBe(expected)
  })

  it.each([
    ["  LIC-2026-01  ", "LIC-2026-01"],
    ["", undefined],
    ["   \t\n  ", undefined],
    [null, undefined],
    [undefined, undefined],
    [12345, undefined],
    [{ ref: "LIC" }, undefined],
  ] as const)("normalises rightsReference %j to %j", (raw, expected) => {
    const result = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      rightsReference: raw,
    })
    expect(result.rights.permissionReference).toBe(expected)
  })

  it.each([
    ["cleared", "cleared"],
    ["pending", "pending"],
    ["not-required", "not-required"],
    ["invalid-status", "not-required"],
    [null, "not-required"],
    [undefined, "not-required"],
    [true, "not-required"],
  ] as const)("normalises releaseStatus %j to %s", (raw, expected) => {
    const result = evaluatePayloadMediaRights({ ...CLEARED_ROW, releaseStatus: raw })
    expect(result.rights.releaseStatus).toBe(expected)
  })

  it("coerces boolean fields with strict equality (rejects truthy non-booleans)", () => {
    const result = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      peoplePresent: "true",
      clientMarks: 1,
      clientPermission: "true",
      trademarkPermission: 1,
    })

    expect(result.rights.peoplePresent).toBe(false)
    expect(result.rights.clientMarks).toBe(false)
    expect(result.rights.clientPermission).toBe(false)
    expect(result.rights.trademarkPermission).toBe(false)
    expect(result.eligibility).toEqual({ eligible: true, expiresAt: null })
    expect(result.saveProblems).toEqual([])
  })

  it("does not emit saveProblems for pending or revoked records even when evidence is missing", () => {
    for (const status of ["pending", "revoked", "invalid", null]) {
      const result = evaluatePayloadMediaRights({
        rightsStatus: status,
        rightsReference: "   ",
        peoplePresent: true,
        releaseStatus: "pending",
        clientMarks: true,
        clientPermission: false,
        trademarkPermission: false,
      })

      expect(result.eligibility.eligible).toBe(false)
      expect(result.saveProblems).toEqual([])
    }
  })

  it("maps each unmet cleared requirement to its exact field path and French message", () => {
    const missingRef = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      rightsReference: "   ",
    })
    expect(missingRef.eligibility.eligible).toBe(false)
    expect(missingRef.saveProblems).toEqual([
      { field: "rightsReference", message: REFERENCE_MESSAGE },
    ])

    const missingRelease = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      peoplePresent: true,
      releaseStatus: "pending",
    })
    expect(missingRelease.eligibility.eligible).toBe(false)
    expect(missingRelease.saveProblems).toEqual([
      { field: "releaseStatus", message: RELEASE_MESSAGE },
    ])

    const missingTrademark = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      clientMarks: true,
      clientPermission: true,
      trademarkPermission: false,
    })
    expect(missingTrademark.eligibility.eligible).toBe(false)
    expect(missingTrademark.saveProblems).toEqual([
      { field: "clientPermission", message: CLIENT_MARKS_MESSAGE },
    ])

    const missingClient = evaluatePayloadMediaRights({
      ...CLEARED_ROW,
      clientMarks: true,
      clientPermission: false,
      trademarkPermission: true,
    })
    expect(missingClient.eligibility.eligible).toBe(false)
    expect(missingClient.saveProblems).toEqual([
      { field: "clientPermission", message: CLIENT_MARKS_MESSAGE },
    ])

    const allMissing = evaluatePayloadMediaRights({
      rightsBasis: "unknown",
      rightsStatus: "cleared",
      rightsReference: "",
      peoplePresent: true,
      releaseStatus: "not-required",
      clientMarks: true,
      clientPermission: "true",
      trademarkPermission: 1,
    })
    expect(allMissing.eligibility.eligible).toBe(false)
    expect(allMissing.saveProblems).toEqual([
      { field: "rightsReference", message: REFERENCE_MESSAGE },
      { field: "releaseStatus", message: RELEASE_MESSAGE },
      { field: "clientPermission", message: CLIENT_MARKS_MESSAGE },
    ])
  })

  it("allows a cleared row when peoplePresent and clientMarks both have complete evidence", () => {
    const result = evaluatePayloadMediaRights({
      rightsBasis: "client-supplied",
      rightsStatus: "cleared",
      rightsReference: "AUTH-CLIENT-2026",
      peoplePresent: true,
      releaseStatus: "cleared",
      clientMarks: true,
      clientPermission: true,
      trademarkPermission: true,
    })

    expect(result.rights.basis).toBe("authorised")
    expect(result.eligibility).toEqual({ eligible: true, expiresAt: null })
    expect(result.saveProblems).toEqual([])
  })
})

function makeFakeReq(findByID: ReturnType<typeof vi.fn>): PayloadRequest {
  return {
    payload: { findByID },
  } as unknown as PayloadRequest
}

describe("resolveMediaValue", () => {
  it("passes disableErrors: true to findByID and returns null for a missing id", async () => {
    const findByID = vi.fn().mockResolvedValue(null)
    const req = makeFakeReq(findByID)

    const result = await resolveMediaValue(999, req)

    expect(result).toBeNull()
    expect(findByID).toHaveBeenCalledTimes(1)
    expect(findByID).toHaveBeenCalledWith({
      collection: "media",
      id: 999,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
  })

  it("normalises undefined from findByID to null", async () => {
    const findByID = vi.fn().mockResolvedValue(undefined)
    const req = makeFakeReq(findByID)

    const result = await resolveMediaValue("missing-id", req)

    expect(result).toBeNull()
    expect(findByID).toHaveBeenCalledWith({
      collection: "media",
      id: "missing-id",
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
  })

  it("returns populated media rows directly and dereferences id-only objects", async () => {
    const findByID = vi.fn().mockResolvedValue(CLEARED_ROW)
    const req = makeFakeReq(findByID)

    expect(await resolveMediaValue(CLEARED_ROW, req)).toBe(CLEARED_ROW)
    expect(findByID).not.toHaveBeenCalled()

    expect(await resolveMediaValue({ id: 7 }, req)).toBe(CLEARED_ROW)
    expect(findByID).toHaveBeenCalledWith({
      collection: "media",
      id: 7,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
  })
})

describe("validateMediaRights", () => {
  const runHook = (
    data: Record<string, unknown>,
    originalDoc?: Record<string, unknown>
  ) =>
    validateMediaRights({
      data,
      originalDoc,
    } as Parameters<typeof validateMediaRights>[0])

  it("allows saving a pending or revoked record without evidence", () => {
    expect(runHook({ rightsStatus: "pending", rightsReference: "  " })).toEqual({
      rightsStatus: "pending",
      rightsReference: "  ",
    })
    expect(runHook({ rightsStatus: "revoked", rightsReference: "" })).toEqual({
      rightsStatus: "revoked",
      rightsReference: "",
    })
  })

  it("throws ValidationError with exact field paths and French messages for incoherent cleared updates", () => {
    let caught: unknown
    try {
      runHook(
        { rightsStatus: "cleared", rightsReference: "   " },
        { peoplePresent: true, releaseStatus: "pending", clientMarks: true }
      )
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ValidationError)
    const errors = (caught as ValidationError).data.errors
    expect(errors).toEqual([
      { path: "rightsReference", message: REFERENCE_MESSAGE },
      { path: "releaseStatus", message: RELEASE_MESSAGE },
      { path: "clientPermission", message: CLIENT_MARKS_MESSAGE },
    ])
  })

  it("allows saving a cleared record merged with complete evidence from originalDoc", () => {
    const data = { rightsStatus: "cleared" }
    expect(runHook(data, { rightsReference: "REF-2026-09" })).toBe(data)
  })
})

describe("enforcePublishedMediaRights", () => {
  const UNCLEARED_MESSAGE =
    "Image sans droits enregistrés : la publication est bloquée tant que sa permission n’est pas « cleared »."

  it("throws 'Média introuvable.' on the upload field when the media id is missing", async () => {
    const findByID = vi.fn().mockResolvedValue(null)
    const req = makeFakeReq(findByID)

    let caught: unknown
    try {
      await enforcePublishedMediaRights({
        data: { _status: "published", cover: 404 },
        originalDoc: {},
        req,
        uploadFields: ["cover"],
      })
    } catch (error) {
      caught = error
    }

    expect(findByID).toHaveBeenCalledWith({
      collection: "media",
      id: 404,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    expect(caught).toBeInstanceOf(ValidationError)
    expect((caught as ValidationError).data.errors).toEqual([
      { path: "cover", message: "Média introuvable." },
    ])
  })

  it("throws the uncleared-rights error for a cleared media with blank rightsReference", async () => {
    const findByID = vi.fn().mockResolvedValue({
      ...CLEARED_ROW,
      rightsReference: "   ",
    })
    const req = makeFakeReq(findByID)

    let caught: unknown
    try {
      await enforcePublishedMediaRights({
        data: { _status: "published" },
        originalDoc: { gallery: [{ image: 12 }] },
        req,
        uploadFields: ["gallery.*.image"],
      })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ValidationError)
    expect((caught as ValidationError).data.errors).toEqual([
      { path: "gallery.*.image", message: UNCLEARED_MESSAGE },
    ])
  })

  it("allows publishing when the referenced media is cleared and evidenced", async () => {
    const findByID = vi.fn().mockResolvedValue(CLEARED_ROW)
    const req = makeFakeReq(findByID)

    await expect(
      enforcePublishedMediaRights({
        data: { _status: "published" },
        originalDoc: { cover: 5 },
        req,
        uploadFields: ["cover"],
      })
    ).resolves.toBeUndefined()
  })
})
