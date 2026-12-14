import { BAND, CtaLink, SectionIndex } from "@/components/realisations/trame"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import { QUALIFICATIONS_POSITION } from "@/lib/site/realisations"
import { getRubrique } from "@/lib/site/rubriques"

/** Code-owned fallback title of the qualifications position. */
const QUALIFICATIONS_FALLBACK_TITLE = "Nos qualifications"

/**
 * One qualifications band.
 *
 * The values come from the route's selection (`eligibleForPage`): the renderer
 * never selects behind the gate and the content block's title is never read.
 * An eligible element prints its code-owned approved title and wording; the
 * closed state prints the code-owned fallback title and the approved honest
 * position — no agrément, certification or "entreprise agréée" wording, no
 * placeholder.
 */
function QualificationsSection({
  id,
  title,
  claim,
}: {
  readonly id: string
  readonly title: string
  readonly claim: EligibleConditionedElement | null
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-be border-line bg-ink text-surface"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="02" tone="orange" />
          <h2
            id={id}
            className="mbs-4 max-w-[18ch] text-title text-balance text-surface"
          >
            {title}
          </h2>
        </div>

        <div className="md:col-span-7 md:col-start-6">
          {claim ? (
            <>
              <p className="max-w-[58ch] text-lead text-surface">
                {claim.wording}
              </p>
              <CtaLink
                href={getRubrique("a-propos").href}
                variant="link"
                tone="inverse"
                className="mbs-8"
              >
                En savoir plus sur l’entreprise
              </CtaLink>
            </>
          ) : (
            <div className="flex max-w-[58ch] flex-col gap-5">
              {QUALIFICATIONS_POSITION.map((paragraph) => (
                <p key={paragraph} className="text-copy text-surface/75">
                  {paragraph}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * The qualifications section(s) of the fixed Trame position.
 *
 * One section per eligible claim, or the approved fallback once. Shared by the
 * institutional page and the portfolio index on purpose: the prototype cannot
 * silently drop the honest position. The title is code-owned in both states.
 */
export function RealisationsQualifications({
  claims,
}: {
  readonly claims: readonly EligibleConditionedElement[]
}) {
  if (claims.length === 0) {
    return (
      <QualificationsSection
        id="realisations-qualifications"
        title={QUALIFICATIONS_FALLBACK_TITLE}
        claim={null}
      />
    )
  }

  return (
    <>
      {claims.map((claim) => (
        <QualificationsSection
          key={claim.id}
          id={`realisations-qualifications-${claim.id}`}
          title={claim.title}
          claim={claim}
        />
      ))}
    </>
  )
}
