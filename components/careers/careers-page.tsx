import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type { ReactNode } from "react"

import { Band } from "@/components/site/band"
import { BasicSection } from "@/components/site/basic-section"
import { RowList } from "@/components/site/row-list"
import { SectionBand } from "@/components/site/section-band"
import { Button } from "@/components/ui/button"
import type {
  ContentBlock,
  IntroBlock,
  JobOpening,
  PageDocument,
  SectionsBlock,
} from "@/lib/content/types"
import {
  CAREERS_COPY,
  buildJobApplicationMailto,
  buildSpontaneousApplicationMailto,
  formatFrenchDate,
  renderApplicationNotice,
  type CareersApplicationState,
} from "@/lib/site/careers"
import { CONTACT_MAILTO, COMPANY } from "@/lib/site/company"

/**
 * Carrières body — one page, no detail routes (forms doc §4.1).
 *
 * The page opens on one shared section header band (eyebrow, H1, proof line);
 * its culture intro follows in the same band, the optional content chapters use
 * the shared `basic_section`, and the openings are the shared numbered
 * `RowList` on paper. Order of the decided page model: hero, culture intro,
 * openings listed inline, then the application section.
 *
 * The application section exists in two states decided by the F-113 gate:
 * while it is closed, the page only points to the general mailbox for questions
 * and never invites a CV; once it opens, the spontaneous section, the
 * `recrutement@` CTA and the approved email notice render — the notice only
 * with its real CNDP reference (§4.4/§4.9). The gate, the copy and the
 * application path are untouched (#160).
 *
 * Everything visible here comes from the content source (hero, intro, openings)
 * or from the approved code-owned behaviour strings in `lib/site/careers.ts`.
 * No form, no upload and no `JobPosting` data: the mailbox is the CV record
 * (§4.3, §4.8).
 */

export interface CareersPageProps {
  readonly document: PageDocument
  readonly jobs: readonly JobOpening[]
  readonly application: CareersApplicationState
  readonly privacyPublished: boolean
}

/**
 * A decorative trailing arrow. The button owns the icon size and the hover
 * nudge (`globals.css`), and `aria-hidden` keeps it out of the link name.
 */
function TrailingArrow() {
  return (
    <HugeiconsIcon
      icon={ArrowRight02Icon}
      strokeWidth={1.4}
      data-icon="inline-end"
      aria-hidden
    />
  )
}

/** A `mailto:` action rendered as an anchor, never as a `<button>`. */
function MailtoAction({
  href,
  children,
  arrow = false,
}: {
  readonly href: string
  readonly children: ReactNode
  readonly arrow?: boolean
}) {
  return (
    <Button
      render={<a href={href} />}
      nativeButton={false}
      variant="link"
      className="text-left"
    >
      {children}
      {arrow ? <TrailingArrow /> : null}
    </Button>
  )
}

function isIntro(block: ContentBlock): block is IntroBlock {
  return block.kind === "intro"
}

function isSections(block: ContentBlock): block is SectionsBlock {
  return block.kind === "sections"
}

/**
 * Header band — the trame §4 opener: eyebrow, the page claim (the h1), one
 * proof line (the cleared hero tagline) and the culture intro in the same band.
 * No call to action is invented. The band is the first content of the page
 * article; the chapters, the openings and the application section follow.
 */
function HeaderBand({ document }: { readonly document: PageDocument }) {
  const hero = document.blocks.find((block) => block.kind === "hero")
  const headline =
    hero && hero.kind === "hero"
      ? hero.headline
      : (document.title ?? "Carrières")
  const tagline = hero && hero.kind === "hero" ? hero.tagline : undefined
  const intros = document.blocks.filter(isIntro)

  return (
    <Band tone="surface" labelledBy="carrieres-titre">
      <SectionBand
        id="carrieres-titre"
        level={1}
        size="display"
        eyebrow="Carrières"
        claim={headline}
        proof={tagline}
      />

      {intros.map((block, index) => (
        <Intro key={`intro-${index}`} block={block} />
      ))}
    </Band>
  )
}

function Intro({ block }: { readonly block: IntroBlock }) {
  return (
    <div className="mx-auto mbs-8 flex max-w-[62ch] flex-col gap-4 text-center text-copy text-body">
      {block.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  )
}

/** One optional editorial chapter on the shared basic_section grammar. */
function TitledSections({
  block,
  index,
}: {
  readonly block: SectionsBlock
  readonly index: number
}) {
  if (!block.title) return null
  const id = `carrieres-chapitre-${index + 1}`

  return (
    <BasicSection
      id={id}
      eyebrow={String(index + 1).padStart(2, "0")}
      claim={block.title}
      tone="paper"
    >
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {block.items.map((item) => (
          <li
            key={item.title}
            className="flex flex-col rounded-[var(--radius-control)] bg-surface p-6"
          >
            <h3 className="font-heading text-heading text-ink">{item.title}</h3>
            {item.body ? (
              <p className="mbs-2 max-w-[52ch] text-copy text-body">
                {item.body}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </BasicSection>
  )
}

/** The dates line of an opening: the French rendering, never a countdown. */
function openingDates(job: JobOpening): string | undefined {
  const parts: string[] = []
  if (job.postedAt) parts.push(`Publié le ${formatFrenchDate(job.postedAt)}`)
  if (job.closingAt) parts.push(`Clôture le ${formatFrenchDate(job.closingAt)}`)
  return parts.length > 0 ? parts.join(" · ") : undefined
}

/**
 * The opening rows: a numbered RowList — no detail route exists, so the title
 * is plain text and the one action is the gate's mailto link (§4.3/§4.9).
 */
function Openings({
  jobs,
  application,
}: {
  readonly jobs: readonly JobOpening[]
  readonly application: CareersApplicationState
}) {
  return (
    <Band tone="paper" labelledBy="offres">
      <SectionBand
        id="offres"
        eyebrow="Recrutement"
        claim={CAREERS_COPY.openingsTitle}
      />

      {jobs.length === 0 ? (
        // The honest empty state (§4.9): no row, no placeholder, no disabled
        // apply button.
        <p className="mx-auto mbs-6 max-w-[56ch] text-center text-copy text-body">
          {CAREERS_COPY.emptyState}
        </p>
      ) : (
        <RowList
          className="mbs-8"
          label={CAREERS_COPY.openingsTitle}
          items={jobs.map((job) => {
            const meta = [
              job.contractType,
              job.location,
              job.department,
              job.experience,
            ].filter((value): value is string => Boolean(value))

            return {
              title: job.title,
              meta: meta.join(" · "),
              summary: job.summary,
              detail: openingDates(job),
              action: application.mailboxLive ? (
                <MailtoAction href={buildJobApplicationMailto(job)} arrow>
                  {CAREERS_COPY.liveCtaLabel}
                </MailtoAction>
              ) : (
                <MailtoAction href={CONTACT_MAILTO} arrow>
                  {CAREERS_COPY.questionsLabel}
                </MailtoAction>
              ),
            }
          })}
        />
      )}
    </Band>
  )
}

function ApplicationNotice({ notice }: { readonly notice: string }) {
  return (
    <p className="mx-auto mbs-8 max-w-[64ch] border-bs border-line pbs-6 text-center text-copy text-subtle">
      {notice}
    </p>
  )
}

/** F-113 pending: applications are not open on the site; questions only. */
function PendingApplication() {
  return (
    <Band tone="surface" label="Candidatures" className="border-bs border-line">
      <div className="flex flex-col items-center text-center">
        <p className="max-w-[58ch] text-copy text-body">
          {CAREERS_COPY.pendingBody}
        </p>
        <p className="mbs-6">
          <MailtoAction href={CONTACT_MAILTO}>
            {CAREERS_COPY.pendingCtaLabel}
          </MailtoAction>
        </p>
      </div>
    </Band>
  )
}

/** F-113 granted: spontaneous applications and the approved email notice. */
function LiveApplication({
  application,
  notice,
  privacyPublished,
}: {
  readonly application: CareersApplicationState
  readonly notice: string
  readonly privacyPublished: boolean
}) {
  return (
    <Band
      tone="surface"
      labelledBy="candidature"
      className="border-bs border-line"
    >
      <div className="flex flex-col items-center text-center">
        <h2 id="candidature" className="font-heading text-title text-ink">
          {CAREERS_COPY.spontaneousTitle}
        </h2>
        <p className="mbs-4 max-w-[58ch] text-lead text-body">
          {CAREERS_COPY.spontaneousBody}
        </p>

        {/* The address is also visible as text, for visitors without a mail client. */}
        <p className="mbs-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <Button
            render={<a href={buildSpontaneousApplicationMailto()} />}
            nativeButton={false}
            variant="primary"
            className="sm:min-w-52"
          >
            {CAREERS_COPY.liveCtaLabel}
          </Button>
          <span className="text-copy font-medium text-ink">
            {application.email}
          </span>
        </p>

        <ApplicationNotice notice={notice} />

        {privacyPublished ? (
          <p className="mbs-4">
            <Button
              render={<Link href="/politique-de-confidentialite" />}
              nativeButton={false}
              variant="link"
            >
              {CAREERS_COPY.privacyLinkLabel}
              <TrailingArrow />
            </Button>
          </p>
        ) : null}
      </div>
    </Band>
  )
}

export function CareersPage({
  document,
  jobs,
  application,
  privacyPublished,
}: CareersPageProps) {
  const notice = renderApplicationNotice(application)
  const sections = document.blocks.filter(isSections)

  return (
    <article>
      <HeaderBand document={document} />

      {sections.map((block, index) => (
        <TitledSections key={`sections-${index}`} block={block} index={index} />
      ))}

      <Openings jobs={jobs} application={application} />

      {application.mailboxLive && notice ? (
        <LiveApplication
          application={application}
          notice={notice}
          privacyPublished={privacyPublished}
        />
      ) : (
        <PendingApplication />
      )}

      {/* Contact fallback: the cleared general mailbox is always reachable. */}
      <Band tone="paper">
        <p className="text-center text-copy text-body">
          {COMPANY.brand} · {COMPANY.base} ·{" "}
          <MailtoAction href={CONTACT_MAILTO}>{COMPANY.email}</MailtoAction>
        </p>
      </Band>
    </article>
  )
}
