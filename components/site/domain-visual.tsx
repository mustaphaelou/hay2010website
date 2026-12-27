import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * Original, code-drawn HAY2010 illustrations (ADR-0009 §5).
 *
 * These are deliberately stylised vector scenes, not photographs: they give
 * the feature cards and hero a cinematic visual field without inventing
 * "real" projects, sites, people or client work. The content-led cards keep
 * their own titles and claims, and the decorative scenes are hidden from the
 * accessibility tree because they carry no information the copy does not.
 *
 * Each domain has its own motif — street lighting, a CFO/CFA panel, a lattice
 * network, a solar field, an equipment stack — and an unknown slug falls back
 * to the neutral network grid. No Tesla asset is used or imitated.
 */

const KNOWN_SLUGS = [
  "electricite-reseaux",
  "eclairage",
  "energies-renouvelables",
  "fourniture-integration-solutions-techniques",
  "froid-climatisation",
  "maintenance-renovation",
] as const

type KnownSlug = (typeof KNOWN_SLUGS)[number]

function isKnown(slug: string): slug is KnownSlug {
  return (KNOWN_SLUGS as readonly string[]).includes(slug)
}

/** Soft electric horizon used by every panel. */
function Glow({ id }: { readonly id: string }) {
  return (
    <radialGradient id={id} cx="54%" cy="56%" r="64%">
      <stop offset="0%" stopColor="var(--color-electric)" stopOpacity=".82" />
      <stop
        offset="42%"
        stopColor="var(--color-electric-deep)"
        stopOpacity=".52"
      />
      <stop offset="100%" stopColor="var(--color-ink)" stopOpacity="0" />
    </radialGradient>
  )
}

function Lamp({
  x,
  y,
  scale,
  flip = false,
  glowId,
}: {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly flip?: boolean
  readonly glowId: string
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path
        d="M0 0 V-150 Q0 -214 58 -214 H104"
        fill="none"
        stroke="var(--color-surface)"
        strokeOpacity=".82"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <ellipse cx="104" cy="-214" rx="26" ry="7.5" fill="var(--color-surface)" />
      <ellipse
        cx="104"
        cy="-214"
        rx="88"
        ry="64"
        fill={`url(#${glowId})`}
        opacity=".95"
      />
      <path
        d="M78 -208 H130 L182 34 H26 Z"
        fill="var(--color-surface)"
        opacity=".12"
      />
    </g>
  )
}

function LightingScene({
  glowId,
  lampId,
}: {
  readonly glowId: string
  readonly lampId: string
}) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g stroke="var(--color-surface)" strokeOpacity=".1" strokeWidth="1">
        <path d="M0 300 H640" />
        <path d="M0 330 H640" />
        <path d="M0 366 H640" />
      </g>
      <path
        d="M178 480 L300 286 H340 L462 480 Z"
        fill="var(--color-ink)"
        opacity=".7"
      />
      <g stroke="var(--color-electric)" strokeOpacity=".55" strokeWidth="2">
        <path d="M224 480 L312 293" />
        <path d="M416 480 L328 293" />
        <path d="M316 293 L324 293" strokeOpacity=".3" />
      </g>
      <g stroke="var(--color-surface)" strokeOpacity=".22" strokeWidth="1">
        <path d="M267 430 L300 380 M373 430 L340 380" />
        <path d="M229 390 L375 390 M196 350 L408 350 M250 326 L370 326" />
      </g>
      <Lamp x={64} y={480} scale={1.2} glowId={lampId} />
      <Lamp x={576} y={480} scale={1.2} flip glowId={lampId} />
      <Lamp x={166} y={372} scale={0.68} glowId={lampId} />
      <Lamp x={474} y={372} scale={0.68} flip glowId={lampId} />
      <Lamp x={234} y={318} scale={0.37} glowId={lampId} />
      <Lamp x={406} y={318} scale={0.37} flip glowId={lampId} />
      <g fill="var(--color-surface)">
        <circle cx="76" cy="78" r="1.3" opacity=".5" />
        <circle cx="207" cy="48" r="1" opacity=".4" />
        <circle cx="359" cy="92" r="1.4" opacity=".42" />
        <circle cx="494" cy="58" r="1" opacity=".5" />
        <circle cx="586" cy="132" r="1.3" opacity=".36" />
        <circle cx="126" cy="154" r="0.9" opacity=".35" />
      </g>
    </>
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
      strokeOpacity=".55"
      strokeWidth="2.2"
      strokeLinejoin="round"
    >
      <path d="M-15 0 H15 L8 -162 H-8 Z" />
      <path d="M-8 -162 L-38 -170 M8 -162 L38 -170" />
      <path d="M-28 -112 H28 L38 -118 H-38 Z" />
      <path d="M-20 -62 H20 L28 -68 H-28 Z" />
      <path d="M-12 -22 H12 M-9 -40 H9 M-6 -78 H6 M-5 -98 H5 M-4 -134 H4" />
      <path d="M-15 0 L8 -162 M15 0 L-8 -162" strokeOpacity=".22" />
      <path d="M-12 -22 L-5 -98 M12 -22 L5 -98" strokeOpacity=".22" />
    </g>
  )
}

function NetworkScene({ glowId }: { readonly glowId: string }) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g fill="var(--color-surface)" fillOpacity=".2">
        {Array.from({ length: 33 }, (_, i) => (
          <circle key={i} cx={22 + (i % 11) * 60} cy={30 + Math.floor(i / 11) * 46} r="1.2" />
        ))}
      </g>
      <g fill="none" stroke="var(--color-electric)" strokeOpacity=".7" strokeWidth="1.6">
        <path d="M-20 150 Q154 236 300 196 T660 218" />
        <path d="M-20 162 Q160 246 300 204 T660 228" strokeOpacity=".32" />
        <path d="M-20 86 Q190 110 320 142 T660 120" strokeOpacity=".45" />
      </g>
      <Pylon x={170} y={430} scale={1.55} />
      <Pylon x={470} y={368} scale={0.88} />
      <g stroke="var(--color-surface)" strokeOpacity=".16" strokeWidth="1">
        <path d="M0 400 H640" />
        <path d="M0 426 H640" />
        <path d="M0 456 H640" />
      </g>
      <g fill="none" stroke="var(--color-electric)" strokeOpacity=".55" strokeWidth="2">
        <path d="M40 480 C140 430 240 430 322 462 S532 452 604 480" />
        <path d="M40 480 C150 452 230 460 304 480" strokeOpacity=".25" />
      </g>
      <g fill="var(--color-electric)">
        <circle cx="322" cy="462" r="4" />
        <circle cx="146" cy="453" r="3" />
        <circle cx="514" cy="453" r="3" />
      </g>
      <circle cx="330" cy="180" r="3" fill="var(--color-surface)" />
      <circle cx="330" cy="180" r="14" fill="none" stroke="var(--color-electric)" strokeOpacity=".5" />
    </>
  )
}

function SolarScene({ glowId }: { readonly glowId: string }) {
  const rows = [0, 1, 2]
  const cols = Array.from({ length: 5 }, (_, i) => i)

  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <circle cx="492" cy="126" r="64" fill="var(--color-electric)" fillOpacity=".16" />
      <circle cx="492" cy="126" r="39" fill="var(--color-surface)" fillOpacity=".88" />
      <circle cx="492" cy="126" r="110" fill="none" stroke="var(--color-surface)" strokeOpacity=".12" />
      <circle cx="492" cy="126" r="160" fill="none" stroke="var(--color-surface)" strokeOpacity=".08" />
      <path d="M0 316 H640" stroke="var(--color-surface)" strokeOpacity=".18" />
      {rows.map((row) => {
        const baseY = 352 + row * 42
        return (
          <g key={row} transform={`translate(${30 - row * 28} ${baseY}) skewX(-22)`}>
            {cols.map((col) => (
              <g key={col} transform={`translate(${col * 124} 0)`}>
                <rect
                  width="112"
                  height={30 + row * 8}
                  rx="2"
                  fill="var(--color-ink)"
                  stroke="var(--color-surface)"
                  strokeOpacity=".4"
                />
                <g stroke="var(--color-electric)" strokeOpacity=".65" strokeWidth="1.2">
                  <path d={`M0 ${14 + row * 3} H112`} />
                  <path d={`M0 ${24 + row * 5} H112`} />
                  <path d="M37 0 V30" />
                  <path d="M75 0 V30" />
                </g>
              </g>
            ))}
          </g>
        )
      })}
      <g stroke="var(--color-surface)" strokeOpacity=".24" strokeWidth="1">
        <path d="M84 376 L64 480" />
        <path d="M556 376 L610 480" />
      </g>
    </>
  )
}

function EquipmentScene({ glowId }: { readonly glowId: string }) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g stroke="var(--color-surface)" strokeOpacity=".06">
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M0 ${40 + i * 48} H640`} />
        ))}
      </g>
      <g stroke="var(--color-surface)" strokeOpacity=".46" strokeWidth="2" strokeLinejoin="round">
        <path d="M136 268 L256 204 L376 268 L256 332 Z" fill="var(--color-ink)" />
        <path d="M136 268 V366 L256 430 V332 Z" fill="var(--color-ink)" />
        <path d="M376 268 V366 L256 430 V332 Z" fill="var(--color-electric-deep)" fillOpacity=".35" />
        <path d="M256 204 V142 L376 206 V268" fill="none" />
        <path d="M256 142 L136 206 V268" fill="none" />
        <path d="M256 142 L376 206 L256 270 L136 206 Z" fill="var(--color-surface)" fillOpacity=".07" />
        <path d="M136 206 L256 270 V332" strokeOpacity=".3" />
        <path d="M376 206 L256 270" strokeOpacity=".3" />
        <path d="M196 237 L256 268 V300" stroke="var(--color-electric)" strokeOpacity=".9" />
        <path d="M316 237 L256 268" stroke="var(--color-electric)" strokeOpacity=".9" />
      </g>
      <g>
        <circle cx="482" cy="314" r="60" fill="var(--color-ink)" stroke="var(--color-surface)" strokeOpacity=".42" strokeWidth="2" />
        <circle cx="482" cy="314" r="36" fill="none" stroke="var(--color-electric)" strokeOpacity=".82" strokeWidth="6" />
        <circle cx="482" cy="314" r="13" fill="var(--color-surface)" fillOpacity=".75" />
        <path d="M542 314 C588 314 590 384 544 390" fill="none" stroke="var(--color-surface)" strokeOpacity=".45" strokeWidth="2" />
      </g>
      <g fill="var(--color-surface)" fillOpacity=".9">
        <circle cx="136" cy="206" r="3" />
        <circle cx="376" cy="206" r="3" />
        <circle cx="256" cy="142" r="3" />
      </g>
      <rect x="190" y="360" width="32" height="4" rx="2" fill="var(--color-electric)" />
      <rect x="230" y="360" width="14" height="4" rx="2" fill="var(--color-surface)" fillOpacity=".45" />
    </>
  )
}

function CoolingScene({ glowId }: { readonly glowId: string }) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g stroke="var(--color-surface)" strokeOpacity=".08" strokeWidth="1">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M0 ${60 + i * 48} H640`} />
        ))}
      </g>
      <rect
        x="156"
        y="84"
        width="328"
        height="104"
        rx="14"
        fill="var(--color-ink)"
        stroke="var(--color-surface)"
        strokeOpacity=".4"
        strokeWidth="2"
      />
      <g stroke="var(--color-surface)" strokeOpacity=".35" strokeWidth="2">
        <path d="M188 128 H452" />
        <path d="M188 148 H452" />
      </g>
      <g
        fill="none"
        stroke="var(--color-electric)"
        strokeOpacity=".7"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <path d="M188 216 C220 256 188 292 220 328" />
        <path d="M290 216 C322 256 290 292 322 328" />
        <path d="M392 216 C424 256 392 292 424 328" />
      </g>
      <g transform="translate(492 340)">
        <circle r="64" fill="none" stroke="var(--color-surface)" strokeOpacity=".35" strokeWidth="2" />
        <circle r="44" fill="none" stroke="var(--color-electric)" strokeOpacity=".65" strokeWidth="5" />
        <g stroke="var(--color-surface)" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round">
          <path d="M0 -38 V38" />
          <path d="M-33 -19 L33 19" />
          <path d="M-33 19 L33 -19" />
        </g>
        <circle r="9" fill="var(--color-surface)" fillOpacity=".8" />
      </g>
    </>
  )
}

function MaintenanceScene({ glowId }: { readonly glowId: string }) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g stroke="var(--color-surface)" strokeOpacity=".06" strokeWidth="1">
        {Array.from({ length: 15 }, (_, i) => (
          <path key={`mv-${i}`} d={`M${i * 48} 0 V480`} />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <path key={`mh-${i}`} d={`M0 ${i * 48} H640`} />
        ))}
      </g>
      <g transform="translate(320 250)">
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x="-7"
            y="-118"
            width="14"
            height="28"
            rx="3"
            fill="var(--color-surface)"
            fillOpacity=".5"
            transform={`rotate(${i * 30})`}
          />
        ))}
        <circle
          r="94"
          fill="var(--color-ink)"
          stroke="var(--color-surface)"
          strokeOpacity=".45"
          strokeWidth="2"
        />
        <circle
          r="58"
          fill="none"
          stroke="var(--color-electric)"
          strokeOpacity=".8"
          strokeWidth="8"
        />
        <circle r="20" fill="var(--color-surface)" fillOpacity=".7" />
      </g>
      <g
        fill="none"
        stroke="var(--color-surface)"
        strokeOpacity=".48"
        strokeWidth="8"
        strokeLinecap="round"
      >
        <path d="M96 398 L214 344" />
        <path d="M214 344 A32 32 0 1 1 254 360" />
      </g>
      <g fill="none" stroke="var(--color-electric)" strokeWidth="5" strokeLinecap="round">
        <path d="M470 374 L500 404 L558 340" />
      </g>
    </>
  )
}

function NetworkGrid({ glowId }: { readonly glowId: string }) {
  return (
    <>
      <rect width="640" height="480" fill={`url(#${glowId})`} />
      <g stroke="var(--color-surface)" strokeOpacity=".14" strokeWidth="1">
        {Array.from({ length: 15 }, (_, i) => (
          <path key={`gv-${i}`} d={`M${i * 48} 0 V480`} />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <path key={`gh-${i}`} d={`M0 ${i * 48} H640`} />
        ))}
      </g>
      <g fill="none" stroke="var(--color-electric)" strokeWidth="2.5" strokeOpacity=".8">
        <path d="M96 360 L236 190 L404 286 L548 122" />
        <circle cx="96" cy="360" r="7" fill="var(--color-surface)" />
        <circle cx="236" cy="190" r="7" fill="var(--color-surface)" />
        <circle cx="404" cy="286" r="7" fill="var(--color-surface)" />
        <circle cx="548" cy="122" r="7" fill="var(--color-surface)" />
      </g>
    </>
  )
}

function sceneFor(
  slug: string,
  glowId: string,
  lampId: string
): ReactNode {
  if (!isKnown(slug)) return <NetworkGrid glowId={glowId} />
  switch (slug) {
    case "eclairage":
      return <LightingScene glowId={glowId} lampId={lampId} />
    case "electricite-reseaux":
      return <NetworkScene glowId={glowId} />
    case "energies-renouvelables":
      return <SolarScene glowId={glowId} />
    case "fourniture-integration-solutions-techniques":
      return <EquipmentScene glowId={glowId} />
    case "froid-climatisation":
      return <CoolingScene glowId={glowId} />
    case "maintenance-renovation":
      return <MaintenanceScene glowId={glowId} />
  }
}

export function DomainVisual({
  slug,
  className,
}: {
  /** The published Domaine slug; unknown slugs get the neutral grid motif. */
  readonly slug: string
  readonly className?: string
}) {
  const prefix = `dv-${slug.replace(/[^a-z0-9-]/giu, "-")}`
  const glowId = `${prefix}-glow`
  const lampId = `${prefix}-lamp`
  const skyId = `${prefix}-sky`

  return (
    <svg
      viewBox="0 0 640 480"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className={cn("size-full", className)}
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-ink)" />
          <stop
            offset="44%"
            stopColor="var(--color-electric-deep)"
            stopOpacity=".72"
          />
          <stop
            offset="76%"
            stopColor="var(--color-electric)"
            stopOpacity=".44"
          />
          <stop offset="100%" stopColor="var(--color-ink)" />
        </linearGradient>
        <Glow id={glowId} />
        <radialGradient id={lampId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--color-surface)" stopOpacity=".96" />
          <stop offset="34%" stopColor="var(--color-electric)" stopOpacity=".68" />
          <stop offset="100%" stopColor="var(--color-electric)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="640" height="480" fill="var(--color-ink)" />
      <rect width="640" height="480" fill={`url(#${skyId})`} />
      {sceneFor(slug, glowId, lampId)}
      <rect
        y="340"
        width="640"
        height="140"
        fill="var(--color-ink)"
        fillOpacity=".18"
      />
    </svg>
  )
}
