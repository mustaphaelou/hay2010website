import type { Instrumentation } from "next"

import { logRequestError } from "@/lib/observability/request-error-log"

/**
 * Server-side observability hook (#110).
 *
 * Next calls `onRequestError` for a server error it captured while rendering a
 * page, handling a route or running an action. The hook writes one structured
 * JSON line to stderr through the whitelisting logger in
 * `lib/observability/request-error-log.ts`; it deliberately reads only the
 * matched route path Next reports (for example `/a-propos`), never
 * `request.path` (which carries the query string), the request headers or the
 * error message.
 *
 * The instrumentation file lives at the project root because the app has no
 * `app/layout.tsx`; it is server-only and adds no route or API surface.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  context
) => {
  logRequestError(error, context.routePath)
}
