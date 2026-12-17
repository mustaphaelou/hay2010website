import type { ReactNode } from "react"

import { Band, type BandTone } from "@/components/site/band"
import {
  SectionBand,
  type SectionBandClaimSize,
  type SectionBandTone,
} from "@/components/site/section-band"

/**
 * Basic section — the workhorse copy band (the `basic_section` Bloc, #156).
 *
 * One claim, one short paragraph, an optional action and an optional body;
 * whatever the caller passes is existing page content, never a new CMS block
 * kind. The band surface, the tone and the header grammar come from the shared
 * `Band` and `SectionBand` primitives, so this composition invents no claim and
 * no page structure.
 */
const SECTION_BAND_TONE: Record<BandTone, SectionBandTone> = {
  surface: "light",
  paper: "light",
  ink: "dark",
  accent: "accent",
}

export interface BasicSectionProps {
  /** The claim heading id; the band's `aria-labelledby` points at it. */
  readonly id: string
  /** The code-owned section label. */
  readonly eyebrow: string
  /** The one claim of the band. */
  readonly claim: ReactNode
  /** The one proof line under the claim, when there is one. */
  readonly proof?: ReactNode
  /** The short paragraph under the header, when the block carries one. */
  readonly description?: ReactNode
  /** At most one call to action. */
  readonly action?: ReactNode
  /** Band surface tone; the header tone follows it. */
  readonly tone?: BandTone
  readonly level?: 1 | 2 | 3
  readonly size?: SectionBandClaimSize
  readonly className?: string
  /** The band's body (a list, a grid of items…), rendered under the header. */
  readonly children?: ReactNode
}

export function BasicSection({
  id,
  eyebrow,
  claim,
  proof,
  description,
  action,
  tone = "surface",
  level = 2,
  size = "title",
  className,
  children,
}: BasicSectionProps) {
  return (
    <Band tone={tone} labelledBy={id} className={className}>
      <div data-slot="basic-section" data-tone={tone}>
        <SectionBand
          id={id}
          eyebrow={eyebrow}
          claim={claim}
          proof={proof}
          action={action}
          tone={SECTION_BAND_TONE[tone]}
          level={level}
          size={size}
        />

        {description ? (
          <p
            data-slot="basic-section-description"
            className="mbs-6 max-w-[62ch] text-lead text-body"
          >
            {description}
          </p>
        ) : null}

        {children ? (
          <div data-slot="basic-section-body" className="mbs-10">
            {children}
          </div>
        ) : null}
      </div>
    </Band>
  )
}
