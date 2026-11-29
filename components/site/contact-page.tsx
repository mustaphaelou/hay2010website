import Link from "next/link"

import { ContactCopyButton } from "@/components/site/contact-copy-button"
import { Button } from "@/components/ui/button"
import { COMPANY, CONTACT_MAILTO } from "@/lib/site/company"
import { CONTACT_CNDP_REFERENCE, CONTACT_NOTICE } from "@/lib/site/contact"
import { getRubrique } from "@/lib/site/rubriques"
import type {
  ContactChannelsBlock,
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
 * Gated channels (phone, opening hours, map, social profiles) are modelled by
 * `ContactChannelsBlock`: while the block is absent — the P1 state — nothing
 * renders, not even an empty shell. Clearing a channel is a content-data change
 * that switches the block on without touching the renderer.
 *
 * Composition follows the decided trame (docs/forms/contact-careers-forms.md
 * §3.1): hero title + intro, the email card, what to write, what happens next,
 * the registered address, then the privacy notice. Every band reads the shared
 * fluid shell (`max-w-page` + `px-gutter` + `py-section`) and the `--text-*`
 * role tokens (docs/build/homepage-css-audit.md §F6/F7), so the page never
 * carries its own breakpoint ladders or `vw` clamps. Headings that contain the
 * French compound « e-mail » keep the global `text-wrap: pretty`: balancing
 * them would break at the hyphen.
 */

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
const SHELL = "mx-auto max-w-page px-gutter py-section"

/** The primary `mailto:` anchor, used as the copy fallback's selection target. */
const EMAIL_ANCHOR_ID = "contact-email-address"

export function ContactPage({ page }: { readonly page: PageDocument }) {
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
          case "contact-channels":
            // Absent at P1: the gated block renders nothing at all.
            return <ContactChannels key={index} block={block} index={index} />
          default:
            // A block this trame does not know is omitted, never replaced by a
            // placeholder (DEV-006). #30 keeps the union and the renderer in sync.
            return null
        }
      })}

      <ContactAddress />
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
    <section className="border-be border-line bg-paper">
      <div className={SHELL}>
        <p className="text-label text-copper uppercase">{COMPANY.brand}</p>
        <h1 className="mbs-4 max-w-[20ch] text-display text-ink">
          {page.title}
        </h1>
        {lede ? (
          <p className="mbs-6 max-w-[58ch] text-lead text-ink">{lede}</p>
        ) : null}
        {paragraphs.length > 0 ? (
          <div className="mbs-6 flex max-w-[58ch] flex-col gap-4 text-copy text-body">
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
 * The pill is the shared `Button` rendered as an anchor (`nativeButton={false}`)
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
      <div
        className={`${SHELL} grid items-end gap-10 lg:grid-cols-[1.05fr_0.95fr]`}
      >
        <div>
          <h2
            id="contact-email-title"
            className="max-w-[24ch] text-title-sm text-surface"
          >
            {block.title}
          </h2>
          {block.body ? (
            <p className="mbs-5 max-w-[48ch] text-copy text-surface/70">
              {block.body}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:justify-self-end">
          <Button
            render={<a href={CONTACT_MAILTO} id={EMAIL_ANCHOR_ID} />}
            nativeButton={false}
            variant="inverse"
            className="max-w-full break-all select-text"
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
      className="border-be border-line"
    >
      <div className={SHELL}>
        {block.title ? (
          <h2 id={headingId} className="max-w-[26ch] text-title-sm text-ink">
            {block.title}
          </h2>
        ) : null}

        <dl className="mbs-8 border-bs border-be border-line">
          {block.items.map((item) => (
            <div
              key={item.title}
              className="grid gap-2 border-be border-line py-6 last:border-be-0 lg:grid-cols-[minmax(0,16rem)_1fr] lg:gap-10"
            >
              <dt className="text-heading text-ink">{item.title}</dt>
              {item.body ? (
                <dd className="max-w-[62ch] text-copy text-body">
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
      className="border-be border-line bg-paper"
    >
      <div className={SHELL}>
        {block.title ? (
          <h2 id={headingId} className="max-w-[26ch] text-title-sm text-ink">
            {block.title}
          </h2>
        ) : null}

        <ol className="mbs-8 border-bs border-be border-line">
          {block.items.map((item, itemIndex) => (
            <li
              key={item.title}
              className="grid gap-2 border-be border-line py-6 last:border-be-0 lg:grid-cols-[4rem_minmax(0,16rem)_1fr] lg:items-baseline lg:gap-8"
            >
              <span
                aria-hidden="true"
                data-step-number="true"
                className="text-label text-copper tabular-nums"
              >
                {String(itemIndex + 1).padStart(2, "0")}
              </span>
              <span className="text-heading text-ink">{item.title}</span>
              {item.body ? (
                <span className="max-w-[62ch] text-copy text-body">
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
 * Gated optional channels — phone, opening hours, map and social profiles.
 *
 * Absent at P1 (facts register §2.3). Every field is optional and rendered only
 * from content that the facts register has cleared; an empty block renders
 * nothing, never a placeholder row.
 */
function ContactChannels({
  block,
  index,
}: {
  readonly block: ContactChannelsBlock
  readonly index: number
}) {
  const phones = block.phones ?? []
  const openingHours = block.openingHours ?? []
  const rows = [...phones, ...openingHours]
  const hasContent =
    rows.length > 0 || Boolean(block.map) || (block.social?.length ?? 0) > 0
  if (!hasContent) return null
  const headingId = `contact-channels-${index}`

  return (
    <section
      aria-labelledby={block.title ? headingId : undefined}
      className="border-be border-line"
    >
      <div className={SHELL}>
        {block.title ? (
          <h2 id={headingId} className="max-w-[26ch] text-title-sm text-ink">
            {block.title}
          </h2>
        ) : null}

        <dl className="mbs-8 grid gap-6 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={`${row.label}-${row.value}`}>
              <dt className="text-label text-copper uppercase">{row.label}</dt>
              <dd className="mbs-2 text-copy text-ink">
                {row.href ? (
                  <a
                    href={row.href}
                    className="underline decoration-line underline-offset-4 transition-colors duration-150 ease-out hover:decoration-ink active:opacity-70"
                  >
                    {row.value}
                  </a>
                ) : (
                  row.value
                )}
              </dd>
            </div>
          ))}

          {block.map ? (
            <div>
              <dt className="text-label text-copper uppercase">
                {block.map.label}
              </dt>
              <dd className="mbs-2 text-copy">
                <a
                  href={block.map.href}
                  className="text-ink underline decoration-line underline-offset-4 transition-colors duration-150 ease-out hover:decoration-ink active:opacity-70"
                >
                  {block.map.label}
                </a>
              </dd>
            </div>
          ) : null}

          {block.social?.length
            ? block.social.map((profile) => (
                <div key={profile.href}>
                  <dt className="text-label text-copper uppercase">
                    {profile.label}
                  </dt>
                  <dd className="mbs-2 text-copy">
                    <a
                      href={profile.href}
                      rel="noopener noreferrer"
                      className="text-ink underline decoration-line underline-offset-4 transition-colors duration-150 ease-out hover:decoration-ink active:opacity-70"
                    >
                      {profile.label}
                    </a>
                  </dd>
                </div>
              ))
            : null}
        </dl>
      </div>
    </section>
  )
}

/** The cleared registered address (code-owned, facts register §2.1). */
function ContactAddress() {
  return (
    <section
      aria-labelledby="contact-address-title"
      className="border-be border-line"
    >
      <div
        className={`${SHELL} grid gap-6 lg:grid-cols-[minmax(0,16rem)_1fr] lg:gap-10`}
      >
        <h2 id="contact-address-title" className="text-title-sm text-ink">
          Siège social
        </h2>
        <address className="max-w-[34ch] text-copy text-ink not-italic">
          {COMPANY.registeredAddress}
        </address>
      </div>
    </section>
  )
}

/**
 * The code-owned short data notice plus the privacy-policy link.
 *
 * The CNDP sentence is rendered only from a real receipt reference; at P1 the
 * constant is `null`, so nothing about a declaration appears.
 */
function ContactNotice() {
  const privacy = getRubrique("politique-de-confidentialite")

  return (
    <section aria-labelledby="contact-notice-title">
      <div
        className={`${SHELL} grid gap-6 lg:grid-cols-[minmax(0,16rem)_1fr] lg:gap-10`}
      >
        <h2 id="contact-notice-title" className="text-title-sm text-ink">
          {CONTACT_NOTICE.title}
        </h2>

        <div className="flex max-w-[62ch] flex-col gap-4 text-copy text-body">
          <p>{CONTACT_NOTICE.processing}</p>
          <p>{CONTACT_NOTICE.noCollection}</p>
          {CONTACT_CNDP_REFERENCE ? (
            <p>
              Ce traitement a fait l’objet d’une déclaration auprès de la CNDP
              sous le n° {CONTACT_CNDP_REFERENCE.number} du{" "}
              {CONTACT_CNDP_REFERENCE.date}.
            </p>
          ) : null}
          <p>
            <Link
              href={privacy.href}
              className="font-medium text-ink underline decoration-line underline-offset-4 transition-colors duration-150 ease-out hover:decoration-ink active:opacity-70"
            >
              {privacy.navLabel}
            </Link>
          </p>
        </div>
      </div>
    </section>
  )
}
