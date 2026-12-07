/**
 * Homepage variant switch (portfolio prototype).
 *
 * `PORTFOLIO_HOMEPAGE=1` serves the project-led homepage and the project index
 * described in `docs/analysis/portfolio-homepage-spec.md`; without it the
 * approved institutional renderers stay in place, so the existing HTTP suite
 * keeps guarding the shipped trame until the owner approves the new one.
 *
 * This is a prototype switch, not a product flag: the implementation phase
 * removes it and deletes the legacy renderers once the composition is
 * confirmed. The value is read through the Runtime Config module — never from
 * the ambient environment directly — and at request time like every other
 * runtime value (#80), never frozen at module load.
 */
import { readRuntimeConfig } from "@/lib/runtime-config"

export function isPortfolioHomepageEnabled(): boolean {
  return readRuntimeConfig().portfolioHomepage
}
