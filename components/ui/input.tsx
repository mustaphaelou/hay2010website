import type * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

export type InputSurface = "paper" | "white"

const INPUT_SURFACE_CLASSES: Record<InputSurface, string> = {
  paper:
    "border-transparent bg-paper hover:border-line-strong focus-visible:border-ink focus-visible:outline-electric",
  white:
    "border-input bg-surface hover:border-subtle focus-visible:border-ink focus-visible:outline-electric",
}

function Input({
  className,
  type,
  surface = "paper",
  ...props
}: React.ComponentProps<"input"> & { surface?: InputSurface }) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-surface={surface}
      className={cn(
        "min-h-11 w-full min-w-0 rounded-[var(--radius-control)] border px-3.5 py-2 text-base text-ink transition-[background-color,border-color,box-shadow] duration-150 ease-out placeholder:text-subtle disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-paper disabled:opacity-60 aria-invalid:border-destructive sm:text-sm",
        INPUT_SURFACE_CLASSES[surface],
        className
      )}
      {...props}
    />
  )
}

export { Input }
