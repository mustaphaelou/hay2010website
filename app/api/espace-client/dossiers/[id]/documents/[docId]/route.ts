/**
 * Authenticated, read-only server-side download endpoint for a **Document partagé**
 * (#184, ADR-0011).
 *
 * Re-checks on every request:
 * 1. Espace client runtime gate (`clientPortal.enabled`), else 404.
 * 2. Active authenticated client session (`getClientSession`), else 401.
 * 3. Safe identifier validation for both `id` and `docId`, else 404.
 * 4. Organisation-scoped, sharing-flagged source lookup (`openSharedDocument`):
 *    - `null` (missing, unshared, revoked or foreign) → 404 without leaking existence.
 *    - unavailable/configuration error → 503 safe JSON error (no fixture fallback).
 *    - found → stream bytes directly with `attachment`, `nosniff`, `no-store` and `noindex`.
 */
import { getClientSession } from "@/lib/auth/client-session"
import {
  buildContentDispositionHeader,
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
  getClientPortalSource,
  isSafePortalIdentifier,
  safeDownloadMediaType,
} from "@/lib/client-portal"
import { inspectRuntimeConfig } from "@/lib/runtime-config"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function basePrivateHeaders(): Headers {
  return new Headers({
    "Cache-Control": "no-store, private",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
  })
}

function jsonError(error: string, status: number): Response {
  const headers = basePrivateHeaders()
  headers.set("Content-Type", "application/json; charset=utf-8")
  return new Response(JSON.stringify({ error }), { status, headers })
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; docId: string }> }
): Promise<Response> {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    return jsonError("Document introuvable.", 404)
  }

  const session = await getClientSession(request.headers)
  if (!session) {
    return jsonError("Authentification requise.", 401)
  }

  const { id, docId } = await params
  if (!isSafePortalIdentifier(id) || !isSafePortalIdentifier(docId)) {
    return jsonError("Document introuvable.", 404)
  }

  try {
    const source = getClientPortalSource(inspection.config)
    const download = await source.openSharedDocument(
      session.organisationRef,
      id,
      docId
    )
    if (!download) {
      return jsonError("Document introuvable.", 404)
    }

    const headers = basePrivateHeaders()
    headers.set("Content-Type", safeDownloadMediaType(download.meta.mediaType))
    headers.set(
      "Content-Disposition",
      buildContentDispositionHeader(download.meta.filename)
    )
    if (
      Number.isInteger(download.meta.sizeBytes) &&
      download.meta.sizeBytes > 0
    ) {
      headers.set("Content-Length", String(download.meta.sizeBytes))
    }

    return new Response(download.stream, { status: 200, headers })
  } catch (error) {
    if (
      error instanceof ClientPortalUnavailableError ||
      error instanceof ClientPortalConfigurationError
    ) {
      return jsonError(
        "Le service de téléchargement est temporairement indisponible.",
        503
      )
    }
    return jsonError("Impossible de récupérer le document demandé.", 500)
  }
}
