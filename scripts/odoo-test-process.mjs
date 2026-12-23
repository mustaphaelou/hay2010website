/**
 * Spawn the loopback Odoo JSON-2 fake (`scripts/odoo-test-server.mjs`) as a
 * separate process and resolve its base URL from the startup line (#185).
 * Shared by `scripts/test-http.mjs` and `tests/odoo-test-server.ts` so the
 * harness and the contract tests use the same spawn/parse/timeout/stop logic.
 */
import { spawn } from "node:child_process"
import { once } from "node:events"
import { fileURLToPath } from "node:url"

const SCRIPT = fileURLToPath(new URL("./odoo-test-server.mjs", import.meta.url))
const DEFAULT_STARTUP_TIMEOUT_MS = 15_000
const DEFAULT_STOP_TIMEOUT_MS = 5_000
const LISTENING_LINE = /\[odoo-test\] listening on (http:\/\/\S+)/

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function stopChild(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, "exit").catch(() => {})
  child.kill("SIGTERM")
  const stopped = await Promise.race([
    exited.then(() => true),
    delay(timeoutMs).then(() => false),
  ])
  if (!stopped && child.exitCode === null && child.signalCode === null) {
    const killed = once(child, "exit").catch(() => {})
    child.kill("SIGKILL")
    await Promise.race([killed, delay(timeoutMs)])
  }
}

/**
 * Start the fake Odoo server on an ephemeral loopback port.
 *
 * @param {{ apiKey?: string, database?: string, timeoutMs?: number, stopTimeoutMs?: number }} [options]
 * @returns {Promise<{ url: string, stop: () => Promise<void> }>}
 */
export async function startOdooTestProcess(options = {}) {
  const apiKey = options.apiKey ?? "odoo-test-api-key"
  const database = options.database ?? "odoo_test"
  const timeoutMs = options.timeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS
  const stopTimeoutMs = options.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS
  const child = spawn(process.execPath, [SCRIPT], {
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
  child.stdout?.on("data", (chunk) => {
    stdout += chunk
  })
  child.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-20_000)
  })

  let url
  try {
    url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(
            `Odoo test server did not report a URL in ${timeoutMs}ms. stdout=${stdout} stderr=${stderr}`
          )
        )
      }, timeoutMs)

      const onStdout = () => {
        const match = LISTENING_LINE.exec(stdout)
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
          new Error(
            `Odoo test server exited with code ${code}: ${stderr || stdout}`
          )
        )
      })
      child.once("error", (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
  } catch (error) {
    await stopChild(child, stopTimeoutMs)
    throw error
  }

  return {
    url,
    stop: () => stopChild(child, stopTimeoutMs),
  }
}
