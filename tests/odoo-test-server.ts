/**
 * Test helper: spawn `scripts/odoo-test-server.mjs` on a free loopback port
 * and learn its URL from the startup line. The fake stays a separate process
 * (the HTTP orchestrator's sync Vitest run blocks its own event loop), exactly
 * like the CMS harness's S3 stand-in.
 */
import { startOdooTestProcess } from "../scripts/odoo-test-process.mjs"

export interface OdooTestRequest {
  readonly model: string
  readonly method: string
  readonly body: Record<string, unknown>
}

export interface OdooTestServerHandle {
  readonly url: string
  readonly apiKey: string
  readonly database: string
  requests(): Promise<readonly OdooTestRequest[]>
  reset(): Promise<void>
  enqueueResponse(response: {
    status?: number
    raw?: string
    json?: unknown
  }): Promise<void>
  failNext(count?: number): Promise<void>
  corruptNextAttachment(): Promise<void>
  misreportNextDossierId(): Promise<void>
  stop(): Promise<void>
}

const DEFAULT_API_KEY = "odoo-contract-test-api-key-3185-not-a-secret"
const DEFAULT_DATABASE = "hay2010_odoo_contract_test"

async function expectNoContent(
  response: Response,
  label: string
): Promise<void> {
  if (!response.ok) {
    throw new Error(
      `Odoo test server control ${label} failed: ${response.status} ${await response.text()}`
    )
  }
  await response.body?.cancel()
}

export async function startOdooTestServer(
  options: { apiKey?: string; database?: string } = {}
): Promise<OdooTestServerHandle> {
  const apiKey = options.apiKey ?? DEFAULT_API_KEY
  const database = options.database ?? DEFAULT_DATABASE
  const { url, stop } = await startOdooTestProcess({ apiKey, database })

  const control = async (pathname: string, init?: RequestInit) => {
    const response = await fetch(`${url}${pathname}`, init)
    await expectNoContent(response, pathname)
  }

  return {
    url,
    apiKey,
    database,
    async requests() {
      const response = await fetch(`${url}/__test/requests`)
      if (!response.ok)
        throw new Error(`request log failed: ${response.status}`)
      const payload = (await response.json()) as {
        requests: OdooTestRequest[]
      }
      return payload.requests
    },
    async reset() {
      await control("/__test/reset", { method: "POST" })
    },
    async enqueueResponse(response) {
      await control("/__test/enqueue-response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(response),
      })
    },
    async failNext(count = 1) {
      await control(`/__test/fail-next?count=${count}`, { method: "POST" })
    },
    async corruptNextAttachment() {
      await control("/__test/corrupt-next-attachment", { method: "POST" })
    },
    async misreportNextDossierId() {
      await control("/__test/misreport-next-dossier-id", { method: "POST" })
    },
    async stop() {
      await stop()
    },
  }
}
