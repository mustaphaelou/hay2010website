import { NextRequest } from "next/server"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { proxy } from "../proxy"

const ENV_KEYS = ["CONTENT_SOURCE", "CONTENT_SCENARIO"] as const
let savedEnv: Record<string, string | undefined> = {}

beforeAll(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
  process.env.CONTENT_SOURCE = "inconnu"
})

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe("proxy Publication rules fail-closed (#205)", () => {
  it("answers the retired /blog/ URL with 410 when policy resolution throws RuntimeConfigError", async () => {
    const response = await proxy(new NextRequest("https://hay2010.ma/blog/"))
    expect(response.status).toBe(410)
  })

  it("does not crash routing when policy resolution throws RuntimeConfigError", async () => {
    const response = await proxy(new NextRequest("https://hay2010.ma/contact"))
    expect(response.status).not.toBe(500)
  })

  it("still closes an unknown Domaine route before policy resolution fails", async () => {
    const response = await proxy(
      new NextRequest("https://hay2010.ma/domaines-activite/inconnu")
    )
    expect(response.status).not.toBe(500)
    expect(response.headers.get("x-middleware-rewrite")).toContain("/_not-found")
  })
})
