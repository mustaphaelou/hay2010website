import type { ClientLogo } from "@/lib/content/types"

/**
 * Accueil logo band — the static client-mark wrap (#156/#157).
 *
 * The band is on paper, carries no visible heading (an accessible `aria-label`
 * names it for assistive technology), and is omitted entirely when no active
 * mark exists. It wraps at most eight marks; there is no duplicated track.
 * Each mark is the same uniform box as the admin preview.
 */
const SHELL = "mx-auto max-w-page px-gutter"

/** At most eight marks are shown; the rest stay in the administration. */
const MAX_MARKS = 8

/**
 * One client mark (#72), mirrored in
 * `components/admin/client-logos/logo-preview.tsx` and `app/(payload)/custom.scss`
 * (`tests/cms/schema.test.ts` guards the literals on both sides).
 *
 * Uniform box (`h-8 md:h-10`, `max-w-[140px]`, `object-contain`) so disparate
 * brand marks line up. On paper the artwork is forced to ink with
 * `brightness-0` at 70 % opacity; there is no white knock-out any more.
 */
export function ClientLogoMark({ name, logoUrl }: ClientLogo) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded SVG/WebP is served as-is: the optimizer would reject SVG and no remote pattern exists for the CDN.
    <img
      src={logoUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      data-slot="client-logo-image"
      className="h-7 w-auto max-w-[128px] object-contain opacity-60 brightness-0 transition-opacity duration-200 ease-out hover:opacity-100 md:h-8"
    />
  )
}

/** The static Accueil logo band; omitted when no active Logo client exists. */
export function HomeClientLogos({
  logos,
}: {
  readonly logos: readonly ClientLogo[]
}) {
  if (logos.length === 0) return null

  const shown = logos.slice(0, MAX_MARKS)

  return (
    <section
      aria-label="Logos client"
      data-slot="client-logos-band"
      className="border-bs border-be border-line bg-surface text-ink"
    >
      <div className={`${SHELL} py-12 md:py-14`}>
        <ul
          data-slot="client-logos"
          className="flex flex-wrap items-center justify-center gap-x-12 gap-y-8"
        >
          {shown.map((logo) => (
            <li key={logo.id} data-slot="client-logo">
              <ClientLogoMark {...logo} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
