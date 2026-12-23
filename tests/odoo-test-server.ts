/**
 * Test helper: spawn `scripts/odoo-test-server.mjs` on a free loopback port
 * and learn its URL from the startup line. The fake stays a separate process
 * (the HTTP orchestrator's sync Vitest run blocks its own event loop), exactly
 * like the CMS harness's S3 stand-in.
 */
import { spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../scripts/odoo-test-server.mjs"
)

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
  stop(): Promise<void>
}

const DEFAULT_API_KEY = "odoo-contract-test-api-key-3185-not-a-secret"
const DEFAULT_DATABASE = "hay2010_odoo_contract_test"

const STARTUP_TIMEOUT_MS = 15_000
const STOP_TIMEOUT_MS = 5_000

async function expectNoContent(response: Response, label: string): Promise<void> {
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
  const child: ChildProcess = spawn(process.execPath, [SCRIPT], {
    env: {
      ...process.env,
      ODOO_TEST_HOST: "127.0.0.1",
      ODOO_TEST_PORT: "0",
      ODOO_TEST_API_KEY: apiKey,
      ODOO_TEST_DATABASE: database,
    },
    stdio: ["ignore", "pipe", "pipe"],
  })

  let stdout = ""
  let stderr = ""
  child.stdout?.setEncoding("utf8")
  child.stderr?.setEncoding("utf8")
  child.stdout?.on("data", (chunk: string) => {
    stdout += chunk
  })
  child.stderr?.on("data", (chunk: string) => {
    stderr += chunk
  })

  const url = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `Odoo test server did not report a URL in ${STARTUP_TIMEOUT_MS}ms. stdout=${stdout} stderr=${stderr}`
        )
      )
    }, STARTUP_TIMEOUT_MS)

    const onStdout = () => {
      const match = /\[odoo-test\] listening on (http:\/\/\S+)/.exec(stdout)
      if (match) {
        clearTimeout(timer)
        child.stdout?.off("data", onStdout)
        resolve(match[1])
      }
    }
    child.stdout?.on("data", onStdout)
    child.once("exit", (code) => {
      clearTimeout(timer)
      reject(
        new Error(`Odoo test server exited with code ${code}: ${stderr || stdout}`)
      )
    })
    child.once("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })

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
      if (!response.ok) throw new Error(`request log failed: ${response.status}`)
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
    async stop() {
      if (child.exitCode !== null || child.signalCode !== null) return
      child.kill("SIGTERM")
      const stopped = await Promise.race([
        once(child, "exit").then(() => true),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), STOP_TIMEOUT_MS)
        ),
      ])
      if (!stopped && child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL")
        await once(child, "exit").catch(() => {})
      }
    },
  }
}
