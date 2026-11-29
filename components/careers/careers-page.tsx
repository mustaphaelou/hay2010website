import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type { ReactNode } from "react"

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
 * Order of the decided page model: hero, culture intro, openings listed inline,
 * then the application section. The application section exists in two states
 * decided by the F-113 gate: while it is closed, the page only points to the
 * general mailbox for questions and never invites a CV; once it opens, the
 * spontaneous section, the `recrutement@` CTA and the approved email notice
 * render — the notice only with its real CNDP reference (§4.4/§4.9).
 *
 * Everything visible here comes from the content source (hero, intro, openings)
 * or from the approved code-owned behaviour strings in `lib/site/careers.ts`.
 * No form, no upload and no `JobPosting` data: the mailbox is the CV record
 * (§4.3, §4.8).
 *
 * Presentation follows the site-wide polish (#66): one shell
 * (`max-w-page` + `px-gutter` + `py-section`), one type scale (`--text-*`),
 * logical spacing and hairlines, and the shared Button primitive for every
 * action — the primary application pill when the gate opens, an underlined
 * link for the job, question, privacy and mailbox actions.
 */

export interface CareersPageProps {
  readonly document: PageDocument
  readonly jobs: readonly JobOpening[]
  readonly application: CareersApplicationState
  readonly privacyPublished: boolean
}

/** The 1440 px page, the fluid gutter and the section rhythm, set once. */
const SHELL = "mx-auto max-w-page px-gutter py-section"

/** A section after the hero: page rhythm, a hairline and its own padding. */
const SECTION = "mbs-section border-bs border-line pbs-8"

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

function Hero({ document }: { readonly document: PageDocument }) {
  const hero = document.blocks.find((block) => block.kind === "hero")
  const headline =
    hero && hero.kind === "hero"
      ? hero.headline
      : (document.title ?? "Carrières")
  const tagline = hero && hero.kind === "hero" ? hero.tagline : undefined

  return (
    <div className="max-w-[62ch]">
      <h1 className="font-heading text-display text-ink">{headline}</h1>
      {tagline ? (
        <p className="mbs-6 max-w-[52ch] text-lead text-body">{tagline}</p>
      ) : null}
    </div>
  )
}

function Intro({ block }: { readonly block: IntroBlock }) {
  return (
    <div className="mbs-10 flex max-w-[62ch] flex-col gap-5 text-copy text-body">
      {block.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  )
}

function TitledSections({ block }: { readonly block: SectionsBlock }) {
  return (
    <section className={SECTION}>
      {block.title ? (
        <h2 className="font-heading text-title text-ink">{block.title}</h2>
      ) : null}
      <div className="mbs-6 grid gap-8 sm:grid-cols-2">
        {block.items.map((item) => (
          <div key={item.title}>
            <h3 className="font-heading text-heading text-ink">{item.title}</h3>
            {item.body ? (
              <p className="mbs-2 max-w-[62ch] text-copy text-body">
                {item.body}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}

/** One opening card: title, contract/location/…, summary, dates and CTA. */
function OpeningCard({
  job,
  application,
}: {
  readonly job: JobOpening
  readonly application: CareersApplicationState
}) {
  const meta = [
    job.contractType,
    job.location,
    job.department,
    job.experience,
  ].filter((value): value is string => Boolean(value))

  return (
    <article className="border border-line bg-surface p-6 sm:p-8">
      <h3 className="font-heading text-heading text-ink">{job.title}</h3>
      <p className="mbs-2 text-copy font-medium text-copper">
        {meta.join(" · ")}
      </p>
      <p className="mbs-4 max-w-[62ch] text-copy text-body">{job.summary}</p>
      {job.postedAt || job.closingAt ? (
        <p className="mbs-4 text-copy text-body">
          {job.postedAt ? (
            <>Publié le {formatFrenchDate(job.postedAt)}</>
          ) : null}
          {job.postedAt && job.closingAt ? " · " : null}
          {job.closingAt ? (
            <>Clôture le {formatFrenchDate(job.closingAt)}</>
          ) : null}
        </p>
      ) : null}
      <p className="mbs-6">
        {application.mailboxLive ? (
          <MailtoAction href={buildJobApplicationMailto(job)} arrow>
            {CAREERS_COPY.liveCtaLabel}
          </MailtoAction>
        ) : (
          <MailtoAction href={CONTACT_MAILTO} arrow>
            {CAREERS_COPY.questionsLabel}
          </MailtoAction>
        )}
      </p>
    </article>
  )
}

function Openings({
  jobs,
  application,
}: {
  readonly jobs: readonly JobOpening[]
  readonly application: CareersApplicationState
}) {
  return (
    <section aria-labelledby="offres" className="mbs-section">
      <h2 id="offres" className="font-heading text-title text-ink">
        {CAREERS_COPY.openingsTitle}
      </h2>
      {jobs.length === 0 ? (
        // The honest empty state (§4.9): no card, no placeholder, no disabled
        // apply button.
        <p className="mbs-6 max-w-[62ch] text-copy text-body">
          {CAREERS_COPY.emptyState}
        </p>
      ) : (
        <ul className="mbs-8 grid gap-5 lg:grid-cols-2">
          {jobs.map((job) => (
            <li key={job.slug}>
              <OpeningCard job={job} application={application} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ApplicationNotice({ notice }: { readonly notice: string }) {
  return (
    <p className="mbs-8 max-w-[68ch] border-bs border-line pbs-6 text-copy text-body">
      {notice}
    </p>
  )
}

/** F-113 pending: applications are not open on the site; questions only. */
function PendingApplication() {
  return (
    <section aria-label="Candidatures" className={SECTION}>
      <p className="max-w-[62ch] text-copy text-body">
        {CAREERS_COPY.pendingBody}
      </p>
      <p className="mbs-6">
        <MailtoAction href={CONTACT_MAILTO}>
          {CAREERS_COPY.pendingCtaLabel}
        </MailtoAction>
      </p>
    </section>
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
    <section aria-labelledby="candidature" className={SECTION}>
      <h2 id="candidature" className="font-heading text-title text-ink">
        {CAREERS_COPY.spontaneousTitle}
      </h2>
      <p className="mbs-4 max-w-[62ch] text-copy text-body">
        {CAREERS_COPY.spontaneousBody}
      </p>

      {/* The address is also visible as text, for visitors without a mail client. */}
      <p className="mbs-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button
          render={<a href={buildSpontaneousApplicationMailto()} />}
          nativeButton={false}
          variant="default"
        >
          {CAREERS_COPY.liveCtaLabel}
          <TrailingArrow />
        </Button>
        <span className="text-copy font-medium text-body">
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
            className="text-left"
          >
            {CAREERS_COPY.privacyLinkLabel}
            <TrailingArrow />
          </Button>
        </p>
      ) : null}
    </section>
  )
}

export function CareersPage({
  document,
  jobs,
  application,
  privacyPublished,
}: CareersPageProps) {
  const notice = renderApplicationNotice(application)

  return (
    <article className={SHELL}>
      <Hero document={document} />

      {document.blocks.filter(isIntro).map((block, index) => (
        <Intro key={`intro-${index}`} block={block} />
      ))}

      {document.blocks.filter(isSections).map((block, index) => (
        <TitledSections key={`sections-${index}`} block={block} />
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
      <p className="mbs-12 text-copy text-body">
        {COMPANY.brand} · {COMPANY.base} ·{" "}
        <MailtoAction href={CONTACT_MAILTO}>{COMPANY.email}</MailtoAction>
      </p>
    </article>
  )
}
