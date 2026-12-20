import type * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "min-h-11 w-full min-w-0 rounded-[var(--radius-control)] border border-input bg-surface px-3.5 py-2 text-sm text-ink transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-subtle focus-visible:border-electric focus-visible:outline-electric disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-paper disabled:opacity-60 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
