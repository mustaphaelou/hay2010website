import { LEGAL_IDENTITY } from "@/lib/legal/identity"
import { frenchTypography } from "@/lib/legal/typography"
import { legalLinkClassName } from "@/components/site/legal-text"
import type { ReactNode } from "react"

/** One label/value row of the identity block; the label keeps its colon. */
function IdentityRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="font-medium text-ink">{frenchTypography(`${label} :`)}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** An identity-row value that is a cleared mailbox (rendered as a mailto). */
function MailboxValue({ email }: { email: string }) {
  return (
    <a href={`mailto:${email}`} className={legalLinkClassName}>
      {email}
    </a>
  )
}

/**
 * The identity block injected on both legal pages (decision §4.1–§4.3, facts
 * register §2.1). Values come from `LEGAL_IDENTITY` and are never part of the
 * content source; the editor variant adds the site and general mailbox of
 * §4.2, the controller variant the two §4.3 contacts.
 *
 * The block shares the legal page's type roles and logical spacing (#67): the
 * orange rule sits on the inline-start edge and the mailboxes reuse the one
 * copper link style, so both pages stay identical.
 */
export function LegalIdentityBlock({
  variant,
}: {
  readonly variant: "editor" | "controller"
}) {
  return (
    <div className="mbs-6 rounded-[var(--radius-control)] border-s-2 border-electric bg-paper p-5 sm:p-6">
      <p className="text-heading text-ink">{LEGAL_IDENTITY.legalName}</p>
      <p className="mbs-1 text-copy text-body">{LEGAL_IDENTITY.legalForm}</p>

      <dl className="mbs-4 flex flex-col gap-2 text-copy text-body">
        <IdentityRow label="Capital social">
          {LEGAL_IDENTITY.capital}
        </IdentityRow>
        <IdentityRow label="Siège social">
          {LEGAL_IDENTITY.registeredAddress}
        </IdentityRow>
        <IdentityRow label="Registre du commerce">
          {LEGAL_IDENTITY.rc}
        </IdentityRow>
        <IdentityRow label="ICE">{LEGAL_IDENTITY.ice}</IdentityRow>
      </dl>

      {variant === "editor" ? (
        <dl className="mbs-4 flex flex-col gap-2 text-copy text-body">
          <IdentityRow label="E-mail">
            <MailboxValue email={LEGAL_IDENTITY.email} />
          </IdentityRow>
          <IdentityRow label="Site">
            <a href={LEGAL_IDENTITY.siteUrl} className={legalLinkClassName}>
              {LEGAL_IDENTITY.siteUrl}
            </a>
          </IdentityRow>
        </dl>
      ) : (
        <dl className="mbs-4 flex flex-col gap-2 text-copy text-body">
          <IdentityRow label="Contact général">
            <MailboxValue email={LEGAL_IDENTITY.email} />
          </IdentityRow>
          <IdentityRow label="Contact données personnelles">
            <MailboxValue email={LEGAL_IDENTITY.dataEmail} />
          </IdentityRow>
        </dl>
      )}
    </div>
  )
}
