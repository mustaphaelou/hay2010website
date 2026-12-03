import type { ClientLogo } from "@/lib/content/types"

import { Marquee } from "@/components/ui/marquee"

/**
 * Accueil trust strip — the operational Logo client band (#68/#69/#71, ADR-0003),
 * styled in the tea-sarl dark marquee band directly beneath the hero.
 *
 * It sits on `--color-navy-deep` with a whisper-fine top rule so the hero's
 * lower edge and the client band read as one architectural stage. Every
 * uploaded SVG/PNG/WebP with transparency is rendered as a crisp white
 * monochrome silhouette (`brightness-0 invert`) at 70 % opacity, brightening to
 * 100 % on a fine-pointer hover.
 *
 * Conditional render (spec #68):
 * - `0` active marks — no section at all, never an empty band or placeholder;
 * - `1–3` — the centred static row, each unique mark exactly once;
 * - `≥ 4` — Magic UI's CSS-only marquee (local source, no runtime package),
 *   slow and seamless, pausing on a fine-pointer hover, with soft `--color-navy-deep`
 *   fades on both edges. Every cloned track is `aria-hidden`, so assistive
 *   technology announces each client once.
 *
 * Under `prefers-reduced-motion: reduce` the animation is switched off in
 * `globals.css`: the clones and fades disappear and the unique set collapses
 * into one centred, wrapping row. All of this is server-rendered; the marquee
 * itself ships no JavaScript.
 */
const SHELL = "mx-auto max-w-page px-gutter"

/** Code-owned heading of the band (French interface copy, never CMS-editable). */
const LABEL = "Ils nous font confiance"

/** From this many active marks the row starts scrolling. */
const MARQUEE_THRESHOLD = 4

/**
 * One real track plus one decorative copy: the track fills the band (see the
 * `min-inline-size` rule in `globals.css`), so the copy lands exactly where the
 * real one started and the loop can never show a gap.
 */
const MARQUEE_REPEAT = 2

/**
 * One client mark (#72), mirrored in
 * `components/admin/client-logos/logo-preview.tsx` and `app/(payload)/custom.scss`
 * (`tests/cms/schema.test.ts` guards the literals on both sides).
 *
 * Uniform box (`h-8 md:h-10`, `max-w-[140px]`, `object-contain`) so disparate
 * brand marks line up; pure white silhouette (`brightness-0 invert`) at 70 %
 * opacity, brightening to 100 % on a fine pointer (`hover:opacity-100`).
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
      className="h-8 w-auto max-w-[140px] object-contain opacity-70 brightness-0 invert transition-opacity duration-200 ease-out hover:opacity-100 md:h-10"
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
      className="border-t border-surface/8 bg-navy-deep text-surface"
    >
      <div className={`${SHELL} py-12 md:py-14`}>
        <h2
          id="accueil-clients"
          className="text-center text-label text-surface/70 uppercase"
        >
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
              className="pointer-events-none absolute inset-y-0 start-0 w-16 bg-linear-to-r from-navy-deep to-transparent md:w-24"
            />
            <div
              aria-hidden="true"
              data-slot="client-logos-fade"
              className="pointer-events-none absolute inset-y-0 end-0 w-16 bg-linear-to-l from-navy-deep to-transparent md:w-24"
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
