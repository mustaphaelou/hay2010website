import Link from "next/link"

import { ContactCopyButton } from "@/components/site/contact-copy-button"
import { PresenceMap } from "@/components/map/presence-map"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { Button } from "@/components/ui/button"
import { eligibleCndpReceipt } from "@/lib/content/conditioned"
import { COMPANY, CONTACT_MAILTO } from "@/lib/site/company"
import { CONTACT_CNDP_REFERENCE, CONTACT_NOTICE } from "@/lib/site/contact"
import type {
  HeadquartersLocation,
  PresenceMapLocation,
} from "@/lib/site/presence-map"
import { getRubrique } from "@/lib/site/rubriques"
import type {
  ContactCtaBlock,
  IntroBlock,
  PageDocument,
  SectionsBlock,
  StepsBlock,
} from "@/lib/content/types"

/**
 * Contact page renderer — email-first, no form (ticket #26), polished in
 * ticket #65.
 *
 * Everything user-visible is either content from the seam (page copy, section
 * headings, ordered steps) or code-owned identity/legal copy (the mailbox, the
 * registered address, the law 09-08 notice). The primary action is a plain
 * `mailto:` to the cleared public mailbox: no form, no client-side storage, no
 * analytics, no third-party embed. Beside it, the self-contained
 * `ContactCopyButton` copies the same address for visitors without a configured
 * mail client.
 *
 * Gated channels (phone, opening hours, map, social profiles) are absent from
 * the content model at P1: no block carries them, so nothing renders for them,
 * not even an empty shell. Giving them content would be a deliberate model
 * change (a block kind plus its inventory entry), not a data edit.
 *
 * Composition follows the decided trame (docs/forms/contact-careers-forms.md
 * §3.1; trame §4; #156): one shared SectionBand header band — eyebrow, the
 * page claim and the intro lede as its one proof line — then the content the
 * page already had: the email band (its only call to action), what to write,
 * what happens next, the cleared contact details as a shared SpecList, then
 * the privacy notice. Every band reads the shared fluid shell (`max-w-page` +
 * `px-gutter` + `py-section`) and the `--text-*` role tokens
 * (docs/build/homepage-css-audit.md §F6/F7), so the page never carries its own
 * breakpoint ladders or `vw` clamps. Headings that contain the French
 * compound « e-mail » keep the global `text-wrap: pretty`: balancing them
 * would break at the hyphen.
 */

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
const SHELL = "mx-auto max-w-page px-gutter py-section"

/** The primary `mailto:` anchor, used as the copy fallback's selection target. */
const EMAIL_ANCHOR_ID = "contact-email-address"

export function ContactPage({
  page,
  headquarters,
  mapLocations = [],
  pmtilesUrl,
}: {
  readonly page: PageDocument
  readonly headquarters: HeadquartersLocation
  readonly mapLocations?: readonly PresenceMapLocation[]
  readonly pmtilesUrl: string | null
}) {
  const intro = page.blocks.find(
    (block): block is IntroBlock => block.kind === "intro"
  )
  // The intro block is rendered inside the hero; the other blocks keep their
  // content order after it.
  const contentBlocks = intro
    ? page.blocks.filter((block) => block !== intro)
    : page.blocks

  return (
    <article>
      <ContactHero page={page} intro={intro} />

      {contentBlocks.map((block, index) => {
        switch (block.kind) {
          case "contact-cta":
            return <ContactEmailBand key={index} block={block} />
          case "sections":
            return <ContactSection key={index} block={block} index={index} />
          case "steps":
            return <ContactSteps key={index} block={block} index={index} />
          default:
            // A block this trame does not know is omitted, never replaced by a
            // placeholder (DEV-006). #30 keeps the union and the renderer in sync.
            return null
        }
      })}

      <ContactAddress
        headquarters={headquarters}
        mapLocations={mapLocations}
        pmtilesUrl={pmtilesUrl}
      />
      <ContactNotice />
    </article>
  )
}

function ContactHero({
  page,
  intro,
}: {
  readonly page: PageDocument
  readonly intro?: IntroBlock
}) {
  const [lede, ...paragraphs] = intro?.paragraphs ?? []

  return (
    <section aria-labelledby="contact-title" className="bg-surface">
      <div className={SHELL}>
        {/* Trame §4 / ADR-0007 / #156: every template opens with one header
            band — eyebrow, one claim, one proof line. The email band below is
            the page's one call to action, so this band carries no action. */}
        <SectionBand
          id="contact-title"
          level={1}
          size="display"
          eyebrow={COMPANY.brand}
          claim={page.title}
          proof={lede}
        />
        {paragraphs.length > 0 ? (
          <div className="mx-auto mbs-6 flex max-w-[58ch] flex-col gap-3 text-center text-copy text-body">
            {paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

/**
 * The primary action: the cleared mailbox as a bare `mailto:` on the ink band,
 * plus the copy-address companion for visitors without a mail client.
 *
 * The button is the shared `Button` rendered as an anchor (`nativeButton={false}`)
 * so the 44 px target, the named 150 ms ease-out transition and the press scale
 * stay owned by `components/ui/button.tsx`. `select-text` overrides the
 * primitive's `select-none`: the address must stay readable and copyable as
 * plain text (docs/forms/contact-careers-forms.md §3.14), and it is also the
 * fallback selection target when the Clipboard API is unavailable.
 */
function ContactEmailBand({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <section
      aria-labelledby="contact-email-title"
      className="bg-ink text-surface"
    >
      <div className={`${SHELL} flex flex-col items-center text-center`}>
        <h2
          id="contact-email-title"
          className="max-w-[24ch] text-title text-surface"
        >
          {block.title}
        </h2>
        {block.body ? (
          <p className="mbs-4 max-w-[52ch] text-lead text-surface/75">
            {block.body}
          </p>
        ) : null}

        <div className="mbs-8 flex w-full max-w-[28rem] flex-col items-stretch gap-3 sm:w-auto sm:max-w-full sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-4">
          <Button
            render={<a href={CONTACT_MAILTO} id={EMAIL_ANCHOR_ID} />}
            nativeButton={false}
            variant="primary"
            tone="inverse"
            className="min-h-12 max-w-full break-all select-text"
          >
            {COMPANY.email}
          </Button>
          <ContactCopyButton targetId={EMAIL_ANCHOR_ID} />
        </div>
      </div>
    </section>
  )
}

/** Generic titled prose block: « Ce que votre e-mail doit contenir ». */
function ContactSection({
  block,
  index,
}: {
  readonly block: SectionsBlock
  readonly index: number
}) {
  if (block.items.length === 0) return null
  const headingId = `contact-section-${index}`

  return (
    <section
      aria-labelledby={block.title ? headingId : undefined}
      className="bg-surface"
    >
      <div className={SHELL}>
        {block.title ? (
          <h2
            id={headingId}
            className="mx-auto max-w-[28ch] text-center text-title-sm text-ink"
          >
            {block.title}
          </h2>
        ) : null}

        <dl className="mbs-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {block.items.map((item) => (
            <div
              key={item.title}
              className="flex flex-col rounded-[var(--radius-control)] bg-paper p-6"
            >
              <dt className="text-heading text-ink">{item.title}</dt>
              {item.body ? (
                <dd className="mbs-2 max-w-[52ch] text-copy text-body">
                  {item.body}
                </dd>
              ) : null}
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/** Ordered steps: « Ce qui se passe ensuite ». */
function ContactSteps({
  block,
  index,
}: {
  readonly block: StepsBlock
  readonly index: number
}) {
  if (block.items.length === 0) return null
  const headingId = `contact-steps-${index}`

  return (
    <section
      aria-labelledby={block.title ? headingId : undefined}
      className="bg-paper"
    >
      <div className={SHELL}>
        {block.title ? (
          <h2
            id={headingId}
            className="mx-auto max-w-[26ch] text-center text-title-sm text-ink"
          >
            {block.title}
          </h2>
        ) : null}

        <ol className="mbs-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {block.items.map((item, itemIndex) => (
            <li
              key={item.title}
              className="flex flex-col rounded-[var(--radius-control)] bg-surface p-6"
            >
              <span
                aria-hidden="true"
                data-step-number="true"
                className="text-meta font-medium text-electric-deep tabular-nums"
              >
                {String(itemIndex + 1).padStart(2, "0")}
              </span>
              <span className="mbs-3 text-heading text-ink">{item.title}</span>
              {item.body ? (
                <span className="mbs-2 max-w-[46ch] text-copy text-body">
                  {item.body}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/**
 * The cleared contact details (code-owned, facts register §3.1): the registered
 * address, the Rabat base and the public mailbox, as the shared specs Bloc
 * (#156). The facts register §3.1 confines the legal name, legal form, RC, ICE
 * and capital to the Mentions légales page — nothing from that block is
 * repeated here. The address stays postal `<address>` markup inside its value;
 * the mailbox is plain text because the email band above is the page's one
 * mailto action.
 */
function ContactAddress({
  headquarters,
  mapLocations,
  pmtilesUrl,
}: {
  readonly headquarters: HeadquartersLocation
  readonly mapLocations: readonly PresenceMapLocation[]
  readonly pmtilesUrl: string | null
}) {
  return (
    <section
      aria-labelledby="contact-address-title"
      className="bg-surface"
    >
      <div className={SHELL}>
        <h2
          id="contact-address-title"
          className="text-center text-title-sm text-ink"
        >
          Siège social
        </h2>
        <SpecList
          className="mbs-10"
          items={[
            {
              label: "Adresse",
              value: (
                <address className="not-italic">
                  {COMPANY.registeredAddress}
                </address>
              ),
            },
            { label: "Base", value: COMPANY.base },
            { label: "Courriel", value: COMPANY.email },
          ]}
        />
        <PresenceMap
          surface="contact"
          headquarters={headquarters}
          locations={mapLocations}
          pmtilesUrl={pmtilesUrl}
          className="mbs-10"
        />
      </div>
    </section>
  )
}

/**
 * The code-owned short data notice plus the privacy-policy link.
 *
 * The CNDP sentence is a conditioned element: the page renders from
 * `eligibleCndpReceipt`, which returns the receipt only when its number and
 * date are non-blank. At P1 the constant is `null`, so nothing about a
 * declaration appears — and an empty object can never print "sous le n° du .".
 */
function ContactNotice() {
  const privacy = getRubrique("politique-de-confidentialite")
  const receipt = eligibleCndpReceipt(CONTACT_CNDP_REFERENCE)

  return (
    <section aria-labelledby="contact-notice-title" className="bg-paper">
      <div className={`${SHELL} flex flex-col items-center text-center`}>
        <h2 id="contact-notice-title" className="text-title-sm text-ink">
          {CONTACT_NOTICE.title}
        </h2>

        <div className="mbs-6 flex w-full max-w-[62ch] flex-col gap-4 text-copy text-body [overflow-wrap:anywhere]">
          <p>{CONTACT_NOTICE.processing}</p>
          <p>{CONTACT_NOTICE.noCollection}</p>
          {receipt ? (
            <p>
              Ce traitement a fait l’objet d’une déclaration auprès de la CNDP
              sous le n° {receipt.number} du {receipt.date}.
            </p>
          ) : null}
          <p className="mbs-2">
            <Link
              href={privacy.href}
              className="font-medium text-ink underline decoration-1 decoration-line-strong underline-offset-4 transition-[color,text-decoration-color,opacity] duration-150 ease-out hover:decoration-ink hover:decoration-2 active:opacity-70"
            >
              {privacy.navLabel}
            </Link>
          </p>
        </div>
      </div>
    </section>
  )
}
