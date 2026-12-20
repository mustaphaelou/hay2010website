/**
 * HTTP route handler backing `app/api/client-auth/[...all]/route.ts` (#182,
 * ADR-0011).
 *
 * Lives under `lib/auth/` (which is CMS-owned in `tests/architecture.test.ts`)
 * so the App Router route file contains zero direct `payload` imports.
 *
 * - Disabled / misconfigured portal (`!clientPortal.enabled`): answers `404`
 *   with no cookie and `no-store, private` + `noindex, nofollow`.
 * - Hermetic fixture mode (`CONTENT_SOURCE=fixture &&
 *   CLIENT_PORTAL_SOURCE=fixture`): delegates to `handleFixtureClientAuth`.
 * - Runtime CMS mode (`CONTENT_SOURCE=cms`): lazily loads Payload and forwards
 *   to the standalone client Better Auth instance.
 */
import { inspectRuntimeConfig, readRuntimeConfig } from "../runtime-config"
import { getOrCreateClientAuth } from "./client-config"
import { CLIENT_COOKIE_PREFIX } from "./client-policy"
import { handleFixtureClientAuth } from "./fixture-contacts"

function withPrivacyHeaders(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("Cache-Control", "no-store, private")
  headers.set("X-Robots-Tag", "noindex, nofollow")
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

function notFoundResponse(): Response {
  return new Response(JSON.stringify({ error: "Not found" }), {
    status: 404,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "X-Robots-Tag": "noindex, nofollow",
    },
  })
}

/**
 * Strip non-client cookies (including any staff `better-auth.*` cookie) before
 * handing the request to the client auth instance so cross-domain isolation
 * holds even inside the handler itself.
 */
function requestWithClientCookiesOnly(request: Request): Request {
  const cookieHeader = request.headers.get("cookie")
  if (!cookieHeader) return request
  const kept = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => {
      const name = part.split("=")[0]?.trim() ?? ""
      return (
        name.startsWith(`${CLIENT_COOKIE_PREFIX}.`) ||
        name.startsWith(`__Secure-${CLIENT_COOKIE_PREFIX}.`) ||
        name.startsWith(`__Host-${CLIENT_COOKIE_PREFIX}.`)
      )
    })
  const headers = new Headers(request.headers)
  if (kept.length > 0) {
    headers.set("cookie", kept.join("; "))
  } else {
    headers.delete("cookie")
  }
  return new Request(request.url, {
    method: request.method,
    headers,
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : request.body,
    // Required by Node/Undici when forwarding a ReadableStream body.
    duplex: "half",
  } as RequestInit)
}

async function handle(request: Request): Promise<Response> {
  const inspection = inspectRuntimeConfig()
  if (!inspection.clientPortal.enabled) {
    return notFoundResponse()
  }
  if (!inspection.ok) {
    return new Response(
      JSON.stringify({ error: "Client portal unavailable" }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store, private",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    )
  }

  const runtime = readRuntimeConfig()
  const sanitizedRequest = requestWithClientCookiesOnly(request)

  if (runtime.content.mode === "fixture") {
    return handleFixtureClientAuth(sanitizedRequest, runtime.clientAuthSecret)
  }

  const [{ getPayload }, configModule] = await Promise.all([
    import("payload"),
    import("@payload-config"),
  ])
  const payload = await getPayload({ config: configModule.default })
  const auth = getOrCreateClientAuth(payload, runtime)
  const response = await auth.handler(sanitizedRequest)
  return withPrivacyHeaders(response)
}

export async function GET(request: Request): Promise<Response> {
  return handle(request)
}

export async function POST(request: Request): Promise<Response> {
  return handle(request)
}
