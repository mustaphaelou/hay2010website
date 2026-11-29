import { type ComponentPropsWithoutRef } from "react"

import { cn } from "@/lib/utils"

/**
 * Local copy of the upstream Magic UI Marquee. `className`, `reverse`,
 * `vertical` and `repeat` are part of that registry API and are kept so future
 * registry updates stay a clean copy; today the Accueil uses only
 * `pauseOnHover` and `repeat={2}` (one track plus its decorative clone).
 */
interface MarqueeProps extends ComponentPropsWithoutRef<"div"> {
  /**
   * Optional CSS class name to apply custom styles
   */
  className?: string
  /**
   * Whether to reverse the animation direction
   * @default false
   */
  reverse?: boolean
  /**
   * Whether to pause the animation on hover
   * @default false
   */
  pauseOnHover?: boolean
  /**
   * Content to be displayed in the marquee
   */
  children: React.ReactNode
  /**
   * Whether to animate vertically instead of horizontally
   * @default false
   */
  vertical?: boolean
  /**
   * Number of times to repeat the content
   * @default 4
   */
  repeat?: number
}

export function Marquee({
  className,
  reverse = false,
  pauseOnHover = false,
  children,
  vertical = false,
  repeat = 4,
  ...props
}: MarqueeProps) {
  return (
    <div
      {...props}
      className={cn(
        "group flex gap-(--gap) overflow-hidden p-2 [--duration:40s] [--gap:1rem]",
        {
          "flex-row": !vertical,
          "flex-col": vertical,
        },
        className
      )}
    >
      {Array(repeat)
        .fill(0)
        .map((_, i) => (
          <div
            key={i}
            /*
             * Local adaptation (#68/#71): every track after the first repeats
             * the same content, so it is a decorative clone. Keep it out of the
             * accessibility tree and mark it for the reduced-motion stylesheet,
             * which hides the clones and centres the unique set.
             */
            aria-hidden={i > 0 ? "true" : undefined}
            data-marquee-track={i > 0 ? "clone" : "primary"}
            className={cn("flex shrink-0 justify-around gap-(--gap)", {
              "animate-marquee flex-row": !vertical,
              "animate-marquee-vertical flex-col": vertical,
              "group-hover:[animation-play-state:paused]": pauseOnHover,
              "[animation-direction:reverse]": reverse,
            })}
          >
            {children}
          </div>
        ))}
    </div>
  )
}
