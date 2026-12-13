/*
 * Deliberately invalid source added by the #117 ruleset probe.
 *
 * `npm run typecheck` must fail on this file, so `CI required` fails on the
 * probe pull request and the ruleset refuses the merge. Nothing imports it,
 * and the probe branch is deleted once the observation is recorded.
 */
export const rulesetProbe: number = "deliberately not a number"