import type { ClientLogo } from "@/lib/content/types"

/**
 * Accueil trust strip — the operational Logo client band (#68/#69, ADR-0003).
 *
 * It sits directly between **Réalisations** and **Nos engagements**, on the
 * pure-white `bg-surface` token with a single top rule. The heading is
 * code-owned French interface copy, styled as the other Accueil eyebrows.
 *
 * Conditional render (spec #68): with zero active marks there is no section at
 * all — never an empty band, a placeholder box or a broken strip. Any non-zero
 * count renders the clean centered static row; the ≥ 4 marquee is a later
 * ticket and will wrap this same row, so the item has its own exported
 * component and hooks (`data-slot="client-logo"`).
 *
 * The marks are deliberately not clickable (no link, no `websiteUrl` field) and
 * use a plain `<img>`: the uploads are SVG/PNG/WebP served as uploaded, and
 * `next/image` would either reject SVG or require a remote-pattern entry.
 */
const SHELL = "mx-auto max-w-page px-gutter"

/** Code-owned heading of the band (French interface copy, never CMS-editable). */
const LABEL = "Ils nous font confiance"

/**
 * One client mark, shared with the admin preview (#72).
 *
 * Uniform box (`h-8 md:h-10`, `max-w-[140px]`, `object-contain`) so disparate
 * brand marks line up; monochrome at 55 % opacity, brightening to 100 % on a
 * fine pointer while staying grayscale. `hover:` is this stylesheet's custom
 * variant, so a touch tap can never leave the mark at full opacity.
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
      className="h-8 w-auto max-w-[140px] object-contain grayscale opacity-55 transition-opacity hover:opacity-100 md:h-10"
    />
  )
}

/** The Accueil trust strip; omitted entirely when no active Logo client exists. */
export function HomeClientLogos({
  logos,
}: {
  readonly logos: readonly ClientLogo[]
}) {
  if (logos.length === 0) return null

  return (
    <section
      aria-labelledby="accueil-clients"
      className="border-t border-line bg-surface"
    >
      <div className={`${SHELL} py-12`}>
        <h2 id="accueil-clients" className="text-label text-copper uppercase">
          {LABEL}
        </h2>

        <ul
          data-slot="client-logos"
          className="mbs-8 flex flex-wrap items-center justify-center gap-x-12 gap-y-8"
        >
          {logos.map((logo) => (
            <li key={logo.id} data-slot="client-logo">
              <ClientLogoMark {...logo} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
