/**
 * Server-side session resolver for the Espace client (#182, ADR-0011).
 *
 * Strictly isolated from the staff identity domain: reads ONLY cookies in the
 * `hay2010-client` namespace and never reads `better-auth.session_token`.
 */
import { headers as nextHeaders } from "next/headers"

import { inspectRuntimeConfig } from "../runtime-config"
import { extractOrganisationId, getOrCreateClientAuth } from "./client-config"
import {
  CLIENT_COOKIE_PREFIX,
  type ClientContactSession,
} from "./client-policy"
import { resolveFixtureClientSession } from "./fixture-contacts"

function clientCookiesOnly(incoming: Headers): Headers {
  const result = new Headers()
  const raw = incoming.get("cookie")
  if (!raw) return result
  const kept = raw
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
  if (kept.length > 0) {
    result.set("cookie", kept.join("; "))
  }
  return result
}

/**
 * Resolve the currently authenticated active **Contact client** and their
 * active **Organisation client**, or `null` when anonymous, disabled, revoked
 * or holding only a staff cookie.
 */
export async function getClientSession(
  requestHeaders?: Headers
): Promise<ClientContactSession | null> {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    return null
  }
  const runtime = inspection.config
  const incoming = requestHeaders ?? (await nextHeaders())
  const filtered = clientCookiesOnly(incoming)
  if (!filtered.get("cookie")) return null

  if (runtime.content.mode === "fixture") {
    const resolved = resolveFixtureClientSession(
      filtered,
      runtime.clientAuthSecret
    )
    return resolved?.session ?? null
  }

  try {
    const [{ getPayload }, configModule] = await Promise.all([
      import("payload"),
      import("@payload-config"),
    ])
    const payload = await getPayload({ config: configModule.default })
    const auth = getOrCreateClientAuth(payload, runtime)
    const sessionResult = await auth.api.getSession({ headers: filtered })
    const userId = sessionResult?.user?.id
    if (!userId) return null

    const contact = (await payload.findByID({
      collection: "client_users",
      id: userId,
      depth: 1,
      overrideAccess: true,
    })) as {
      id: number | string
      email?: string
      name?: string
      active?: boolean | null
      organisation?:
        | {
            id?: number | string
            externalRef?: string
            label?: string
            active?: boolean | null
          }
        | number
        | string
        | null
    } | null

    if (!contact || contact.active === false) return null
    const orgId = extractOrganisationId(contact.organisation)
    if (!orgId) return null

    const orgObj =
      contact.organisation && typeof contact.organisation === "object"
        ? contact.organisation
        : ((await payload.findByID({
            collection: "client_organizations",
            id: orgId,
            depth: 0,
            overrideAccess: true,
          })) as {
            id?: number | string
            externalRef?: string
            label?: string
            active?: boolean | null
          } | null)

    if (!orgObj || orgObj.active === false) return null
    if (!contact.email || !contact.name || !orgObj.label || !orgObj.externalRef) {
      return null
    }

    return {
      id: contact.id,
      email: contact.email,
      name: contact.name,
      organisationId: orgObj.id ?? orgId,
      organisationRef: orgObj.externalRef,
      organisationLabel: orgObj.label,
    }
  } catch {
    return null
  }
}
