import type * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] border px-2 py-0.5 text-meta font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-ink text-surface",
        secondary: "border-border bg-paper text-ink",
        outline: "border-line-strong bg-surface text-body",
        accent: "border-transparent bg-electric/10 text-electric-deep",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
)

function Badge({
  className,
  variant = "secondary",
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
