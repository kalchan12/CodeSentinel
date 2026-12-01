import type { ScanStatus, Severity } from "@codesentinel/shared";
import { SEVERITY_STYLES } from "@codesentinel/shared";

export const SCAN_STATUS_LABELS: Record<ScanStatus, string> = {
  pending: "Pending",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  canceled: "Canceled",
};

export const SCAN_STATUS_STYLES: Record<ScanStatus, string> = {
  pending: "bg-surface-2 text-muted-foreground border border-border",
  running: "bg-secondary/15 text-secondary border border-secondary/30",
  completed: "bg-success/15 text-success border border-success/30",
  failed: "bg-critical/15 text-critical border border-critical/30",
  canceled: "bg-surface-2 text-muted-foreground border border-border",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  info: "Info",
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

/** Authoritative DESIGN.md severity classes for dots, text, bars, badges, and borders. */
export const SEVERITY_DOT_CLASSES: Record<Severity, string> = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-low",
  info: "bg-muted-foreground",
};

export const SEVERITY_TEXT_CLASSES: Record<Severity, string> = {
  critical: "text-critical",
  high: "text-high",
  medium: "text-medium",
  low: "text-low",
  info: "text-muted-foreground",
};

export const SEVERITY_BAR_CLASSES: Record<Severity, string> = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-low",
  info: "bg-muted-foreground/60",
};

export const SEVERITY_BADGE_CLASSES: Record<Severity, string> = SEVERITY_STYLES;

export const SEVERITY_BORDER_CLASSES: Record<Severity, string> = {
  critical: "border-l-2 border-l-critical",
  high: "border-l-2 border-l-high",
  medium: "border-l-2 border-l-medium",
  low: "border-l-2 border-l-low",
  info: "border-l-2 border-l-border",
};

export function severityClass(severity: Severity): string {
  return SEVERITY_STYLES[severity];
}

export function formatLine(findingLocation: {
  file: string;
  line_start: number | null;
  line_end: number | null;
}): string {
  const file = findingLocation.file || "<unknown>";
  if (findingLocation.line_start != null) {
    return `${file}:${findingLocation.line_start}`;
  }
  return file;
}

export function formatRiskScore(score: number | null | undefined): string {
  if (score == null) return "—";
  return score.toFixed(0);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return date.toLocaleString();
}