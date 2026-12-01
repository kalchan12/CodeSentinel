import * as React from "react";
import type { Severity } from "@codesentinel/shared";
import {
  AlertCircle,
  AlertTriangle,
  CircleDot,
  Info,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";

import { SEVERITY_BADGE_CLASSES, SEVERITY_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

export const SEVERITY_ICONS: Record<Severity, LucideIcon> = {
  critical: ShieldAlert,
  high: AlertTriangle,
  medium: AlertCircle,
  low: Info,
  info: CircleDot,
};

export interface SeverityBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  severity: Severity;
  showIcon?: boolean;
  uppercase?: boolean;
  size?: "sm" | "default";
}

export function SeverityBadge({
  severity,
  showIcon = true,
  uppercase = false,
  size = "default",
  className,
  children,
  ...props
}: SeverityBadgeProps) {
  const Icon = SEVERITY_ICONS[severity];
  const label = children ?? SEVERITY_LABELS[severity];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border font-mono font-semibold tracking-wide whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[10px] leading-tight" : "px-2.5 py-0.5 text-xs",
        uppercase && "uppercase",
        SEVERITY_BADGE_CLASSES[severity],
        className
      )}
      {...props}
    >
      {showIcon && (
        <Icon
          aria-hidden="true"
          className={cn("shrink-0", size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")}
        />
      )}
      <span>{label}</span>
    </span>
  );
}
