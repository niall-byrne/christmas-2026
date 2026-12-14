import type { ComponentProps, CSSProperties } from "react"
import { cn } from "cn"

export function ScrollArea({
  className,
  style,
  maxHeight = "65dvh",
  label,
  ...props
}: ComponentProps<"div"> & {
  maxHeight?: CSSProperties["maxHeight"]
  label: string
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "min-h-0 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]",
        className
      )}
      style={{ ...style, maxHeight }}
      {...props}
    />
  )
}
