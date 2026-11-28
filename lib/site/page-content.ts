/**
 * Page-document lookup for page tickets — always through the content seam.
 *
 * A rubrique page reaches it through `lib/site/rubrique-page.ts` after the
 * gate; other page files reach it through `lib/site/page-context.ts` after
 * their own guard. It never touches a provider directly: `lib/content/index.ts`
 * remains the only door to content (docs/build/content-seam.md §1).
 */
import { cache } from "react"

import { getContentSource } from "@/lib/content"
import type { PageDocument, RubriqueKey } from "@/lib/content/types"

/**
 * The page document for a rubrique key, or `null` when none exists.
 *
 * `cache()` memoizes this read for one React render pass only: the page body
 * and the metadata pass share a single seam read. It is not a cross-request
 * cache — calls made outside a render pass (the build, the route gate) run
 * straight through, and a new render pass starts with an empty memo.
 */
export const getPageDocument = cache(async function getPageDocument(
  key: RubriqueKey
): Promise<PageDocument | null> {
  const source = await getContentSource()
  return source.getPage(key)
})
