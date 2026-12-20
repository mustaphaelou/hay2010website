import type * as React from "react"
import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "rounded-[var(--radius-control)] bg-line/70 motion-safe:animate-pulse",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
