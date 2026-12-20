/**
 * Strict identifier validation shared by `ClientPortalSource` adapters and
 * route handlers (#183, ADR-0011).
 *
 * Malformed, empty, encoded or path-traversal identifiers are rejected early
 * so callers always answer `404` without leaking existence or touching storage.
 */
const SAFE_PORTAL_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/

export function isSafePortalIdentifier(value: string): boolean {
  if (typeof value !== "string") return false
  if (!SAFE_PORTAL_ID.test(value)) return false
  if (value.includes("..")) return false
  return true
}
