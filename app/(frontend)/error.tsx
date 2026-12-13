"use client"

import { ErrorContent } from "@/components/site/error-content"

/**
 * Error boundary of the site route group (#110).
 *
 * It wraps every page and nested segment inside `app/(frontend)/layout.tsx`,
 * which keeps its `<html>`, fonts, header and footer: only the page area is
 * replaced by the shared, internals-free error body. The `error` value is
 * intentionally not accepted as a prop — the body never reads a message, stack,
 * digest or request data.
 */
export default function FrontendError({
  retry,
}: {
  readonly retry: () => void
}) {
  return <ErrorContent retry={retry} />
}
