/**
 * Original HAY2010 hero illustration (ADR-0009 §5).
 *
 * A cinematic, code-drawn dusk scene — a receding avenue of public lighting
 * masts, a horizon glow and a faint network pylon silhouette. It is clearly an
 * illustration, never a photograph or a placeholder for real work. When the
 * content seam publishes a rights-cleared photograph the hero renders that
 * `<Image>` instead and this scene is not mounted.
 *
 * It is decorative (`aria-hidden`) because the headline and proof line carry
 * the meaning. The SVG only uses transform/opacity-free static gradients, so
 * it adds no motion, no requests and no layout shift.
 */

function Mast({
  x,
  y,
  scale,
  flip = false,
}: {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly flip?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path
        d="M0 0 V-340 Q0 -470 118 -470 H236"
        fill="none"
        stroke="var(--color-surface)"
        strokeOpacity=".52"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <ellipse cx="236" cy="-470" rx="48" ry="12" fill="var(--color-surface)" />
      <ellipse cx="236" cy="-470" rx="190" ry="132" fill="url(#hero-lamp)" />
      <path
        d="M190 -458 H282 L430 140 H56 Z"
        fill="var(--color-surface)"
        opacity=".055"
      />
      <path
        d="M-14 0 H14"
        stroke="var(--color-surface)"
        strokeOpacity=".4"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </g>
  )
}

function Pylon({ x, y, scale }: { readonly x: number; readonly y: number; readonly scale: number }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke="var(--color-surface)"
      strokeOpacity=".3"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M-12 0 H12 L7 -128 H-7 Z" />
      <path d="M-28 -92 H28 M28 -92 L38 -98 H-38 Z" />
      <path d="M-20 -45 H20 M20 -45 L28 -51 H-28 Z" />
      <path d="M-7 -128 L-28 -92 M7 -128 L28 -92 M-12 0 L-28 -45 M12 0 L28 -45" strokeOpacity=".18" />
    </g>
  )
}

export function HomeHeroVisual() {
  const stars = [
    [120, 88, 1.2], [248, 138, 0.9], [410, 72, 1.4], [560, 168, 0.8],
    [700, 96, 1.1], [880, 60, 1.3], [1040, 144, 0.9], [1210, 82, 1.5],
    [1370, 178, 0.8], [1490, 104, 1.2], [200, 238, 0.8], [1310, 260, 0.9],
    [480, 230, 0.7], [1110, 222, 0.8],
  ] as const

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
          <stop offset="48%" stopColor="var(--color-ink)" />
          <stop offset="72%" stopColor="var(--color-electric-deep)" stopOpacity=".72" />
          <stop offset="100%" stopColor="var(--color-ink)" />
        </linearGradient>
        <radialGradient id="hero-horizon" cx="50%" cy="72%" r="58%">
          <stop offset="0%" stopColor="var(--color-electric)" stopOpacity=".55" />
          <stop offset="38%" stopColor="var(--color-electric-deep)" stopOpacity=".34" />
          <stop offset="100%" stopColor="var(--color-ink)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hero-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--color-surface)" stopOpacity=".95" />
          <stop offset="34%" stopColor="var(--color-electric)" stopOpacity=".7" />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-ink)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--color-ink)" stopOpacity=".82" />
        </linearGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#hero-sky)" />
      <rect width="1600" height="900" fill="url(#hero-horizon)" />

      <g fill="var(--color-surface)">
        {stars.map(([cx, cy, r], index) => (
          <circle key={index} cx={cx} cy={cy} r={r} opacity=".45" />
        ))}
      </g>

      {/* Distant city/réseau silhouette, well below the copy. */}
      <g fill="var(--color-ink)" opacity=".68">
        <path d="M0 640 V588 H52 V612 H98 V566 H148 V608 H214 V592 H278 V630 H344 V606 H402 V640 Z" />
        <path d="M1190 640 V610 H1244 V580 H1304 V596 H1360 V556 H1418 V612 H1470 V586 H1536 V622 H1600 V640 Z" />
      </g>
      <g stroke="var(--color-surface)" strokeOpacity=".14" strokeWidth="1.5">
        <path d="M0 640 H1600" />
        <path d="M0 656 H1600" />
        <path d="M0 676 H1600" />
      </g>

      <Pylon x={430} y={642} scale={0.86} />
      <Pylon x={1188} y={642} scale={0.72} />

      {/* Perspective ground grid converging on the horizon. */}
      <g stroke="var(--color-surface)" strokeOpacity=".09" strokeWidth="1.2">
        <path d="M800 610 L-120 900 M800 610 L80 900 M800 610 L300 900 M800 610 L520 900 M800 610 L680 900 M800 610 L760 900 M800 610 L840 900 M800 610 L920 900 M800 610 L1080 900 M800 610 L1300 900 M800 610 L1520 900 M800 610 L1720 900" />
        <path d="M0 720 H1600 M0 762 H1600 M0 812 H1600 M0 872 H1600" strokeOpacity=".07" />
      </g>
      <path d="M610 900 L754 630 H846 L990 900 Z" fill="var(--color-ink)" opacity=".38" />
      <g stroke="var(--color-electric)" strokeOpacity=".48" strokeWidth="2">
        <path d="M610 900 L754 630" />
        <path d="M990 900 L846 630" />
      </g>
      <g stroke="var(--color-surface)" strokeOpacity=".16" strokeWidth="1.2">
        <path d="M684 838 H916 M718 776 H882 M744 718 H856" strokeDasharray="16 14" />
      </g>

      {/* Receding rows of public-lighting masts. */}
      <Mast x={-10} y={900} scale={1.5} />
      <Mast x={1610} y={900} scale={1.5} flip />
      <Mast x={202} y={730} scale={0.92} />
      <Mast x={1398} y={730} scale={0.92} flip />
      <Mast x={334} y={664} scale={0.57} />
      <Mast x={1266} y={664} scale={0.57} flip />
      <Mast x={414} y={635} scale={0.34} />
      <Mast x={1186} y={635} scale={0.34} flip />
      <Mast x={456} y={622} scale={0.2} />
      <Mast x={1144} y={622} scale={0.2} flip />

      <rect y="600" width="1600" height="300" fill="url(#hero-floor)" />
    </svg>
  )
}
