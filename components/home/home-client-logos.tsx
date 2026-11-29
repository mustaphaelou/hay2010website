import type { ClientLogo } from "@/lib/content/types"

import { Marquee } from "@/components/ui/marquee"

/**
 * Accueil trust strip — the operational Logo client band (#68/#69/#71, ADR-0003).
 *
 * It sits directly between **Réalisations** and **Nos engagements**, on the
 * pure-white `bg-surface` token with a single top rule. The heading is
 * code-owned French interface copy, styled as the other Accueil eyebrows.
 *
 * Conditional render (spec #68):
 * - `0` active marks — no section at all, never an empty band or placeholder;
 * - `1–3` — the centred static row, each unique mark exactly once;
 * - `≥ 4` — Magic UI's CSS-only marquee (local source, no runtime package),
 *   slow and seamless, pausing on a fine-pointer hover, with soft fades on both
 *   edges. Every cloned track is `aria-hidden`, so assistive technology
 *   announces each client once.
 *
 * Under `prefers-reduced-motion: reduce` the animation is switched off in
 * `globals.css`: the clones and fades disappear and the unique set collapses
 * into one centred, wrapping row. All of this is server-rendered; the marquee
 * itself ships no JavaScript.
 *
 * The marks are deliberately not clickable (no link, no `websiteUrl` field) and
 * use a plain `<img>`: the uploads are SVG/PNG/WebP served as uploaded, and
 * `next/image` would either reject SVG or require a remote-pattern entry.
 */
const SHELL = "mx-auto max-w-page px-gutter"

/** Code-owned heading of the band (French interface copy, never CMS-editable). */
const LABEL = "Ils nous font confiance"

/** From this many active marks the row starts scrolling. */
const MARQUEE_THRESHOLD = 4

/**
 * One real track plus one decorative copy: the track fills the band (see the
 * `min-inline-size` rule in `globals.css`), so the copy lands exactly where the
 * real one started and the loop can never show a gap. The copy is
 * `aria-hidden` by the marquee component.
 */
const MARQUEE_REPEAT = 2

/**
 * One client mark (#72). Not literally shared with the admin: the preview
 * deliberately mirrors these constraints in
 * `components/admin/client-logos/logo-preview.tsx` and `app/(payload)/custom.scss`,
 * because the Payload admin never loads the site's Tailwind stylesheet. Keep
 * the two in step — `tests/cms/schema.test.ts` guards the literals on both sides.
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
      className="h-8 w-auto max-w-[140px] object-contain opacity-55 grayscale transition-opacity hover:opacity-100 md:h-10"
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

  const scrolling = logos.length >= MARQUEE_THRESHOLD

  return (
    <section
      aria-labelledby="accueil-clients"
      className="border-t border-line bg-surface"
    >
      <div className={`${SHELL} py-12`}>
        <h2 id="accueil-clients" className="text-label text-copper uppercase">
          {LABEL}
        </h2>

        {scrolling ? (
          /*
           * `relative` anchors the fades; the marquee root's own
           * `overflow-hidden` is what keeps the page from growing sideways.
           * The fades are `pointer-events-none` so they never swallow the
           * hover pause at the edges.
           */
          <div data-slot="client-logos" className="relative mbs-8">
            <Marquee
              repeat={MARQUEE_REPEAT}
              pauseOnHover
              className="p-0 [--duration:60s] [--gap:3rem]"
            >
              {logos.map((logo) => (
                <div key={logo.id} data-slot="client-logo">
                  <ClientLogoMark {...logo} />
                </div>
              ))}
            </Marquee>
            <div
              aria-hidden="true"
              data-slot="client-logos-fade"
              className="pointer-events-none absolute inset-y-0 start-0 w-16 bg-linear-to-r from-surface to-transparent"
            />
            <div
              aria-hidden="true"
              data-slot="client-logos-fade"
              className="pointer-events-none absolute inset-y-0 end-0 w-16 bg-linear-to-l from-surface to-transparent"
            />
          </div>
        ) : (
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
        )}
      </div>
    </section>
  )
}
