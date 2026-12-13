/**
 * One JSON line per handled server failure (#110).
 *
 * The line is an observability record, never an error report: route, status and
 * error class are the only fields that leave the process. The thrown value is
 * narrowed to its class name — its message and stack are never read, because a
 * server error frequently carries a request body, a query string, a cookie, an
 * email address or a token.
 *
 * `formatRequestErrorLogLine` builds the JSON from a fixed whitelist instead of
 * spreading the event, so a future caller cannot add a field to the line by
 * passing one. `writeRequestErrorLogLine` performs exactly one `write`, which
 * keeps one handled failure to one line even when stderr is interleaved with
 * the framework's own output.
 *
 * The sink is injected so the seam stays testable without spying on a module:
 * production passes `process.stderr` (the default), tests capture a stream.
 */

/** The only fields a request-error line may carry. */
export interface RequestErrorLogEvent {
  readonly route: string
  readonly status: 500
  readonly errorClass: string
}

/** The minimum stream surface the logger needs (process.stderr and fakes). */
export interface ErrorLogSink {
  write(chunk: string): unknown
}

/** A route path is a diagnostic label; cap it so a pathological value cannot flood. */
const MAX_ROUTE_LENGTH = 200

/**
 * A class name is a diagnostic label, not free-form error text. Restricting the
 * alphabet to identifier-like characters keeps a thrown value from smuggling a
 * message (or a newline) into the field through a crafted `name`.
 */
const CLASS_NAME = /^[A-Za-z_$][\w$.-]{0,79}$/u

function safeRoute(route: string): string {
  const trimmed = typeof route === "string" ? route.trim() : ""
  return trimmed.length > 0
    ? trimmed.slice(0, MAX_ROUTE_LENGTH)
    : "(unknown route)"
}

function safeErrorClass(error: unknown): string {
  const name =
    error instanceof Error && typeof error.name === "string" ? error.name : ""
  return CLASS_NAME.test(name) ? name : "UnknownError"
}

/** The whitelisted event for a failure; the only place the error is inspected. */
export function requestErrorEvent(
  error: unknown,
  route: string
): RequestErrorLogEvent {
  return {
    route: safeRoute(route),
    status: 500,
    errorClass: safeErrorClass(error),
  }
}

/** The exact line for an event, including its terminating newline. */
export function formatRequestErrorLogLine(event: RequestErrorLogEvent): string {
  // Rebuild the object in a fixed order: never spread `event`, so an added
  // caller field cannot become a logged field.
  return `${JSON.stringify({
    route: event.route,
    status: 500,
    errorClass: event.errorClass,
  })}\n`
}

/** Write one line for an already-structured event. */
export function writeRequestErrorLogLine(
  event: RequestErrorLogEvent,
  sink: ErrorLogSink
): void {
  sink.write(formatRequestErrorLogLine(event))
}

/**
 * Log one handled server failure. `route` is the matched route path reported by
 * Next's `onRequestError` (for example `/a-propos`) — never `request.path`,
 * which may carry a query string, an email address or a token.
 */
export function logRequestError(
  error: unknown,
  route: string,
  sink: ErrorLogSink = process.stderr
): void {
  writeRequestErrorLogLine(requestErrorEvent(error, route), sink)
}
