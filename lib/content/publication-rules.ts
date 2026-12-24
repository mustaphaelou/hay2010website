/**
 * Synchronous, database-free Publication rules seam (#203/#205).
 *
 * The request proxy and the route gate ask this seam for a rules-only
 * Publication decision. It takes no `ContentSource`, so database access or CMS
 * client initialisation from routing code is impossible by type; the active
 * policy set resolves synchronously through the content seam entry point, and
 * its `RuntimeConfigError` propagates so the proxy can fail closed explicitly.
 *
 * Unknown or malformed subject references return the uniform
 * `{ status: "unknown" }` outcome without throwing.
 */
import { getPublicationPolicySet } from "@/lib/content"

import {
  evaluatePublication,
  type PublicationDecision,
} from "./publication-decision"
import type { PublicationPolicySet } from "./publication-policies"
import { semanticSubjectFor, type PublicationSubjectRef } from "./publication-subject"

export type { PublicationSubjectRef } from "./publication-subject"

/** Rules-only Publication evaluation: synchronous and state-free. */
export interface PublicationRules {
  checkRules(
    subject: PublicationSubjectRef
  ): PublicationDecision | { readonly status: "unknown" }
}

/**
 * Build a rules seam from an explicit policy set. Never reads a clock, the
 * environment or content state; the pure evaluator owns the rules verdict.
 */
export function createPublicationRules(
  policySet: PublicationPolicySet
): PublicationRules {
  return {
    checkRules(subject: PublicationSubjectRef) {
      const semantic = semanticSubjectFor(subject)
      if (!semantic) return { status: "unknown" }
      const policy = policySet[semantic.family]
      if (!policy) return { status: "unknown" }
      return evaluatePublication({ subject: semantic, policy })
    },
  }
}

/**
 * Rules seam bound to the active policy set (production, or the fixture
 * adapter's test-only scenario policy set). Resolves the runtime configuration
 * synchronously so `RuntimeConfigError` reaches the proxy's try/catch.
 */
export function getPublicationRules(): PublicationRules {
  return createPublicationRules(getPublicationPolicySet())
}
