import { Marquee } from "@/components/ui/marquee"
import { Separator } from "@/components/ui/separator"
import type { ClientLogo } from "@/lib/content/types"

/**
 * Accueil logo band — the Buffer-style CMS-driven Logo client strip (ADR-0003,
 * ADR-0015).
 *
 * The band sits on pure white (`bg-surface`) directly below the hero, opens
 * with a split-hairline caption flanked by two shadcn `Separator` rules, and is
 * omitted entirely when no active mark exists. One to three active marks stay
 * calm in a centred static row; four or more switch to the infinite horizontal
 * shadcn `Marquee` with surface edge fades and hover pause (no 8-mark cap).
 */
const SHELL = "mx-auto max-w-page px-gutter"

/** From four active marks onward the strip uses the infinite marquee. */
const MARQUEE_THRESHOLD = 4

/**
 * One client mark (#72, ADR-0015), mirrored in
 * `components/admin/client-logos/logo-preview.tsx` and `app/(payload)/custom.scss`
 * (`tests/cms/schema.test.ts` guards the literals on both sides).
 *
 * Uniform box (`h-8 md:h-10`, `max-w-[140px]`, `object-contain`) so disparate
 * brand marks line up. On white the artwork is forced to dark monochrome ink
 * with `brightness-0` at 60 % opacity, brightening to 100 % on fine-pointer
 * hover.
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
      className="h-8 w-auto max-w-[140px] object-contain opacity-60 brightness-0 transition-opacity duration-200 ease-out hover:opacity-100 md:h-10"
    />
  )
}

/** The Buffer-style Accueil logo band; omitted when no active Logo client exists. */
export function HomeClientLogos({
  logos,
}: {
  readonly logos: readonly ClientLogo[]
}) {
  if (logos.length === 0) return null

  const useMarquee = logos.length >= MARQUEE_THRESHOLD

  return (
    <section
      aria-labelledby="accueil-client-logos"
      data-slot="client-logos-band"
      className="border-be border-line bg-surface text-ink"
    >
      <div className={`${SHELL} py-10 sm:py-12`}>
        <div className="flex items-center justify-center gap-6">
          <Separator className="hidden flex-1 sm:block" />
          <h2
            id="accueil-client-logos"
            className="text-center text-sm font-normal text-subtle"
          >
            La confiance des acteurs publics et privés
          </h2>
          <Separator className="hidden flex-1 sm:block" />
        </div>

        {useMarquee ? (
          <div
            data-slot="client-logos"
            data-mode="marquee"
            className="relative mbs-6 overflow-x-clip"
          >
            <div
              aria-hidden="true"
              data-slot="client-logos-fade"
              className="pointer-events-none absolute inset-y-0 start-0 z-10 w-12 bg-linear-to-r from-surface to-transparent sm:w-24"
            />
            <div
              aria-hidden="true"
              data-slot="client-logos-fade"
              className="pointer-events-none absolute inset-y-0 end-0 z-10 w-12 bg-linear-to-l from-surface to-transparent sm:w-24"
            />
            <Marquee pauseOnHover repeat={2}>
              {logos.map((logo) => (
                <span
                  key={logo.id}
                  data-slot="client-logo"
                  className="flex shrink-0 items-center justify-center"
                >
                  <ClientLogoMark {...logo} />
                </span>
              ))}
            </Marquee>
          </div>
        ) : (
          <ul
            data-slot="client-logos"
            className="mbs-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-6 sm:gap-x-14"
          >
            {logos.map((logo) => (
              <li
                key={logo.id}
                data-slot="client-logo"
                className="flex shrink-0 items-center justify-center"
              >
                <ClientLogoMark {...logo} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
