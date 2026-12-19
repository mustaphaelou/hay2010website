import type { ReactNode } from "react"

/**
 * Section band — the shared Tesla-like header group (ADR-0009 §4).
 *
 * One sentence-case label, one short centred claim, one proof line, and at
 * most one call to action. Tesla centres every `section_header_group`; the
 * earlier left-aligned exception is gone. The claim is capped by line count:
 * three lines at 390 px and two from `md` (768 px), so it is two at 1440 px.
 *
 * The component renders the header group, not the band surface: callers keep
 * their own `<section>`, tone background and shell padding. Copy always comes
 * from the content source or the code-owned labels; this primitive invents no
 * claim.
 */
const TONES = {
  light: {
    eyebrow: "text-subtle",
    claim: "text-ink",
    proof: "text-body",
  },
  dark: {
    eyebrow: "text-surface/70",
    claim: "text-surface",
    proof: "text-surface/75",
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
  /** The one sentence-case label (the `--text-label` role). */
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
  /** Centred by default, like Tesla's section header group. */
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
  align = "center",
  className,
}: SectionBandProps) {
  const heading = `h${level}` as "h1" | "h2" | "h3"
  const Heading = heading
  const colors = TONES[tone]

  return (
    <div
      data-slot="section-band"
      data-tone={tone}
      data-align={align}
      className={`flex flex-col ${
        align === "center" ? "items-center text-center" : "items-start"
      } ${className ?? ""}`}
    >
      <p
        data-slot="section-band-eyebrow"
        className={`text-label tabular-nums ${colors.eyebrow}`}
      >
        {eyebrow}
      </p>

      <Heading
        id={id}
        data-slot="section-band-claim"
        className={`mbs-4 line-clamp-3 w-full max-w-[min(22ch,100%)] text-balance wrap-anywhere md:line-clamp-2 ${CLAIM_SIZES[size]} ${colors.claim}`}
      >
        {claim}
      </Heading>

      {proof ? (
        <p
          data-slot="section-band-proof"
          className={`mbs-4 max-w-[58ch] text-lead text-pretty ${colors.proof}`}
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
