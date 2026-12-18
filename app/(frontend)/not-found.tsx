import type { Metadata } from "next"

import { NotFoundContent } from "@/components/site/not-found-content"
import { NOT_FOUND_TITLE } from "@/lib/site/site"

/**
 * Not-found boundary of the site route group — rendered inside the normal
 * `(frontend)` layout when a page calls `notFound()` at render time, for
 * example a state-aware guard whose Publication decision is not public.
 * Unknown URLs and rules-only code-closed routes are served by
 * `app/global-not-found.tsx` instead (the `/_not-found` rewrite).
 */
export const metadata: Metadata = {
  title: `${NOT_FOUND_TITLE} — HAY2010`,
  robots: { index: false, follow: false },
}

export default function FrontendNotFound() {
  return <NotFoundContent />
}
