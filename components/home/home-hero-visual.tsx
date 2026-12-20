/**
 * Original HAY2010 hero illustration (ADR-0009 §5).
 *
 * A cinematic, code-drawn dusk scene — a receding avenue of architectural
 * public-lighting masts, volumetric luminaire halos, luminous horizon line and
 * distant network pylons. It is clearly an illustration, never a photograph or
 * a placeholder for real work. When the content seam publishes a
 * rights-cleared photograph the hero renders that `<Image>` instead and this
 * scene is not mounted.
 *
 * It is decorative (`aria-hidden`) because the headline and proof line carry
 * the meaning. The SVG uses static gradients only — zero animation, zero
 * network requests, zero layout shift.
 */

function Mast({
  x,
  y,
  scale,
  flip = false,
  opacity = 1,
}: {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly flip?: boolean
  readonly opacity?: number
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}
      opacity={opacity}
    >
      {/* Tapered architectural column + sleek cantilevered LED arm */}
      <path
        d="M-3 0 L-1.5 -348 Q-1.5 -456 102 -456 H226"
        fill="none"
        stroke="var(--color-surface)"
        strokeOpacity=".44"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {/* Soft downward volumetric beam */}
      <path
        d="M178 -448 H266 L418 110 H24 Z"
        fill="url(#hero-beam)"
      />
      {/* Sleek LED optical head + atmospheric halo */}
      <ellipse cx="222" cy="-454" rx="180" ry="118" fill="url(#hero-lamp)" />
      <rect
        x="184"
        y="-460"
        width="76"
        height="10"
        rx="5"
        fill="var(--color-surface)"
        fillOpacity=".92"
      />
      <ellipse
        cx="222"
        cy="-452"
        rx="38"
        ry="5"
        fill="var(--color-surface)"
      />
      {/* Ground pool reflected on the avenue */}
      <ellipse
        cx="222"
        cy="6"
        rx="150"
        ry="24"
        fill="url(#hero-pool)"
      />
      {/* Anchor flange */}
      <path
        d="M-12 0 H12"
        stroke="var(--color-surface)"
        strokeOpacity=".32"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </g>
  )
}

function Pylon({
  x,
  y,
  scale,
}: {
  readonly x: number
  readonly y: number
  readonly scale: number
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke="var(--color-surface)"
      strokeOpacity=".24"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d="M-11 0 H11 L6 -128 H-6 Z" />
      <path d="M-28 -92 H28 M28 -92 L38 -98 H-38 Z" />
      <path d="M-19 -46 H19 M19 -46 L27 -52 H-27 Z" />
      <path
        d="M-6 -128 L-28 -92 M6 -128 L28 -92 M-11 0 L-28 -46 M11 0 L28 -46"
        strokeOpacity=".14"
      />
    </g>
  )
}

export function HomeHeroVisual() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className="absolute inset-0 size-full"
    >
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-ink)" />
          <stop offset="44%" stopColor="var(--color-ink)" />
          <stop
            offset="66%"
            stopColor="var(--color-electric-deep)"
            stopOpacity=".56"
          />
          <stop offset="76%" stopColor="var(--color-ink)" />
          <stop offset="100%" stopColor="var(--color-ink)" />
        </linearGradient>

        <radialGradient id="hero-horizon" cx="50%" cy="66%" r="54%">
          <stop
            offset="0%"
            stopColor="var(--color-electric)"
            stopOpacity=".52"
          />
          <stop
            offset="34%"
            stopColor="var(--color-electric-deep)"
            stopOpacity=".28"
          />
          <stop offset="100%" stopColor="var(--color-ink)" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="hero-core" cx="50%" cy="65%" r="16%">
          <stop
            offset="0%"
            stopColor="var(--color-surface)"
            stopOpacity=".34"
          />
          <stop
            offset="48%"
            stopColor="var(--color-electric)"
            stopOpacity=".18"
          />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="hero-lamp" cx="50%" cy="50%" r="50%">
          <stop
            offset="0%"
            stopColor="var(--color-surface)"
            stopOpacity=".86"
          />
          <stop
            offset="26%"
            stopColor="var(--color-electric)"
            stopOpacity=".46"
          />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="hero-beam" x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor="var(--color-surface)"
            stopOpacity=".08"
          />
          <stop
            offset="62%"
            stopColor="var(--color-electric)"
            stopOpacity=".025"
          />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </linearGradient>

        <radialGradient id="hero-pool" cx="50%" cy="50%" r="50%">
          <stop
            offset="0%"
            stopColor="var(--color-electric)"
            stopOpacity=".28"
          />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="hero-road" x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor="var(--color-electric)"
            stopOpacity=".14"
          />
          <stop offset="35%" stopColor="var(--color-ink)" stopOpacity=".5" />
          <stop offset="100%" stopColor="var(--color-ink)" stopOpacity=".92" />
        </linearGradient>

        <linearGradient id="hero-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-ink)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--color-ink)" stopOpacity=".86" />
        </linearGradient>
      </defs>

      {/* Atmospheric dusk sky & horizon */}
      <rect width="1600" height="900" fill="url(#hero-sky)" />
      <rect width="1600" height="900" fill="url(#hero-horizon)" />
      <rect width="1600" height="900" fill="url(#hero-core)" />

      {/* Clean architectural horizon lines */}
      <g stroke="var(--color-surface)" strokeOpacity=".12" strokeWidth="1">
        <path d="M0 590 H1600" />
        <path d="M0 606 H1600" strokeOpacity=".08" />
        <path d="M0 626 H1600" strokeOpacity=".05" />
      </g>

      {/* Distant urban silhouette */}
      <g fill="var(--color-ink)" opacity=".72">
        <path d="M0 590 V552 H56 V568 H108 V536 H162 V566 H232 V554 H296 V580 H364 V562 H424 V590 Z" />
        <path d="M1176 590 V566 H1236 V542 H1300 V558 H1358 V528 H1418 V568 H1474 V548 H1540 V576 H1600 V590 Z" />
      </g>

      <Pylon x={442} y={592} scale={0.78} />
      <Pylon x={1168} y={592} scale={0.66} />

      {/* Architectural perspective grid */}
      <g stroke="var(--color-surface)" strokeOpacity=".06" strokeWidth="1">
        <path d="M800 584 L-160 900 M800 584 L60 900 M800 584 L290 900 M800 584 L510 900 M800 584 L676 900 M800 584 L924 900 M800 584 L1090 900 M800 584 L1310 900 M800 584 L1540 900 M800 584 L1760 900" />
        <path d="M0 660 H1600 M0 712 H1600 M0 774 H1600 M0 848 H1600" />
      </g>

      {/* Receding avenue plane & luminous lane guides */}
      <path d="M560 900 L758 590 H842 L1040 900 Z" fill="url(#hero-road)" />
      <g stroke="var(--color-electric)" strokeOpacity=".55" strokeWidth="1.8">
        <path d="M560 900 L758 590" />
        <path d="M1040 900 L842 590" />
      </g>
      <g stroke="var(--color-surface)" strokeOpacity=".16" strokeWidth="1.2">
        <path d="M800 618 V646 M800 676 V724 M800 766 V840" />
      </g>

      {/* Receding architectural public-lighting masts */}
      <Mast x={-24} y={900} scale={1.38} opacity={0.95} />
      <Mast x={1624} y={900} scale={1.38} flip opacity={0.95} />
      <Mast x={188} y={724} scale={0.84} opacity={0.88} />
      <Mast x={1412} y={724} scale={0.84} flip opacity={0.88} />
      <Mast x={338} y={646} scale={0.5} opacity={0.78} />
      <Mast x={1262} y={646} scale={0.5} flip opacity={0.78} />
      <Mast x={442} y={612} scale={0.29} opacity={0.64} />
      <Mast x={1158} y={612} scale={0.29} flip opacity={0.64} />
      <Mast x={508} y={598} scale={0.17} opacity={0.48} />
      <Mast x={1092} y={598} scale={0.17} flip opacity={0.48} />

      {/* Ground depth vignette for crisp CTA legibility */}
      <rect y="580" width="1600" height="320" fill="url(#hero-floor)" />
    </svg>
  )
}
