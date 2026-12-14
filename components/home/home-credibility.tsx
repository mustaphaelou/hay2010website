import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type {
  ContentLink,
  EngagementsBlock,
  FactItem,
  IntroBlock,
} from "@/lib/content/types"

const SHELL = "mx-auto max-w-page px-gutter"

/** The three repères the compact band keeps (the rest stay on À propos). */
const KEPT_REPERES = ["Expérience", "Base", "Métier"] as const

/**
 * Accueil — the compact credibility band (portfolio prototype).
 *
 * The institutional homepage spread this content over three sections; the
 * portfolio keeps one ink band: a one-line company statement with the À propos
 * link, three approved repères, and the three text-only engagements. The facts
 * are the same approved values (facts register §2.2), only the layout is
 * denser — no new claim, no counter, no certification wording.
 */
export function HomeCredibility({
  intro,
  reperes,
  engagements,
  link,
}: {
  readonly intro: IntroBlock | null
  readonly reperes: readonly FactItem[]
  readonly engagements: EngagementsBlock["items"]
  /** Published À propos link; `null` while that gate is closed. */
  readonly link: ContentLink | null
}) {
  const kept = KEPT_REPERES.flatMap((label) => {
    const item = reperes.find((candidate) => candidate.label === label)
    return item ? [item] : []
  })

  return (
    <section
      aria-labelledby="accueil-credibilite"
      className="bg-ink text-surface"
    >
      <div
        className={`${SHELL} grid gap-10 py-section md:grid-cols-12 md:gap-8`}
      >
        <div className="md:col-span-4">
          <h2
            id="accueil-credibilite"
            className="text-label text-orange uppercase"
          >
            Ce que nous garantissons
          </h2>

          {intro?.paragraphs[0] ? (
            <p className="mbs-6 max-w-[34ch] text-lead text-balance text-surface">
              {intro.paragraphs[0]}
            </p>
          ) : null}

          {link ? (
            <Button
              render={<Link href={link.href} />}
              nativeButton={false}
              variant="link"
              tone="inverse"
              className="mbs-8"
            >
              {link.label}
              <HugeiconsIcon
                icon={ArrowRight02Icon}
                strokeWidth={1.4}
                data-icon="inline-end"
              />
            </Button>
          ) : null}
        </div>

        <div className="md:col-span-7 md:col-start-6">
          {kept.length > 0 ? (
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
              {kept.map((item) => (
                <div
                  key={`${item.label}-${item.value}`}
                  className="border-bs border-surface/20 pbs-4"
                >
                  <dt className="text-meta text-surface/50 uppercase">
                    {item.label}
                  </dt>
                  <dd className="mbs-2 text-copy font-medium text-surface">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {engagements.length > 0 ? (
            <ul className="mbs-10 grid gap-x-8 gap-y-8 sm:grid-cols-3">
              {engagements.map((item, index) => (
                <li
                  key={item.title}
                  className="border-bs border-surface/20 pbs-4"
                >
                  <p
                    aria-hidden="true"
                    className="text-meta text-orange tabular-nums"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="mbs-2 text-heading text-surface">
                    {item.title}
                  </h3>
                  {item.body ? (
                    <p className="mbs-2 max-w-[36ch] text-copy text-surface/70">
                      {item.body}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  )
}
