"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import type { Finding, FindingStatus, Project } from "@codesentinel/shared";
import { CATEGORY_LABELS } from "@codesentinel/shared";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Brain,
  CheckCircle2,
  CircleDot,
  Copy,
  Eye,
  Info,
  Loader2,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeverityBadge } from "@/components/ui/severity-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";
import {
  formatDate,
  SEVERITY_BORDER_CLASSES,
  SEVERITY_LABELS,
  SEVERITY_TEXT_CLASSES,
} from "@/lib/format";
import { openTerminal } from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

const FINDING_STATUS_CONFIG: Record<
  FindingStatus,
  { label: string; className: string; Icon: LucideIcon }
> = {
  open: {
    label: "Open",
    className: "bg-critical/15 text-critical border-critical/30",
    Icon: CircleDot,
  },
  acknowledged: {
    label: "Acknowledged",
    className: "bg-medium/15 text-medium border-medium/30",
    Icon: Eye,
  },
  false_positive: {
    label: "Ignored",
    className: "bg-surface-2 text-muted-foreground border-border",
    Icon: Ban,
  },
  resolved: {
    label: "Resolved",
    className: "bg-success/15 text-success border-success/30",
    Icon: CheckCircle2,
  },
};

function FindingStatusBadge({ status = "open" }: { status?: FindingStatus }) {
  const cfg = FINDING_STATUS_CONFIG[status] ?? FINDING_STATUS_CONFIG.open;
  const Icon = cfg.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wide whitespace-nowrap",
        cfg.className
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export default function FindingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <FindingContent />
    </Suspense>
  );
}

function FindingContent() {
  const searchParams = useSearchParams();
  const scanId = Number(searchParams.get("scan")) || null;
  const findingId = searchParams.get("id") ?? null;
  const initialSearch = searchParams.get("search") ?? "";

  if (findingId) {
    return <SingleFindingDetailView scanId={scanId} findingId={findingId} />;
  }

  return <FindingsExplorerView initialScanId={scanId} initialSearch={initialSearch} />;
}

// ----------------------------------------------------------------------------
// Findings Explorer View (Displayed when /finding is opened directly from nav)
// ----------------------------------------------------------------------------

function FindingsExplorerView({
  initialScanId,
  initialSearch,
}: {
  initialScanId: number | null;
  initialSearch: string;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const projectList = await api.listProjects();
      setProjects(projectList);

      const targetProjectId = selectedProjectId !== "all" ? Number(selectedProjectId) : undefined;
      const targetScanId = initialScanId ?? undefined;

      try {
        const page = await api.listAllFindings({
          scanId: targetScanId,
          projectId: targetProjectId,
          limit: 1000,
        });
        setFindings(page.items);
      } catch {
        // Fallback: load findings for the most recent scan available
        const projectWithScan = projectList.find((p) => p.last_scan_id !== null);
        if (projectWithScan && projectWithScan.last_scan_id) {
          const fallbackPage = await api.getFindings(projectWithScan.last_scan_id, {});
          setFindings(fallbackPage.items);
        } else {
          setFindings([]);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load findings");
      setFindings([]);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, initialScanId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter findings based on text search, severity, category, and status
  const filteredFindings = useMemo(() => {
    if (!findings) return [];
    return findings.filter((f) => {
      if (severityFilter !== "all" && f.severity !== severityFilter) return false;
      if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
      const findingStatus: FindingStatus = f.status ?? "open";
      if (statusFilter !== "all" && findingStatus !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesTitle = f.title.toLowerCase().includes(q);
        const matchesRule = (f.rule_id ?? "").toLowerCase().includes(q);
        const matchesFile = f.file.toLowerCase().includes(q);
        const matchesDesc = f.description.toLowerCase().includes(q);
        if (!matchesTitle && !matchesRule && !matchesFile && !matchesDesc) return false;
      }
      return true;
    });
  }, [findings, severityFilter, categoryFilter, statusFilter, search]);

  // Calculate live severity counts
  const severityCounts = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: 0 };
    if (!findings) return counts;
    counts.total = findings.length;
    for (const f of findings) {
      if (f.severity in counts) {
        counts[f.severity as keyof typeof counts]++;
      }
    }
    return counts;
  }, [findings]);

  if (loading && findings === null) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-6">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans">
              Findings Explorer
            </h2>
          </div>
          <p className="text-muted-foreground text-[13px] leading-[18px] font-sans">
            Inspect, filter, triage, and prioritize security findings, code flaws, and vulnerabilities across your scans.
          </p>
        </div>

        {projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-56">
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="bg-surface border-border text-xs h-9 font-mono" aria-label="Filter by project">
                  <SelectValue placeholder="Filter by project" />
                </SelectTrigger>
                <SelectContent className="text-xs font-mono">
                  <SelectItem value="all">All Projects</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button asChild size="sm" className="font-sans">
              <Link href="/projects">
                <Zap className="h-4 w-4" aria-hidden="true" />
                Run New Scan
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Severity KPI Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-surface border border-border rounded-xl p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-bold font-mono text-muted-foreground uppercase">
            Total Findings
          </span>
          <span className="text-2xl font-bold font-mono text-foreground mt-1">
            {severityCounts.total}
          </span>
        </div>
        <div className="bg-surface border border-critical/30 rounded-xl p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-bold font-mono text-critical uppercase">
            Critical
          </span>
          <span className="text-2xl font-bold font-mono text-critical mt-1">
            {severityCounts.critical}
          </span>
        </div>
        <div className="bg-surface border border-high/30 rounded-xl p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-bold font-mono text-high uppercase">
            High
          </span>
          <span className="text-2xl font-bold font-mono text-high mt-1">
            {severityCounts.high}
          </span>
        </div>
        <div className="bg-surface border border-medium/30 rounded-xl p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-bold font-mono text-medium uppercase">
            Medium
          </span>
          <span className="text-2xl font-bold font-mono text-medium mt-1">
            {severityCounts.medium}
          </span>
        </div>
        <div className="bg-surface border border-low/30 rounded-xl p-3.5 flex flex-col justify-between col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold font-mono text-low uppercase">
            Low / Info
          </span>
          <span className="text-2xl font-bold font-mono text-low mt-1">
            {severityCounts.low + severityCounts.info}
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-surface border border-border rounded-xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(["all", "critical", "high", "medium", "low"] as const).map((sev) => {
            const count =
              sev === "all"
                ? severityCounts.total
                : severityCounts[sev as keyof typeof severityCounts];
            const isSelected = severityFilter === sev;

            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 capitalize cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? sev === "critical"
                      ? "bg-critical text-primary-foreground shadow-sm"
                      : sev === "high"
                        ? "bg-high text-background shadow-sm"
                        : sev === "medium"
                          ? "bg-medium text-background shadow-sm"
                          : sev === "low"
                            ? "bg-low text-background shadow-sm"
                            : "bg-primary text-primary-foreground shadow-sm"
                    : "bg-surface-2 text-muted-foreground hover:text-foreground border border-border"
                )}
              >
                <span>{sev}</span>
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[10px] font-mono font-bold",
                    isSelected ? "bg-black/25 text-inherit" : "bg-elevated text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs h-8 font-mono" aria-label="Filter by triage status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="acknowledged">Acknowledged</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="false_positive">Ignored</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs h-8 font-mono" aria-label="Filter by category">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Categories</SelectItem>
                {Object.entries(CATEGORY_LABELS).map(([catKey, catLabel]) => (
                  <SelectItem key={catKey} value={catKey}>
                    {catLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative flex-1 min-w-[200px] md:w-64">
            <Search
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rule, file, issue..."
              aria-label="Search findings"
              className="pl-8 h-8 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* Findings Table or Empty State */}
      {filteredFindings.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-16 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-elevated flex items-center justify-center text-primary mx-auto">
            <ShieldCheck className="h-8 w-8" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-foreground font-sans">
            {findings && findings.length > 0
              ? "No findings match your active filters"
              : "No Security Findings Recorded"}
          </h3>
          <p className="max-w-md text-xs text-muted-foreground font-sans mx-auto">
            {findings && findings.length > 0
              ? "Try clearing your search keyword or switching severity/status filters to view other findings."
              : "CodeSentinel has not detected any vulnerabilities yet. Run a scan on your projects to discover exposed secrets, dependencies, and code flaws."}
          </p>
          {(!findings || findings.length === 0) && (
            <Button asChild className="mt-2">
              <Link href="/projects">
                <Zap className="h-4 w-4" aria-hidden="true" />
                Go to Projects & Scans
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-xl overflow-hidden tech-shadow">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[120px] text-[10px] font-bold font-mono uppercase">
                  Severity
                </TableHead>
                <TableHead className="text-[10px] font-bold font-mono uppercase">
                  Vulnerability & Rule
                </TableHead>
                <TableHead className="text-[10px] font-bold font-mono uppercase">
                  Location
                </TableHead>
                <TableHead className="w-[120px] text-[10px] font-bold font-mono uppercase">
                  Engine
                </TableHead>
                <TableHead className="w-[130px] text-[10px] font-bold font-mono uppercase">
                  Status
                </TableHead>
                <TableHead className="w-[90px] text-[10px] font-bold font-mono uppercase text-right">
                  Score
                </TableHead>
                <TableHead className="w-[120px] text-[10px] font-bold font-mono uppercase text-right">
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-sans">
              {filteredFindings.map((item) => (
                <TableRow
                  key={item.id}
                  onClick={() => router.push(`/finding?scan=${item.scan_id}&id=${item.id}`)}
                  className="cursor-pointer group"
                >
                  <TableCell>
                    <SeverityBadge severity={item.severity} size="sm" uppercase />
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold text-xs text-foreground group-hover:text-primary transition-colors">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                      {item.rule_id ?? item.category}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div
                      className="text-xs text-foreground font-mono truncate max-w-[260px]"
                      title={`${item.file}:${item.line_start ?? "\u2014"}`}
                    >
                      <span className="text-muted-foreground">{item.file}</span>
                      {item.line_start != null && (
                        <span className="text-primary font-bold">:{item.line_start}</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-[10px] font-bold font-mono uppercase px-2 py-0.5 rounded bg-surface-2 border border-border text-muted-foreground">
                      {item.analyzer}
                    </span>
                  </TableCell>
                  <TableCell>
                    <FindingStatusBadge status={item.status ?? "open"} />
                  </TableCell>
                  <TableCell className="text-right">
                    {item.risk_score != null ? (
                      <span className={cn("text-xs font-bold font-mono", SEVERITY_TEXT_CLASSES[item.severity])}>
                        {Math.round(item.risk_score)}
                        <span className="text-[10px] text-muted-foreground font-normal">/100</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTerminal({
                            cmd: "opencode",
                            initialPrompt: `Fix security finding "${item.title}" in ${item.file}:${item.line_start || 1}`,
                          });
                        }}
                        className="p-1.5 hover:bg-elevated rounded text-muted-foreground hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        title="Launch interactive AI fix in embedded terminal"
                        aria-label={`Fix ${item.title} in AI terminal`}
                      >
                        <Terminal className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <Link
                        href={`/finding?scan=${item.scan_id}&id=${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <span>Inspect</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Single Finding Detail View (Displayed when /finding?scan=X&id=Y is loaded)
// ----------------------------------------------------------------------------

function SingleFindingDetailView({
  scanId,
  findingId,
}: {
  scanId: number | null;
  findingId: string;
}) {
  const [finding, setFinding] = useState<Finding | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState<FindingStatus | null>(null);

  const load = useCallback(async () => {
    try {
      if (scanId !== null) {
        const page = await api.getFindings(scanId, {});
        const match = page.items.find((f) => f.id === findingId) ?? null;
        if (match) {
          setFinding(match);
          return;
        }
      }
      // If scanId was not provided or finding wasn't found in that scan, try global list
      const allPage = await api.listAllFindings({ limit: 1000 });
      const match = allPage.items.find((f) => f.id === findingId) ?? null;
      setFinding(match);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load finding details");
    } finally {
      setLoading(false);
    }
  }, [scanId, findingId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTriage = async (nextStatus: FindingStatus) => {
    if (!finding || updatingStatus !== null) return;
    setUpdatingStatus(nextStatus);
    try {
      const updated = await api.updateFindingStatus(finding.id, nextStatus);
      setFinding((prev) => (prev ? { ...prev, status: updated.status ?? nextStatus } : prev));
      const label = FINDING_STATUS_CONFIG[nextStatus].label;
      toast.success(`Finding marked as ${label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update finding status");
    } finally {
      setUpdatingStatus(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto space-y-6">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!finding) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <Shield className="h-12 w-12 text-primary" aria-hidden="true" />
        <h3 className="text-lg font-semibold text-foreground font-sans">Finding Not Found</h3>
        <p className="max-w-md text-xs text-muted-foreground font-sans">
          The finding ID does not match any current vulnerabilities recorded for this scan.
        </p>
        <Link
          href="/finding"
          className="mt-2 text-xs font-semibold text-primary hover:underline flex items-center gap-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to All Findings
        </Link>
      </div>
    );
  }

  const currentStatus: FindingStatus = finding.status ?? "open";
  const snippetLines = (finding.code_snippet ?? "").split("\n");
  const snippetStart = finding.metadata.snippet_start_line;
  const startLine = typeof snippetStart === "number" ? snippetStart : finding.line_start ?? 1;
  const vulnLineIndex = finding.line_start != null ? finding.line_start - startLine : -1;

  return (
    <div className="max-w-[1200px] mx-auto space-y-6 overflow-hidden">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <Link
            href="/finding"
            className="inline-flex items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground hover:text-primary transition-colors font-sans w-fit"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Findings
          </Link>
          {scanId && (
            <>
              <span className="text-muted-foreground text-xs">/</span>
              <Link
                href={`/scan?scan=${scanId}`}
                className="text-[13px] leading-[18px] text-muted-foreground hover:text-primary transition-colors font-sans"
              >
                Scan #{scanId}
              </Link>
            </>
          )}
        </div>

        <div className="flex flex-col md:flex-row items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <SeverityBadge severity={finding.severity} uppercase />
              <FindingStatusBadge status={currentStatus} />
              <span className="text-[13px] leading-[18px] text-muted-foreground font-mono">
                {finding.rule_id ?? "CWE-89"}
              </span>
            </div>
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans break-words">
              {finding.title}
            </h2>
          </div>

          <div className="flex gap-2 shrink-0 w-full sm:w-auto flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openTerminal({
                  cmd: "opencode",
                  initialPrompt: `Fix security vulnerability "${finding.title}" in ${finding.file}:${finding.line_start || 1}`,
                })
              }
              className="font-mono text-xs hover:text-primary hover:border-primary"
              title="Launch interactive OpenCode session for this finding"
            >
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              Fix in OpenCode
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openTerminal({
                  cmd: "agy",
                  initialPrompt: `Review and fix security finding "${finding.title}" in ${finding.file}:${finding.line_start || 1}`,
                })
              }
              className="font-mono text-xs hover:text-secondary hover:border-secondary"
              title="Launch interactive Antigravity CLI session for this finding"
            >
              <Brain className="h-4 w-4 text-secondary" aria-hidden="true" />
              Fix in Antigravity
            </Button>
            <Button asChild size="sm" className="font-mono text-xs">
              <Link href={`/ai-analysis?finding=${finding.id}`}>
                <Brain className="h-4 w-4" aria-hidden="true" />
                AI Synthesis
              </Link>
            </Button>
          </div>
        </div>

        {/* Triage Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3 mt-1">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
            <span>Triage Status:</span>
            <FindingStatusBadge status={currentStatus} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingStatus !== null || currentStatus === "acknowledged"}
              onClick={() => handleTriage("acknowledged")}
              className="h-8 text-xs font-mono border-medium/40 text-medium hover:bg-medium/15 hover:text-medium"
            >
              {updatingStatus === "acknowledged" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Acknowledge
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingStatus !== null || currentStatus === "resolved"}
              onClick={() => handleTriage("resolved")}
              className="h-8 text-xs font-mono border-success/40 text-success hover:bg-success/15 hover:text-success"
            >
              {updatingStatus === "resolved" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Mark Resolved
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingStatus !== null || currentStatus === "false_positive"}
              onClick={() => handleTriage("false_positive")}
              className="h-8 text-xs font-mono"
            >
              {updatingStatus === "false_positive" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Ignore
            </Button>
            {currentStatus !== "open" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={updatingStatus !== null}
                onClick={() => handleTriage("open")}
                className="h-8 text-xs font-mono border-primary/40 text-primary hover:bg-primary/15"
              >
                {updatingStatus === "open" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Reopen
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Meta + Code (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Meta Info Card */}
          <div
            className={cn(
              "bg-surface border border-border rounded-lg p-4 flex gap-8 flex-wrap tech-shadow",
              SEVERITY_BORDER_CLASSES[finding.severity]
            )}
          >
            <div className="min-w-0">
              <p className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase mb-1">
                Risk Score
              </p>
              <p className={cn("text-lg leading-6 font-semibold font-sans", SEVERITY_TEXT_CLASSES[finding.severity])}>
                {finding.risk_score != null ? finding.risk_score.toFixed(0) : "—"}
                <span className="text-[13px] leading-[18px] text-muted-foreground">/100</span>
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase mb-1">
                Confidence
              </p>
              <p className="text-lg leading-6 font-semibold text-secondary font-sans capitalize">
                {formatConfidence(finding)}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase mb-1">
                Location
              </p>
              <p
                className="text-[13px] leading-5 text-foreground font-mono truncate"
                title={`${finding.file}:${finding.line_start ?? "—"}`}
              >
                <span className="text-muted-foreground truncate">{finding.file}:</span>
                {finding.line_start ?? "—"}
              </p>
            </div>
          </div>

          {/* Code Snippet */}
          <div className="bg-surface border border-border rounded-lg overflow-hidden max-w-full tech-shadow">
            <div className="bg-surface-2 px-4 py-2 border-b border-border flex justify-between items-center">
              <span className="text-[11px] leading-4 text-muted-foreground font-mono">
                Vulnerable Code Snippet
              </span>
              <button
                type="button"
                onClick={() => {
                  if (finding.code_snippet) {
                    navigator.clipboard.writeText(finding.code_snippet);
                    toast.success("Copied code snippet");
                  }
                }}
                aria-label="Copy code snippet"
                className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded p-1"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-0 text-[13px] leading-5 text-foreground bg-background overflow-x-auto font-mono max-w-full">
              {snippetLines.length === 0 || (snippetLines.length === 1 && snippetLines[0] === "") ? (
                <p className="text-muted-foreground p-4">No code snippet available.</p>
              ) : (
                <pre className="m-0 min-w-max">
                  <code className="block">
                    {snippetLines.map((line, i) => {
                      const lineNumber = startLine + i;
                      const isVuln = i === vulnLineIndex;
                      return (
                        <span
                          key={lineNumber}
                          className={cn(
                            "flex",
                            isVuln ? "bg-critical/15 border-l-4 border-l-critical" : "border-l-4 border-l-transparent"
                          )}
                        >
                          <span className="text-muted-foreground select-none px-4 py-0.5 bg-surface-2/60 border-r border-border text-right w-12 shrink-0">
                            {String(lineNumber)}
                          </span>
                          <span className="text-foreground px-4 py-0.5 whitespace-pre">
                            {renderCode(line)}
                          </span>
                        </span>
                      );
                    })}
                  </code>
                </pre>
              )}
            </div>
          </div>

          {/* Explanation */}
          <div className="bg-surface border border-border rounded-lg p-4 tech-shadow">
            <h3 className="text-lg leading-6 font-semibold text-foreground flex items-center gap-2 mb-2 font-sans">
              <Info className="h-5 w-5 text-high shrink-0" aria-hidden="true" />
              Why it matters
            </h3>
            <p className="text-[13px] leading-relaxed text-muted-foreground font-sans break-words">
              {finding.description}
            </p>
          </div>
        </div>

        {/* Right Column: AI Analysis + Metadata (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* AI Analysis Panel */}
          <div className="bg-surface border border-primary/25 rounded-lg overflow-hidden tech-shadow relative group hover:border-primary/40 transition-colors">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent pointer-events-none" />
            <div className="bg-primary/5 px-4 py-2 border-b border-primary/15 flex items-center gap-2 relative z-10">
              <Brain className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
              <span className="text-lg leading-6 font-semibold text-primary font-sans">
                AI Analysis
              </span>
            </div>
            <div className="p-4 relative z-10 space-y-2 overflow-hidden">
              <p className="text-[13px] leading-[18px] text-muted-foreground font-sans break-words">
                {getAiSummary(finding)}
              </p>
              <div className="mt-4 pt-4 border-t border-border">
                <h4 className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground mb-2 uppercase font-mono">
                  Recommended Fix
                </h4>
                <p className="text-[13px] leading-[18px] text-muted-foreground mb-2 font-sans break-words">
                  {finding.remediation ?? "Use parameterized queries to safely bind variables."}
                </p>
                <div className="bg-background border border-border rounded p-2.5 overflow-x-auto max-w-full">
                  <pre className="m-0 text-[11px] leading-4 text-secondary font-mono min-w-max">
                    <code className="block">{getRemediationExample(finding)}</code>
                  </pre>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openTerminal({
                      cmd: "opencode",
                      initialPrompt: `Fix ${finding.title} in ${finding.file}:${finding.line_start || 1}`,
                    })
                  }
                  className="w-full mt-2 bg-primary/15 hover:bg-primary/25 border-primary/40 text-primary hover:text-primary font-mono text-[11px]"
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in AI Terminal
                </Button>
              </div>
            </div>
          </div>

          {/* Metadata Panel */}
          <div className="bg-surface border border-border rounded-lg p-4 tech-shadow">
            <h3 className="mb-3 text-[11px] leading-4 font-bold tracking-wider text-muted-foreground uppercase font-mono">
              Metadata
            </h3>
            <div className="space-y-0 text-[13px] leading-[18px] border border-border rounded overflow-hidden">
              <MetaRow label="Status" value={FINDING_STATUS_CONFIG[currentStatus].label} mono />
              <MetaRow label="Discovered" value={formatDate(finding.created_at)} className="bg-surface-2/40" />
              <MetaRow label="Scanner Engine" value={finding.analyzer} mono />
              <MetaRow label="Rule" value={finding.rule_id ?? "—"} mono className="bg-surface-2/40" />
              <MetaRow label="Category" value={finding.category} mono />
              <MetaRow label="Confidence" value={finding.confidence} mono className="bg-surface-2/40" />
              <MetaRow label="Severity" value={SEVERITY_LABELS[finding.severity]} />
              <MetaRow label="Line" value={finding.line_start != null ? String(finding.line_start) : "—"} mono className="bg-surface-2/40" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatConfidence(finding: Finding): string {
  const score = finding.metadata.confidence_score;
  return typeof score === "number" ? `${score}%` : finding.confidence;
}

function getAiSummary(finding: Finding): string {
  const summary = finding.metadata.ai_summary;
  return typeof summary === "string"
    ? summary
    : `The analyzer identified ${finding.title} and recommends reviewing the affected code path.`;
}

function getRemediationExample(finding: Finding): string {
  const example = finding.metadata.remediation_example;
  return typeof example === "string" ? example : "// See recommended remediation above";
}

function MetaRow({
  label,
  value,
  mono,
  accent,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  accent?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between px-2.5 py-1.5", className)}>
      <span className="text-muted-foreground shrink-0 mr-2">{label}</span>
      <span
        className={cn(
          "text-foreground truncate min-w-0 max-w-[200px] text-right",
          mono && "font-mono text-xs",
          accent
        )}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}

/** Syntax highlighter for the snippet */
function renderCode(line: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const stringRegex = /(["'`])(?:\\.|(?!\1).)*\1/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = stringRegex.exec(line)) !== null) {
    if (m.index > last) parts.push(<span key={`s${last}`}>{line.slice(last, m.index)}</span>);
    parts.push(<span key={`str${m.index}`} className="text-high">{m[0]}</span>);
    last = m.index + m[0].length;
  }
  parts.push(<span key="tail">{line.slice(last)}</span>);
  return parts;
}
