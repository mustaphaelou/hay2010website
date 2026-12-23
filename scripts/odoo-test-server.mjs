#!/usr/bin/env node
/**
 * Loopback Odoo 19+/20 JSON-2 test server for the Espace client Odoo adapter
 * (#185, ADR-0011).
 *
 * Test-only, in-memory and bound to 127.0.0.1. It speaks the narrow JSON-2
 * surface the adapter uses (`hay2010.dossier`, `hay2010.document`,
 * `ir.attachment` — `search_read` and `read`) and validates the bearer key,
 * `X-Odoo-Database` header, JSON content type and `User-Agent` the settled
 * contract requires. It is never imported by the application.
 *
 * Deterministic seed (deliberately not the fixture provider corpus):
 *   FIX-ORG-A            dossier 101 (project, shared + unshared + revoked docs),
 *                        103 (quote), 102 (request, zero shared documents)
 *   FIX-ORG-B            dossier 201 (quote) with one shared document
 *   FIX-ORG-EMPTY        zero dossiers
 *   FIX-ORG-UNAVAILABLE  every dossier search answers HTTP 500
 *   document ids 9001..9005 / 9101, attachment ids 7001..7005 / 7101
 *
 * `/__test/*` is the assertions' window (health, request log, response queue,
 * corrupted attachment, misreported dossier id); it is not part of the Odoo
 * API contract.
 */
import { createServer } from "node:http"
import { fileURLToPath } from "node:url"
import path from "node:path"

import {
  NOTE_101,
  NOTE_102,
  PDF_101,
  PLAN_101,
  PROPOSAL_201,
  REVOKED_101,
} from "./odoo-test-fixtures.mjs"

const UNAVAILABLE_ORG = "FIX-ORG-UNAVAILABLE"

/** @param {string} name @param {string} content */
function attachment(name, content) {
  return {
    id: 0,
    name,
    content: Buffer.from(content, "utf8"),
    datas: Buffer.from(content, "utf8").toString("base64"),
  }
}

/** Build the deterministic corpus. Sizes come from the real byte content. */
function seed() {
  const contents = {
    7001: attachment("cahier-des-charges-prj-101.pdf", PDF_101),
    7002: attachment("planning-intervention-prj-101.txt", PLAN_101),
    7003: attachment("note-interne-non-partagee-odoo.txt", NOTE_101),
    7004: attachment("ancien-bordereau-retire-odoo.pdf", REVOKED_101),
    7005: attachment("note-interne-demande-102.txt", NOTE_102),
    7101: attachment("proposition-dev-201-beta.txt", PROPOSAL_201),
  }
  for (const [id, record] of Object.entries(contents)) record.id = Number(id)

  const sizeOf = (id) => contents[id].content.length
  const attachments = Object.values(contents)

  // Deliberately inserted out of chronological order: the adapter must sort.
  const dossiers = [
    {
      id: 102,
      organisation_ref: "FIX-ORG-A",
      kind: "request",
      reference: "ODOO-DEM-102",
      title: "Demande Odoo - Étude de l’éclairage extérieur",
      status_code: "received",
      status_label: "Demande reçue",
      summary:
        "Demande d’étude transmise dans Odoo pour l’éclairage des zones extérieures.",
      details: [
        { label: "Site", value: "Zone logistique — Rabat" },
        { label: "Nature", value: "Demande d’étude" },
      ],
      write_date: "2026-12-08 09:15:00",
    },
    {
      id: 103,
      organisation_ref: "FIX-ORG-A",
      kind: "quote",
      reference: "ODOO-DEV-103",
      title: "Devis Odoo - Maintenance préventive des groupes de froid",
      status_code: "under_review",
      status_label: "En cours d’étude",
      summary:
        "Proposition tarifaire Odoo pour la maintenance préventive annuelle des équipements de froid.",
      details: [
        { label: "Site", value: "Siège administratif — Rabat" },
        { label: "Validité", value: "Communiquée dans Odoo" },
      ],
      write_date: "2026-12-14 16:45:00",
    },
    {
      id: 101,
      organisation_ref: "FIX-ORG-A",
      kind: "project",
      reference: "ODOO-PRJ-101",
      title: "Projet Odoo - Renforcement de la distribution basse tension",
      status_code: "in_progress",
      status_label: "En cours d’exécution",
      summary:
        "Projet Odoo de réorganisation des tableaux divisionnaires du Bâtiment Nord.",
      details: [
        { label: "Site", value: "Bâtiment Nord — Rabat" },
        { label: "Lot", value: "Électricité & réseaux" },
        { label: "Suivi", value: "Consultation seule" },
      ],
      write_date: "2026-12-18 14:30:00",
    },
    {
      id: 201,
      organisation_ref: "FIX-ORG-B",
      kind: "quote",
      reference: "ODOO-DEV-201",
      title: "Devis Odoo - Centrale de traitement d’air",
      status_code: "sent",
      status_label: "Transmis",
      summary:
        "Devis Odoo réservé exclusivement à l’organisation FIX-ORG-B.",
      details: [
        { label: "Site", value: "Atelier Bêta — Témara" },
        { label: "Référent", value: "Karim Idrissi" },
      ],
      write_date: "2026-12-16 10:20:00",
    },
  ]

  const documents = [
    {
      id: 9001,
      dossier_id: 101,
      shared: true,
      revoked_at: false,
      filename: "cahier-des-charges-prj-101.pdf",
      media_type: "application/pdf",
      size_bytes: sizeOf(7001),
      shared_at: "2026-12-18 15:10:00",
      attachment_id: 7001,
    },
    {
      id: 9002,
      dossier_id: 101,
      shared: true,
      revoked_at: false,
      filename: "planning-intervention-prj-101.txt",
      media_type: "text/plain; charset=utf-8",
      size_bytes: sizeOf(7002),
      shared_at: "2026-12-17 11:00:00",
      attachment_id: 7002,
    },
    {
      id: 9003,
      dossier_id: 101,
      shared: false,
      revoked_at: false,
      filename: "note-interne-non-partagee-odoo.txt",
      media_type: "text/plain; charset=utf-8",
      size_bytes: sizeOf(7003),
      shared_at: "2026-12-18 14:25:00",
      attachment_id: 7003,
    },
    {
      id: 9004,
      dossier_id: 101,
      shared: true,
      revoked_at: "2026-12-18 16:00:00",
      filename: "ancien-bordereau-retire-odoo.pdf",
      media_type: "application/pdf",
      size_bytes: sizeOf(7004),
      shared_at: "2026-12-12 09:00:00",
      attachment_id: 7004,
    },
    {
      id: 9005,
      dossier_id: 102,
      shared: false,
      revoked_at: false,
      filename: "note-interne-demande-102.txt",
      media_type: "text/plain; charset=utf-8",
      size_bytes: sizeOf(7005),
      shared_at: "2026-12-08 09:30:00",
      attachment_id: 7005,
    },
    {
      id: 9101,
      dossier_id: 201,
      shared: true,
      revoked_at: false,
      filename: "proposition-dev-201-beta.txt",
      media_type: "text/plain; charset=utf-8",
      size_bytes: sizeOf(7101),
      shared_at: "2026-12-16 10:15:00",
      attachment_id: 7101,
    },
  ]

  return { dossiers, documents, attachments }
}

/** Read a request body to a Buffer. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", (chunk) => chunks.push(chunk))
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  })
  res.end(payload)
}

function sendOdooError(res, status, name, message) {
  sendJson(res, status, { name, message, arguments: [], context: {} })
}

const MODEL_NAMES = new Set([
  "hay2010.dossier",
  "hay2010.document",
  "ir.attachment",
])

/** Serialise a stored record to the JSON-2 `search_read`/`read` shape. */
function serializeRecord(modelName, record, fields, models) {
  const requested = fields ?? Object.keys(record)
  const out = { id: record.id }
  for (const field of requested) {
    if (field === "id" || !(field in record)) continue
    let value = record[field]
    if (
      modelName === "hay2010.document" &&
      field === "dossier_id" &&
      typeof value === "number"
    ) {
      const dossier = models["hay2010.dossier"].find((item) => item.id === value)
      value = [value, dossier?.reference ?? ""]
    }
    if (
      modelName === "hay2010.document" &&
      field === "attachment_id" &&
      typeof value === "number"
    ) {
      const attachment = models["ir.attachment"].find((item) => item.id === value)
      value = [value, attachment?.name ?? ""]
    }
    out[field] = value
  }
  return out
}

/**
 * Evaluate the small AND-domain subset the adapter uses. Unsupported domain
 * shapes are rejected loudly so a drifted query cannot silently match all rows.
 */
function matchesCondition(record, condition) {
  if (!Array.isArray(condition) || condition.length !== 3) {
    throw new Error("unsupported domain condition")
  }
  const [field, operator, expected] = condition
  if (typeof field !== "string") throw new Error("unsupported domain field")
  const actual = record[field]
  if (operator === "=") {
    if (expected === false) {
      return actual === false || actual === null || actual === undefined
    }
    return actual === expected
  }
  if (operator === "in") {
    return Array.isArray(expected) && expected.includes(actual)
  }
  throw new Error("unsupported domain operator")
}

function matchesDomain(record, domain) {
  return domain.every((condition) => matchesCondition(record, condition))
}

function sortRecords(records, order) {
  if (typeof order !== "string" || order.trim() === "") return [...records]
  const specs = order
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [field, direction] = part.split(/\s+/)
      return { field, sign: direction === "desc" ? -1 : 1 }
    })
  return [...records].sort((left, right) => {
    for (const { field, sign } of specs) {
      const a = left[field]
      const b = right[field]
      if (a === b) continue
      if (a === undefined || a === null) return 1
      if (b === undefined || b === null) return -1
      return a < b ? -sign : sign
    }
    return 0
  })
}

function domainTouchesUnavailableOrg(domain) {
  return domain.some(
    (condition) =>
      Array.isArray(condition) &&
      condition[0] === "organisation_ref" &&
      condition[2] === UNAVAILABLE_ORG
  )
}

/**
 * Start the loopback loopback JSON-2 Odoo test server.
 *
 * @param {{ host?: string, port?: number, apiKey?: string, database?: string }} [options]
 * @returns {Promise<{ url: string, port: number, apiKey: string, database: string, reset: () => void, close: () => Promise<void> }>}
 */
export async function startOdooTestServer(options = {}) {
  const host = options.host ?? "127.0.0.1"
  if (host !== "127.0.0.1" && host !== "::1") {
    throw new Error("the Odoo test server must bind loopback only")
  }
  const port = options.port ?? 0
  const apiKey = options.apiKey ?? "odoo-test-api-key"
  const database = options.database ?? "odoo_test"

  const { dossiers, documents, attachments } = seed()
  const models = {
    "hay2010.dossier": dossiers,
    "hay2010.document": documents,
    "ir.attachment": attachments,
  }

  /** @type {Array<{ model: string, method: string, body: unknown }>} */
  let requestLog = []
  /** @type {Array<{ status?: number, raw?: string, json?: unknown }>} */
  let queuedResponses = []
  let corruptNextAttachment = false
  let misreportNextDossierId = false

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${host}`)
      const pathname = url.pathname

      // ── Test control surface (not Odoo) ────────────────────────────────
      if (pathname === "/__test/health" && req.method === "GET") {
        sendJson(res, 200, { ok: true })
        return
      }
      if (pathname === "/__test/requests" && req.method === "GET") {
        sendJson(res, 200, { requests: requestLog })
        return
      }
      if (pathname === "/__test/reset" && req.method === "POST") {
        requestLog = []
        queuedResponses = []
        corruptNextAttachment = false
        misreportNextDossierId = false
        res.writeHead(204)
        res.end()
        return
      }
      if (pathname === "/__test/fail-next" && req.method === "POST") {
        const count = Math.max(1, Number(url.searchParams.get("count") ?? "1"))
        for (let i = 0; i < count; i += 1) {
          queuedResponses.push({ status: 500 })
        }
        res.writeHead(204)
        res.end()
        return
      }
      if (pathname === "/__test/enqueue-response" && req.method === "POST") {
        let parsed
        try {
          parsed = JSON.parse((await readBody(req)).toString("utf8") || "null")
        } catch {
          sendJson(res, 400, { error: "invalid JSON body" })
          return
        }
        if (typeof parsed !== "object" || parsed === null) {
          sendJson(res, 400, { error: "an object body is required" })
          return
        }
        queuedResponses.push(parsed)
        res.writeHead(204)
        res.end()
        return
      }
      if (
        pathname === "/__test/corrupt-next-attachment" &&
        req.method === "POST"
      ) {
        corruptNextAttachment = true
        res.writeHead(204)
        res.end()
        return
      }
      if (
        pathname === "/__test/misreport-next-dossier-id" &&
        req.method === "POST"
      ) {
        misreportNextDossierId = true
        res.writeHead(204)
        res.end()
        return
      }

      // ── JSON-2 surface ────────────────────────────────────────────────
      const match = /^\/json\/2\/([^/]+)\/([^/]+)$/.exec(pathname)
      if (!match) {
        sendOdooError(res, 404, "odoo.http.NotFound", "unknown route")
        return
      }
      const modelName = decodeURIComponent(match[1])
      const method = decodeURIComponent(match[2])
      if (req.method !== "POST") {
        sendOdooError(res, 405, "odoo.http.MethodNotAllowed", "POST only")
        return
      }

      const authorization = String(req.headers["authorization"] ?? "")
      const bearerPrefix = "bearer "
      const prefix = authorization.slice(0, bearerPrefix.length).toLowerCase()
      const providedKey =
        prefix === bearerPrefix
          ? authorization.slice(bearerPrefix.length)
          : undefined
      if (!providedKey || providedKey !== apiKey) {
        sendOdooError(res, 401, "odoo.exceptions.AccessError", "invalid bearer key")
        return
      }
      if (req.headers["x-odoo-database"] !== database) {
        sendOdooError(res, 401, "odoo.exceptions.AccessError", "invalid database")
        return
      }
      if (
        !String(req.headers["content-type"] ?? "")
          .toLowerCase()
          .startsWith("application/json")
      ) {
        sendOdooError(res, 400, "odoo.http.BadRequest", "JSON content type required")
        return
      }
      if (req.headers["user-agent"] !== "HAY2010-Website") {
        sendOdooError(res, 400, "odoo.http.BadRequest", "unexpected User-Agent")
        return
      }

      let body
      try {
        body = JSON.parse((await readBody(req)).toString("utf8") || "{}")
      } catch {
        sendOdooError(res, 400, "odoo.http.BadRequest", "invalid JSON body")
        return
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        sendOdooError(res, 400, "odoo.http.BadRequest", "a JSON object is required")
        return
      }

      requestLog.push({ model: modelName, method, body })

      const queued = queuedResponses.shift()
      if (queued) {
        if (typeof queued.status === "number" && queued.status !== 200) {
          sendOdooError(
            res,
            queued.status,
            "odoo.exceptions.UserError",
            "injected failure"
          )
          return
        }
        if (typeof queued.raw === "string") {
          res.writeHead(200, { "Content-Type": "application/json" })
          res.end(queued.raw)
          return
        }
        sendJson(res, 200, queued.json ?? null)
        return
      }

      if (!MODEL_NAMES.has(modelName) || !models[modelName]) {
        sendOdooError(res, 404, "odoo.http.NotFound", "unknown model")
        return
      }
      if (method !== "search_read" && method !== "read") {
        sendOdooError(res, 404, "odoo.http.NotFound", "unknown method")
        return
      }

      const records = models[modelName]

      if (method === "search_read") {
        const domain = body.domain ?? []
        if (!Array.isArray(domain)) {
          sendOdooError(res, 400, "odoo.http.BadRequest", "domain must be a list")
          return
        }
        if (
          modelName === "hay2010.dossier" &&
          domainTouchesUnavailableOrg(domain)
        ) {
          sendOdooError(
            res,
            500,
            "odoo.exceptions.UserError",
            "simulated upstream failure"
          )
          return
        }
        let filtered
        try {
          filtered = records.filter((record) => matchesDomain(record, domain))
        } catch {
          sendOdooError(res, 400, "odoo.http.BadRequest", "invalid request")
          return
        }
        const ordered = sortRecords(filtered, body.order)
        const offset = Number.isInteger(body.offset) ? body.offset : 0
        const limit = Number.isInteger(body.limit) ? body.limit : undefined
        const sliced = ordered.slice(offset, limit ? offset + limit : undefined)
        const serialized = sliced.map((record) =>
          serializeRecord(modelName, record, body.fields, models)
        )
        if (misreportNextDossierId && modelName === "hay2010.dossier") {
          misreportNextDossierId = false
          for (const row of serialized) {
            row.id = Number(row.id) + 1000
          }
        }
        sendJson(res, 200, serialized)
        return
      }

      // read(ids, fields): Odoo raises MissingError for an unknown id.
      if (!Array.isArray(body.ids)) {
        sendOdooError(res, 400, "odoo.http.BadRequest", "ids must be a list")
        return
      }
      const selected = []
      for (const id of body.ids) {
        const record = records.find((item) => item.id === id)
        if (!record) {
          sendOdooError(res, 404, "odoo.exceptions.MissingError", "record not found")
          return
        }
        selected.push(record)
      }
      const serialized = selected.map((record) =>
        serializeRecord(modelName, record, body.fields, models)
      )
      if (
        corruptNextAttachment &&
        modelName === "ir.attachment" &&
        method === "read"
      ) {
        corruptNextAttachment = false
        const first = serialized[0]
        if (first && typeof first.datas === "string") {
          const original = Buffer.from(first.datas, "base64")
          first.datas = original.subarray(1).toString("base64")
        }
      }
      sendJson(res, 200, serialized)
    } catch {
      sendOdooError(
        res,
        500,
        "odoo.exceptions.UserError",
        "internal test server error"
      )
    }
  })

  await new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, host, resolve)
  })

  const address = server.address()
  const actualPort = typeof address === "object" && address ? address.port : port

  return {
    url: `http://${host}:${actualPort}`,
    port: actualPort,
    apiKey,
    database,
    reset: () => {
      requestLog = []
      queuedResponses = []
      corruptNextAttachment = false
      misreportNextDossierId = false
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  }
}

/**
 * Standalone mode: `node scripts/odoo-test-server.mjs`.
 *
 * `scripts/test-http.mjs` runs this as a separate process: its `spawnSync` of
 * the Vitest suite blocks its event loop, so an in-process server would stop
 * answering while the HTTP suite runs.
 */
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const server = await startOdooTestServer({
    host: process.env.ODOO_TEST_HOST ?? "127.0.0.1",
    port: Number(process.env.ODOO_TEST_PORT ?? "0"),
    apiKey: process.env.ODOO_TEST_API_KEY ?? "odoo-test-api-key",
    database: process.env.ODOO_TEST_DATABASE ?? "odoo_test",
  })
  console.log(`[odoo-test] listening on ${server.url}`)

  const shutdown = async () => {
    await server.close()
    process.exit(0)
  }
  process.on("SIGTERM", shutdown)
  process.on("SIGINT", shutdown)
}
