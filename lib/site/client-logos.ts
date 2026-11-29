/**
 * Logo client seam helper — the Accueil trust strip (#68/#69, ADR-0003).
 *
 * The band is not an editorial block of the homepage document: it is a small
 * operational collection the Administrateur manages on its own, so it is read
 * as seam data (like the domain set) and passed to `HomePage` as a prop.
 *
 * `cache()` memoizes the read for one React render pass only (issue #43): the
 * page body and any other consumer in the same pass share a single seam read,
 * and nothing survives into another request. An empty array means no active
 * mark exists — the band is omitted, never placeholdered.
 */
import { cache } from "react"

import { getContentSource } from "@/lib/content"
import type { ClientLogo } from "@/lib/content/types"

/** Active Logos client in display order (`[]` in fixture mode): the band is omitted. */
export const getClientLogos = cache(
  async function getClientLogos(): Promise<readonly ClientLogo[]> {
    const source = await getContentSource()
    return source.getClientLogos()
  }
)
