/**
 * Authenticated, read-only server-side download endpoint for a **Document partagé**
 * (#184, ADR-0011).
 *
 * The Espace client access module resolves the runtime gate and Organisation-bound
 * source on every request:
 * 1. Disabled portal → 404; anonymous Contact client → 401.
 * 2. Safe identifier validation happens inside the module before any read;
 *    malformed identifiers answer 404.
 * 3. Organisation-scoped, sharing-flagged lookup:
 *    - `not-found` (missing, unshared, revoked or foreign) → 404 without leaking existence.
 *    - unavailable/configuration error → 503 safe JSON error (no fixture fallback).
 *    - found → stream bytes directly with `attachment`, `nosniff`, `no-store` and `noindex`.
 */
import {
  buildContentDispositionHeader,
  safeDownloadMediaType,
} from "@/lib/client-portal"
import { getEspaceClientAccess } from "@/lib/client-portal/access"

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
  const access = await getEspaceClientAccess(request.headers)
  if (access.status === "disabled") {
    return jsonError("Document introuvable.", 404)
  }
  if (access.status === "anonymous") {
    return jsonError("Authentification requise.", 401)
  }

  const { id, docId } = await params

  try {
    const result = await access.portal.openSharedDocument(id, docId)
    if (result.status === "not-found") {
      return jsonError("Document introuvable.", 404)
    }
    if (result.status === "unavailable") {
      return jsonError(
        "Le service de téléchargement est temporairement indisponible.",
        503
      )
    }
    const download = result.value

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
  } catch {
    return jsonError("Impossible de récupérer le document demandé.", 500)
  }
}
