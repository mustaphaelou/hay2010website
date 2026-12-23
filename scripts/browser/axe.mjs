/**
 * axe-core audit. Violations fail. `color-contrast` incompletes are recorded
 * and reviewed. axe cannot judge text over a gradient or image, so it reports
 * the page chrome, hero copy and every FeatureCard as incomplete. The card
 * copy is covered by the pixel-sampled white-artwork probe (`contrast.mjs`);
 * that probe is the mechanical assertion for card contrast. A card descendant
 * that axe flags but the probe does not cover fails as an unreviewed card
 * node. Incompletes outside the cards are counted and sampled in the report
 * so they stay visible, but they predate this gate and are not asserted here.
 */
import fs from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const AXE_SOURCE = fs.readFileSync(
  require.resolve("axe-core/axe.min.js"),
  "utf8"
)

export async function runAxe(session) {
  const page = session.page
  await page.addScriptTag({ content: AXE_SOURCE })
  const raw = await page.evaluate(async () => {
    const result = await window.axe.run(document)
    return {
      violations: result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes.map((node) => ({
          target: node.target,
          failureSummary: node.failureSummary?.slice(0, 500) ?? null,
        })),
      })),
      incomplete: result.incomplete.map((rule) => ({
        id: rule.id,
        impact: rule.impact,
        help: rule.help,
        nodes: rule.nodes.map((node) => ({
          target: node.target,
          failureSummary: node.failureSummary?.slice(0, 500) ?? null,
        })),
      })),
      passes: result.passes.length,
      inapplicable: result.inapplicable.length,
    }
  })

  const colorContrast = raw.incomplete.find(
    (rule) => rule.id === "color-contrast"
  )
  const ccNodes = colorContrast?.nodes ?? []
  const flags = await page.evaluate((targets) => {
    const flatSelector = (target) =>
      target
        .map((part) =>
          Array.isArray(part) ? part.join(" ") : String(part)
        )
        .join(" ")
    return targets.map((target) => {
      const selector = flatSelector(target)
      try {
        const element = document.querySelector(selector)
        const card = element?.closest('[data-slot="feature-card"]') ?? null
        return {
          selector,
          insideCard: Boolean(card),
          coveredByContrastProbe: Boolean(
            element?.closest(
              '[data-slot="feature-card-eyebrow"], [data-slot="feature-card-title"], [data-slot="feature-card-description"], [data-slot="feature-card-actions"]'
            ) && card
          ),
        }
      } catch {
        return {
          selector,
          insideCard: false,
          coveredByContrastProbe: false,
        }
      }
    })
  }, ccNodes.map((node) => node.target))

  const findings = raw.violations.map((violation) => {
    const targets = violation.nodes
      .slice(0, 5)
      .map((node) => node.target.flat().join(" "))
      .join(", ")
    return `axe ${violation.id} (${violation.impact}): ${targets}`
  })
  for (const flag of flags.filter(
    (flag) => flag.insideCard && !flag.coveredByContrastProbe
  )) {
    findings.push(
      `axe color-contrast is incomplete on an unreviewed FeatureCard descendant: ${flag.selector}`
    )
  }
  const inside = flags.filter((flag) => flag.insideCard)
  const outside = flags.filter((flag) => !flag.insideCard)

  session.axeResult = {
    violations: raw.violations,
    incomplete: raw.incomplete,
    passes: raw.passes,
    inapplicable: raw.inapplicable,
    colorContrastReview: {
      incompleteNodes: ccNodes.length,
      insideFeatureCards: inside.length,
      coveredByContrastProbe: inside.filter((flag) => flag.coveredByContrastProbe)
        .length,
      unreviewedCardNodes: inside
        .filter((flag) => !flag.coveredByContrastProbe)
        .map((flag) => flag.selector),
      outsideFeatureCards: outside.length,
      outsideSample: outside.slice(0, 8).map((flag) => flag.selector),
    },
  }

  return {
    findings,
    summary: {
      violations: raw.violations.length,
      incompleteRules: raw.incomplete.map((rule) => rule.id),
      colorContrastIncomplete: ccNodes.length,
      colorContrastInsideCards: inside.length,
      colorContrastCoveredByProbe: inside.filter(
        (flag) => flag.coveredByContrastProbe
      ).length,
      colorContrastOutsideCards: outside.length,
      passes: raw.passes,
    },
  }
}
