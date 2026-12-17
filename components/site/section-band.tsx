import type { ReactNode } from "react"

/**
 * Section band — the trame's band header grammar (trame §4, ADR-0007).
 *
 * One eyebrow in the existing uppercase label token, one claim, one proof
 * line, and at most one call to action. The claim is capped by line count:
 * three lines at 390 px and two from the `md` breakpoint (768 px), which is
 * two at 1440 px. The cap is a real `line-clamp`, not an editorial note.
 *
 * The component renders the header group, not the band surface: callers keep
 * their own `<section>`, tone background and shell padding in the order the
 * page composition decides. Copy always comes from the content source or the
 * code-owned trame labels; this primitive invents no claim.
 *
 * The claim measure is capped at `20ch` but never beyond the band's own width,
 * and its words may break anywhere: the trame §4 line cap and the no-horizontal-
 * overflow gate must hold for an unbreakable claim too (a 64 px display claim
 * at 390 px is wider than the viewport if only the `ch` cap applies; #156
 * "Responsive").
 */
const TONES = {
  light: {
    eyebrow: "text-copper",
    claim: "text-ink",
    proof: "text-body",
  },
  dark: {
    eyebrow: "text-orange",
    claim: "text-surface",
    proof: "text-surface/70",
  },
  accent: {
    eyebrow: "text-ink",
    claim: "text-ink",
    proof: "text-ink",
  },
} as const

export type SectionBandTone = keyof typeof TONES

const CLAIM_SIZES = {
  display: "text-display",
  title: "text-title",
  "title-sm": "text-title-sm",
} as const

export type SectionBandClaimSize = keyof typeof CLAIM_SIZES

export interface SectionBandProps {
  /** Id of the claim heading; the band's `<section aria-labelledby>` points at it. */
  readonly id: string
  /** The small uppercase trame label (existing `--text-label` token). */
  readonly eyebrow: string
  /** The one claim: a short heading, capped at two lines at 1440 px. */
  readonly claim: ReactNode
  /** The one proof line under the claim. */
  readonly proof?: ReactNode
  /** Optional single call to action — at most one. */
  readonly action?: ReactNode
  /** Heading level of the claim, matching the band's place in the outline. */
  readonly level?: 1 | 2 | 3
  /** Text tone of the band surface the header sits on. */
  readonly tone?: SectionBandTone
  /** Claim size: the shared display/title/title-sm token. */
  readonly size?: SectionBandClaimSize
  /** Start-aligned except the hero, per the trame composition rules. */
  readonly align?: "start" | "center"
  readonly className?: string
}

export function SectionBand({
  id,
  eyebrow,
  claim,
  proof,
  action,
  level = 2,
  tone = "light",
  size = "title",
  align = "start",
  className,
}: SectionBandProps) {
  const heading = `h${level}` as "h1" | "h2" | "h3"
  const Heading = heading
  const colors = TONES[tone]

  return (
    <div
      data-slot="section-band"
      data-tone={tone}
      className={`flex flex-col ${
        align === "center" ? "items-center text-center" : "items-start"
      } ${className ?? ""}`}
    >
      <p
        data-slot="section-band-eyebrow"
        className={`text-label uppercase tabular-nums ${colors.eyebrow}`}
      >
        {eyebrow}
      </p>

      <Heading
        id={id}
        data-slot="section-band-claim"
        className={`mbs-4 line-clamp-3 w-full max-w-[min(20ch,100%)] text-balance wrap-anywhere md:line-clamp-2 ${CLAIM_SIZES[size]} ${colors.claim}`}
      >
        {claim}
      </Heading>

      {proof ? (
        <p
          data-slot="section-band-proof"
          className={`mbs-4 max-w-[52ch] text-lead text-pretty ${colors.proof}`}
        >
          {proof}
        </p>
      ) : null}

      {action ? (
        <div data-slot="section-band-action" className="mbs-8">
          {action}
        </div>
      ) : null}
    </div>
  )
}
