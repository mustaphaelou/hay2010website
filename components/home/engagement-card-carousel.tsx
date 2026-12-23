import { CardCarousel } from "@/components/site/card-carousel"
import { FeatureCard } from "@/components/site/feature-card"
import type { EngagementsBlock } from "@/lib/content/types"

/**
 * Accueil engagements as image-led cards on the paper proof band.
 *
 * The three code-owned engagement items come from the content seam. Each card
 * carries an original decorative vector scene (inspection, lockout-prevention
 * or milestones), its title, the approved body and two real routes: Contact
 * as the solid primary and Réalisations as the light secondary. The scenes are
 * illustrations, never photographs or proof of a specific project.
 */
const CARD_LABELS = {
  eyebrow: "Engagement",
  contact: "Nous contacter",
  realisations: "Voir nos réalisations",
} as const

type EngagementKind = "quality" | "safety" | "deadline" | "generic"

function kindForTitle(title: string): EngagementKind {
  const key = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
  if (key.includes("qualit")) return "quality"
  if (key.includes("secur")) return "safety"
  if (key.includes("delai")) return "deadline"
  return "generic"
}

const INK = "var(--color-ink)"
const SURFACE = "var(--color-surface)"
const ELECTRIC = "var(--color-electric)"

function SceneDefs({
  skyId,
  glowId,
}: {
  readonly skyId: string
  readonly glowId: string
}) {
  return (
    <defs>
      <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={INK} />
        <stop
          offset="44%"
          stopColor="var(--color-electric-deep)"
          stopOpacity=".72"
        />
        <stop offset="76%" stopColor={ELECTRIC} stopOpacity=".42" />
        <stop offset="100%" stopColor={INK} />
      </linearGradient>
      <radialGradient id={glowId} cx="54%" cy="46%" r="60%">
        <stop offset="0%" stopColor={ELECTRIC} stopOpacity=".74" />
        <stop
          offset="44%"
          stopColor="var(--color-electric-deep)"
          stopOpacity=".44"
        />
        <stop offset="100%" stopColor={INK} stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

function BaseScene({
  skyId,
  glowId,
}: {
  readonly skyId: string
  readonly glowId: string
}) {
  return (
    <>
      <rect width="960" height="540" fill={INK} />
      <rect width="960" height="540" fill={`url(#${skyId})`} />
      <rect width="960" height="540" fill={`url(#${glowId})`} />
      <g stroke={SURFACE} strokeOpacity=".055" strokeWidth="1">
        {Array.from({ length: 17 }, (_, index) => (
          <path key={`v-${index}`} d={`M${index * 60} 0 V540`} />
        ))}
        {Array.from({ length: 10 }, (_, index) => (
          <path key={`h-${index}`} d={`M0 ${index * 60} H960`} />
        ))}
      </g>
      <g stroke={SURFACE} strokeOpacity=".09" strokeWidth="1">
        <path d="M0 444 H960" />
        <path d="M0 476 H960" />
      </g>
    </>
  )
}

function QualityScene() {
  const rows = [0, 1, 2]
  const columns = [0, 1, 2, 3, 4]

  return (
    <g>
      <rect
        x="396"
        y="48"
        width="360"
        height="364"
        rx="16"
        fill={INK}
        fillOpacity=".84"
        stroke={SURFACE}
        strokeOpacity=".3"
        strokeWidth="2.5"
      />
      <rect
        x="420"
        y="72"
        width="312"
        height="16"
        rx="3"
        fill={SURFACE}
        fillOpacity=".08"
      />
      <path
        d="M420 100 H732"
        stroke={ELECTRIC}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill={SURFACE} fillOpacity=".45">
        <rect x="422" y="79" width="42" height="3" rx="1.5" />
        <rect x="474" y="79" width="24" height="3" rx="1.5" />
      </g>

      {rows.map((row) =>
        columns.map((column) => {
          const x = 420 + column * 63
          const y = 128 + row * 86
          const active = (row + column) % 4 === 0
          return (
            <g key={`${row}-${column}`}>
              <rect
                x={x}
                y={y}
                width="44"
                height="66"
                rx="3"
                fill={SURFACE}
                fillOpacity=".055"
                stroke={SURFACE}
                strokeOpacity=".22"
              />
              <rect
                x={x + 11}
                y={y + 11}
                width="22"
                height="32"
                rx="2"
                fill={active ? ELECTRIC : SURFACE}
                fillOpacity={active ? ".92" : ".42"}
              />
              <circle
                cx={x + 22}
                cy={y + 53}
                r="2.5"
                fill={active ? ELECTRIC : SURFACE}
                fillOpacity={active ? "1" : ".35"}
              />
            </g>
          )
        })
      )}

      <g
        stroke={SURFACE}
        strokeOpacity=".28"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M438 412 C438 446 416 452 416 496" />
        <path d="M506 412 C506 442 534 452 534 500" />
        <path d="M634 412 C634 450 604 456 604 500" />
        <path d="M714 412 C714 438 742 450 742 500" />
      </g>
      <g fill={ELECTRIC}>
        <circle cx="416" cy="496" r="3.5" />
        <circle cx="742" cy="500" r="3.5" />
      </g>

      {/* Inspection lens over the right-hand breakers. */}
      <circle
        cx="724"
        cy="222"
        r="138"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".2"
      />
      <circle
        cx="724"
        cy="222"
        r="112"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".72"
        strokeWidth="2.5"
        strokeDasharray="260 444"
        strokeLinecap="round"
        transform="rotate(-52 724 222)"
      />
      <circle
        cx="724"
        cy="222"
        r="138"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".22"
        strokeDasharray="2 9"
      />
      <g
        stroke={SURFACE}
        strokeOpacity=".36"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        <path d="M724 76 V94" />
        <path d="M724 350 V368" />
        <path d="M578 222 H596" />
        <path d="M852 222 H870" />
      </g>
      <circle cx="806" cy="112" r="28" fill={ELECTRIC} />
      <circle
        cx="806"
        cy="112"
        r="36"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".35"
      />
      <path
        d="M794 112 L803 121 L820 102"
        fill="none"
        stroke={SURFACE}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  )
}

function SafetyScene() {
  return (
    <g>
      <circle
        cx="560"
        cy="218"
        r="208"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".12"
      />
      <circle
        cx="560"
        cy="218"
        r="166"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".34"
        strokeWidth="2.5"
        strokeDasharray="4 12"
        strokeLinecap="round"
      />
      <path
        d="M553 10 A208 208 0 0 1 738 104"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".7"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill={ELECTRIC}>
        <circle cx="745" cy="108" r="4" />
        <circle cx="368" cy="204" r="3" />
      </g>
      <g fill={SURFACE} fillOpacity=".45">
        <circle cx="780" cy="278" r="2" />
        <circle cx="338" cy="126" r="2" />
        <circle cx="744" cy="138" r="1.6" />
        <circle cx="398" cy="72" r="1.6" />
      </g>

      {/* Padlock: the visual shorthand for lockout / prevention. */}
      <path
        d="M510 204 V160 a50 50 0 0 1 100 0 V204"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".62"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M604 202 V160 a44 44 0 0 0 -34 -43"
        fill="none"
        stroke={ELECTRIC}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect
        x="466"
        y="200"
        width="188"
        height="152"
        rx="24"
        fill={INK}
        fillOpacity=".88"
        stroke={SURFACE}
        strokeOpacity=".34"
        strokeWidth="2.5"
      />
      <rect
        x="488"
        y="224"
        width="144"
        height="96"
        rx="14"
        fill={SURFACE}
        fillOpacity=".05"
        stroke={SURFACE}
        strokeOpacity=".12"
      />
      <circle cx="560" cy="262" r="15" fill={SURFACE} fillOpacity=".92" />
      <rect
        x="552"
        y="268"
        width="16"
        height="40"
        rx="8"
        fill={SURFACE}
        fillOpacity=".92"
      />
      <rect x="526" y="318" width="68" height="4" rx="2" fill={ELECTRIC} />

      <g
        stroke={ELECTRIC}
        strokeOpacity=".55"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M472 352 C416 380 420 432 348 452" />
        <path d="M648 352 C704 380 700 432 772 452" />
      </g>
      <g fill={ELECTRIC}>
        <circle cx="348" cy="452" r="3.5" />
        <circle cx="772" cy="452" r="3.5" />
      </g>
      <g stroke={SURFACE} strokeOpacity=".14" strokeWidth="1">
        <path d="M248 412 H726" />
        <path d="M302 442 H682" />
      </g>
    </g>
  )
}

function DeadlineScene() {
  const nodes = [
    [304, 330],
    [438, 300],
    [574, 314],
    [706, 300],
    [842, 268],
  ] as const
  const ticks = Array.from({ length: 12 }, (_, index) => {
    const angle = (index * 30 * Math.PI) / 180
    const inner = index % 3 === 0 ? 82 : 87
    const outer = 95
    return {
      x1: 576 + Math.cos(angle) * inner,
      y1: 192 + Math.sin(angle) * inner,
      x2: 576 + Math.cos(angle) * outer,
      y2: 192 + Math.sin(angle) * outer,
    }
  })

  return (
    <g>
      {/* Planning rows. */}
      <g>
        <rect
          x="286"
          y="110"
          width="136"
          height="18"
          rx="9"
          fill={SURFACE}
          fillOpacity=".15"
        />
        <rect
          x="312"
          y="152"
          width="106"
          height="18"
          rx="9"
          fill={ELECTRIC}
          fillOpacity=".7"
        />
        <rect
          x="336"
          y="194"
          width="74"
          height="18"
          rx="9"
          fill={SURFACE}
          fillOpacity=".12"
        />
        <circle cx="300" cy="119" r="3" fill={SURFACE} fillOpacity=".5" />
        <circle cx="326" cy="161" r="3" fill={SURFACE} />
        <circle cx="350" cy="203" r="3" fill={SURFACE} fillOpacity=".45" />
      </g>

      {/* Clock dial. */}
      <circle
        cx="576"
        cy="192"
        r="124"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".12"
      />
      <circle
        cx="576"
        cy="192"
        r="104"
        fill={INK}
        fillOpacity=".78"
        stroke={SURFACE}
        strokeOpacity=".3"
        strokeWidth="2.5"
      />
      <circle
        cx="576"
        cy="192"
        r="125"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".72"
        strokeWidth="3"
        strokeDasharray="158 630"
        strokeLinecap="round"
        transform="rotate(-96 576 192)"
      />
      <g
        stroke={SURFACE}
        strokeOpacity=".58"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        {ticks.map((tick, index) => (
          <path
            key={index}
            d={`M${tick.x1} ${tick.y1} L${tick.x2} ${tick.y2}`}
          />
        ))}
      </g>
      <path
        d="M576 192 L576 124"
        stroke={SURFACE}
        strokeOpacity=".85"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M576 192 L616 214"
        stroke={SURFACE}
        strokeOpacity=".92"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="576" cy="192" r="8" fill={ELECTRIC} />
      <circle
        cx="576"
        cy="192"
        r="15"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".35"
      />

      {/* Milestone path. */}
      <path
        d="M304 330 C392 310 466 292 574 314 S756 302 842 268"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".72"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {nodes.map(([x, y], index) => (
        <g key={`${x}-${y}`}>
          <circle
            cx={x}
            cy={y}
            r={index === 2 ? 10 : 8}
            fill="none"
            stroke={ELECTRIC}
            strokeOpacity=".5"
          />
          <circle cx={x} cy={y} r={index === 2 ? 4.5 : 3.6} fill={SURFACE} />
        </g>
      ))}
      <g fill={SURFACE} fillOpacity=".42">
        <circle cx="760" cy="136" r="2" />
        <circle cx="834" cy="124" r="1.5" />
        <circle cx="438" cy="62" r="1.5" />
        <circle cx="888" cy="356" r="1.6" />
      </g>
    </g>
  )
}

function GenericScene() {
  return (
    <g>
      <circle
        cx="600"
        cy="204"
        r="150"
        fill="none"
        stroke={SURFACE}
        strokeOpacity=".12"
      />
      <circle
        cx="600"
        cy="204"
        r="104"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".28"
        strokeDasharray="4 11"
      />
      <path
        d="M322 330 L448 196 L570 270 L716 124 L812 228"
        fill="none"
        stroke={ELECTRIC}
        strokeOpacity=".74"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [322, 330],
        [448, 196],
        [570, 270],
        [716, 124],
        [812, 228],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle
            cx={x}
            cy={y}
            r="8"
            fill="none"
            stroke={ELECTRIC}
            strokeOpacity=".5"
          />
          <circle cx={x} cy={y} r="3.6" fill={SURFACE} />
        </g>
      ))}
    </g>
  )
}

function EngagementVisual({
  kind,
  index,
}: {
  readonly kind: EngagementKind
  readonly index: number
}) {
  const prefix = `engagement-${kind}-${index}`
  const skyId = `${prefix}-sky`
  const glowId = `${prefix}-glow`

  return (
    <svg
      viewBox="0 0 960 540"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className="size-full"
    >
      <SceneDefs skyId={skyId} glowId={glowId} />
      <BaseScene skyId={skyId} glowId={glowId} />
      {kind === "quality" ? <QualityScene /> : null}
      {kind === "safety" ? <SafetyScene /> : null}
      {kind === "deadline" ? <DeadlineScene /> : null}
      {kind === "generic" ? <GenericScene /> : null}
    </svg>
  )
}

export function EngagementCardCarousel({
  items,
  headingLevel = 3,
  className,
}: {
  readonly items: EngagementsBlock["items"]
  readonly headingLevel?: 2 | 3
  readonly className?: string
}) {
  if (items.length === 0) return null

  return (
    <CardCarousel
      ariaLabel="Engagements"
      items={items.map((item, index) => ({
        id: `${kindForTitle(item.title)}-${index}`,
        label: item.title,
      }))}
      className={className}
    >
      {items.map((item, index) => (
        <FeatureCard
          key={`${item.title}-${index}`}
          eyebrow={`${CARD_LABELS.eyebrow} · ${String(index + 1).padStart(2, "0")}`}
          title={item.title}
          description={item.body}
          headingLevel={headingLevel}
          visual={
            <EngagementVisual kind={kindForTitle(item.title)} index={index} />
          }
          actions={[
            {
              label: CARD_LABELS.contact,
              href: "/contact",
              emphasis: "primary",
              ariaLabel: `${CARD_LABELS.contact} : ${item.title}`,
            },
            {
              label: CARD_LABELS.realisations,
              href: "/realisations",
              emphasis: "secondary",
              ariaLabel: `${CARD_LABELS.realisations} : ${item.title}`,
            },
          ]}
        />
      ))}
    </CardCarousel>
  )
}
