"use client";

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";

import { cn } from "./utils";

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  // allow passing a `data-color` prop to control color variants: 'green' | 'yellow' | 'red' | 'accent' | default
  const color = (props as any)["data-color"] as string | undefined;
  const rootColorClass =
    color === "red"
      ? "bg-red-500/20"
      : color === "yellow"
      ? "bg-amber-300/30"
      : color === "green"
      ? "bg-emerald-200/30"
      : "bg-primary/20";
  const indicatorColorClass =
    color === "red" ? "bg-red-500" : color === "yellow" ? "bg-amber-400" : color === "green" ? "bg-emerald-500" : "bg-primary";

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      className={cn(
        `${rootColorClass} relative h-2 w-full overflow-hidden rounded-full`,
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={`${indicatorColorClass} h-full w-full flex-1 transition-all`}
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
