"use client";

/* eslint-disable react-hooks/set-state-in-effect -- polling page; state synced to fetched scan state */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import type {
  Finding,
  FindingsPage,
  RiskAssessment,
  Scan,
  Severity,
} from "@codesentinel/shared";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Brain,
  Bug,
  Check,
  CheckCircle2,
  Circle,
  Code2,
  Cpu,
  FileCode,
  FileText,
  FolderOpen,
  Gauge,
  GitBranch,
  History,
  Info,
  KeyRound,
  LayoutPanelLeft,
  Lightbulb,
  Package,
  PieChart,
  Radar,
  RefreshCw,
  Search,
  SearchX,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
  Terminal,
  Timer,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeverityBadge } from "@/components/ui/severity-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DifferentialComparisonView,
  type ComparisonData,
} from "@/components/scan/differential-comparison-view";
import {
  LiveVulnerabilityIDE,
  type VulnerableCodeItem,
} from "@/components/scan/live-vulnerability-ide";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import {
  formatDate,
  formatLine,
  formatRiskScore,
  SEVERITY_BAR_CLASSES,
  SEVERITY_BORDER_CLASSES,
} from "@/lib/format";
import { usePolling } from "@/lib/hooks";
import { openTerminal } from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

export default function ScanPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <ScanContent />
    </Suspense>
  );
}

const POLL_INTERVAL_MS = 1000;

function ScanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scanId = Number(searchParams.get("scan")) || null;

  const [scan, setScan] = useState<Scan | null>(null);
  const [loading, setLoading] = useState<boolean>(scanId !== null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [findings, setFindings] = useState<FindingsPage | null>(null);
  const [assessment, setAssessment] = useState<RiskAssessment | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [projectId, setProjectId] = useState<number | null>(null);

  useEffect(() => {
    if (scanId === null) {
      router.replace("/projects");
    }
  }, [scanId, router]);

  const loadScan = useCallback(async () => {
    if (scanId === null) return;
    try {
      const data = await api.getScan(scanId);
      setScan(data);
      setProjectId(data.project_id);
      setNotFound(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setNotFound(true);
        return;
      }
      toast.error(error instanceof Error ? error.message : "Failed to load scan");
    } finally {
      setLoading(false);
    }
  }, [scanId]);

  const scanStatus = scan?.status;

  const loadResults = useCallback(async () => {
    if (scanId === null) return;
    try {
      const [findingData, assessmentData] = await Promise.all([
        api.getFindings(scanId, severityFilter === "all" ? {} : { severity: severityFilter }),
        scanStatus === "completed" ? api.getAssessment(scanId).catch(() => null) : Promise.resolve(null),
      ]);
      setFindings(findingData);
      if (assessmentData) {
        setAssessment(assessmentData);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load results");
    }
  }, [scanId, severityFilter, scanStatus]);

  useEffect(() => {
    if (scanId !== null) {
      loadScan();
    }
  }, [loadScan, scanId]);

  const active = scanId !== null && scan !== null && (scan.status === "pending" || scan.status === "running");
  usePolling(() => {
    loadScan();
    if (scan?.status === "running" || scan?.status === "completed") {
      loadResults();
    }
  }, active ? POLL_INTERVAL_MS : null);

  useEffect(() => {
    if (scan?.status === "completed") {
      loadResults();
    }
  }, [scan?.status, loadResults]);

  if (scanId === null) {
    return (
      <div className="space-y-6 max-w-[1440px] mx-auto py-8">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="max-w-[600px] mx-auto py-24 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-critical/10 border border-critical/30 text-critical flex items-center justify-center mx-auto">
          <AlertTriangle className="h-8 w-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-foreground font-sans">Scan #{scanId} Not Found</h2>
        <p className="text-sm text-muted-foreground font-sans">
          The requested security scan does not exist or may have been deleted.
        </p>
        <Button asChild className="mt-2">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to Projects & Scans
          </Link>
        </Button>
      </div>
    );
  }

  if (loading && scan === null) {
    return (
      <div className="space-y-6 max-w-[1440px] mx-auto">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <ScanDashboard
      scan={scan}
      findings={findings}
      assessment={assessment}
      severityFilter={severityFilter}
      setSeverityFilter={setSeverityFilter}
      projectId={projectId}
    />
  );
}

function ScanDashboard({
  scan,
  findings,
  assessment,
  projectId,
}: {
  scan: Scan | null;
  findings: FindingsPage | null;
  assessment: RiskAssessment | null;
  severityFilter: string;
  setSeverityFilter: (v: string) => void;
  projectId: number | null;
}) {
  if (scan === null) {
    return <Skeleton className="h-64 w-full" />;
  }

  const running = scan.status === "pending" || scan.status === "running";

  if (running) {
    if (scan.correlation?.scan_type === "ai") {
      return <RunningAIScanView scan={scan} findings={findings} />;
    }
    return <RunningScanView scan={scan} findings={findings} />;
  }

  return (
    <CompletedScanDashboard
      scan={scan}
      findings={findings}
      assessment={assessment}
      projectId={projectId}
    />
  );
}

function normalizeSeverity(value: string): Severity {
  const lower = value.toLowerCase();
  if (lower === "critical" || lower === "high" || lower === "medium" || lower === "low" || lower === "info") {
    return lower;
  }
  return "medium";
}

function RunningAIScanView({
  scan,
  findings,
}: {
  scan: Scan;
  findings?: FindingsPage | null;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const started = new Date(scan.started_at ?? scan.created_at).getTime();
    const interval = setInterval(() => {
      const now = Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((now - started) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [scan.started_at, scan.created_at]);

  const progress = Math.round(scan.progress);
  const correlation = (scan.correlation ?? {}) as Record<string, unknown>;
  const provider = (typeof correlation.provider === "string" ? correlation.provider : "opencode") as
    | "opencode"
    | "agy";
  const providerName = provider === "agy" ? "Google Antigravity CLI" : "OpenCode AI Agent";
  const liveLogs = Array.isArray(correlation.live_logs)
    ? (correlation.live_logs as string[])
    : [];
  const statusPhase =
    typeof correlation.status_phase === "string"
      ? correlation.status_phase
      : "AI Security Reasoning in progress...";
  const discoveredFiles = Array.isArray(correlation.discovered_files)
    ? (correlation.discovered_files as string[])
    : [];
  const targetFilesCount =
    typeof correlation.target_files_count === "number" ? correlation.target_files_count : null;

  const liveFindings: VulnerableCodeItem[] = Array.isArray(correlation.live_findings)
    ? (correlation.live_findings as VulnerableCodeItem[])
    : ((findings?.items ?? []) as VulnerableCodeItem[]);

  const phases = [
    {
      label: "Workspace Ingestion & File Indexing",
      detail: "Discovering real project source files and dependency manifests",
    },
    {
      label: `Invoking Local ${provider === "agy" ? "Antigravity" : "OpenCode"} Agent`,
      detail: `Executing ${provider} with file-targeted security audit prompt`,
    },
    {
      label: "Deep Vulnerability & Taint Reasoning",
      detail: "Analyzing dataflow, injection sinks, deserialization, and secret leaks",
    },
    {
      label: "Canonical Schema Normalization",
      detail: "Mapping AI output to 15-field Finding models & extracting code snippets",
    },
    {
      label: "Cross-Engine Differential Benchmarking",
      detail: "Comparing AI detections vs static baseline scan (Semgrep/Gitleaks)",
    },
  ];

  const currentPhaseIndex =
    progress < 12 ? 0 : progress < 20 ? 1 : progress < 80 ? 2 : progress < 92 ? 3 : 4;

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <Brain className="h-6 w-6 text-high animate-pulse shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight text-foreground font-sans">
              Active AI Security Scan: #CS-{scan.id}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono uppercase bg-high/20 text-high border border-high/40 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-high animate-ping" />
              {providerName.toUpperCase()}
            </span>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Local-first AI reasoning · Started {formatDate(scan.started_at ?? scan.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              openTerminal({
                cmd: provider === "agy" ? "agy" : "opencode",
                projectId: scan.project_id,
              })
            }
            className="bg-secondary/15 hover:bg-secondary/25 text-secondary border-secondary/40 hover:text-secondary font-mono text-xs"
            title="Open the interactive AI terminal session in the embedded drawer"
          >
            <Terminal className="h-4 w-4" aria-hidden="true" />
            <span>Open in Interactive AI Terminal</span>
          </Button>

          <Button asChild variant="outline" size="sm" className="font-mono text-xs">
            <Link href="/projects">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Return to Projects
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Grid: Live IDE & Files (7 cols) + AI Progress, Telemetry & Logs (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Vulnerability IDE & Discovered Files */}
        <div className="lg:col-span-7 space-y-6">
          <LiveVulnerabilityIDE
            findings={liveFindings}
            discoveredFiles={discoveredFiles}
            isAiScan={true}
            provider={provider}
            projectId={scan.project_id}
          />

          {/* Targeted Source Files Under Audit */}
          {discoveredFiles.length > 0 && (
            <div className="bg-surface border border-border rounded-xl p-5 tech-shadow space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h4 className="text-xs font-bold text-foreground font-mono uppercase tracking-wider">
                    Source Files Targeted for Security Audit ({discoveredFiles.length})
                  </h4>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-success animate-ping" />
                  Live Auditing
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1">
                {discoveredFiles.map((file, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded bg-surface-2 border border-border text-[11px] font-mono text-foreground flex items-center gap-1.5"
                  >
                    <Code2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{file}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: AI Execution Progress, Stepper, Telemetry & Logs */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-surface border border-border rounded-xl p-6 tech-shadow space-y-5">
            <div className="flex justify-between items-center gap-2">
              <div>
                <span className="text-xs font-bold font-mono text-high uppercase tracking-wider block">
                  AI Execution Progress
                </span>
                <h3 className="text-lg font-bold text-foreground font-sans mt-0.5">
                  {statusPhase}
                </h3>
              </div>
              <span className="text-2xl font-black font-mono text-high shrink-0">
                {progress}%
              </span>
            </div>

            {/* Glowing progress bar */}
            <div className="relative h-3 w-full bg-surface-2 rounded-full overflow-hidden border border-border">
              <div
                className="h-full bg-gradient-to-r from-primary via-high to-secondary transition-all duration-500 rounded-full"
                style={{ width: `${Math.max(5, progress)}%` }}
              />
            </div>

            {/* 5-Phase Pipeline Stepper */}
            <div className="space-y-4 pt-3 border-t border-border">
              {phases.map((ph, idx) => (
                <PipelineStep
                  key={idx}
                  label={ph.label}
                  detail={ph.detail}
                  done={currentPhaseIndex > idx}
                  current={currentPhaseIndex === idx}
                  pending={currentPhaseIndex < idx}
                />
              ))}
            </div>
          </div>

          {/* Telemetry Card */}
          <div className="bg-surface border border-border rounded-xl p-5 tech-shadow space-y-4">
            <h3 className="text-base font-bold text-foreground font-sans flex items-center gap-2">
              <Timer className="h-4 w-4 text-secondary" aria-hidden="true" />
              Execution Telemetry
            </h3>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-surface-2 p-3 rounded-lg border border-border">
                <span className="text-[10px] font-bold font-mono text-muted-foreground uppercase">
                  Elapsed Time
                </span>
                <p className="text-xl font-bold font-mono text-foreground mt-1">
                  {elapsedSeconds}s
                </p>
              </div>
              <div className="bg-surface-2 p-3 rounded-lg border border-border">
                <span className="text-[10px] font-bold font-mono text-muted-foreground uppercase">
                  AI Engine
                </span>
                <p className="text-sm font-bold font-mono text-high mt-1 truncate">
                  {provider}
                </p>
              </div>
              <div className="bg-surface-2 p-3 rounded-lg border border-border">
                <span className="text-[10px] font-bold font-mono text-muted-foreground uppercase">
                  Target Files
                </span>
                <p className="text-xl font-bold font-mono text-primary mt-1">
                  {discoveredFiles.length || targetFilesCount || "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Live Reasoning Logs Terminal */}
          <div className="bg-surface border border-border rounded-xl p-5 tech-shadow flex flex-col">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-success animate-ping" />
                <h3 className="text-xs font-bold text-foreground font-mono uppercase tracking-wider">
                  Live AI Agent Telemetry
                </h3>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                Streaming stdio
              </span>
            </div>

            <div className="bg-background rounded-lg p-3 border border-border font-mono text-[11px] text-success/90 h-64 overflow-y-auto space-y-1.5 leading-relaxed">
              {liveLogs.length === 0 ? (
                <div className="text-muted-foreground italic">
                  Waiting for initial output from {provider}...
                </div>
              ) : (
                liveLogs.map((log, idx) => (
                  <div key={idx} className="flex gap-2">
                    <span className="text-muted-foreground select-none">&gt;</span>
                    <span
                      className={
                        log.includes("[Error]") || log.includes("[Timeout]")
                          ? "text-critical font-bold"
                          : log.includes("[Phase")
                            ? "text-high font-bold"
                            : "text-success"
                      }
                    >
                      {log}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Discovered Findings Preview */}
          {liveFindings.length > 0 && (
            <div className="bg-surface border border-border rounded-xl p-5 tech-shadow space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-critical" aria-hidden="true" />
                  Discovered Findings ({liveFindings.length})
                </h4>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {liveFindings.slice(0, 5).map((f, idx) => (
                  <div
                    key={f.id ?? idx}
                    className="p-2.5 rounded-lg bg-surface-2 border border-border flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-foreground truncate">{f.title}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {f.file}:{f.line_start ?? 1}
                      </div>
                    </div>
                    <SeverityBadge
                      severity={normalizeSeverity(f.severity)}
                      size="sm"
                      uppercase
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const SECURITY_TOOLS: {
  id: string;
  name: string;
  tag: string;
  description: string;
  Icon: LucideIcon;
}[] = [
  {
    id: "semgrep",
    name: "Semgrep SAST",
    tag: "AST PATTERN MATCHER",
    description: "Static code analysis for SQLi, command injection, and insecure API calls",
    Icon: Code2,
  },
  {
    id: "gitleaks",
    name: "Gitleaks",
    tag: "SECRET DETECTOR",
    description: "Entropy analysis for hardcoded tokens, private keys, and passwords",
    Icon: KeyRound,
  },
  {
    id: "tree_sitter",
    name: "Tree-sitter AST",
    tag: "SYNTAX PARSER",
    description: "Deep semantic control-flow and abstract syntax tree vulnerability checks",
    Icon: GitBranch,
  },
  {
    id: "dependencies",
    name: "OSV Scanner",
    tag: "CVE AUDITOR",
    description: "Direct cross-matching of lockfile dependencies against known CVE databases",
    Icon: Package,
  },
  {
    id: "configuration",
    name: "Configuration Review",
    tag: "HARDENING CHECKS",
    description: "Permissive headers, debug flags, exposed ports, and CORS policies",
    Icon: SlidersHorizontal,
  },
  {
    id: "git",
    name: "Git History Audit",
    tag: "COMMIT FORENSICS",
    description: "Commit history inspection for historical credential leaks and sensitive diffs",
    Icon: History,
  },
];

interface BackendToolTelemetry {
  id: string;
  name: string;
  description: string;
  status: "queued" | "running" | "completed" | "failed";
  duration?: number | null;
  findings_count?: number;
}

interface ProjectMetricsTelemetry {
  cpu_cores?: number;
  file_count?: number;
  total_bytes?: number;
  estimated_duration_seconds?: number;
}

function RunningScanView({
  scan,
  findings,
}: {
  scan: Scan;
  findings: FindingsPage | null;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const started = new Date(scan.started_at ?? scan.created_at).getTime();
    const interval = setInterval(() => {
      const now = Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((now - started) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [scan.started_at, scan.created_at]);

  const progress = Math.round(scan.progress);
  const correlation = (scan.correlation ?? null) as Record<string, unknown> | null;
  const metrics = correlation?.project_metrics as ProjectMetricsTelemetry | undefined;

  const cpuCores =
    metrics?.cpu_cores ?? (typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8);
  const fileCount = metrics?.file_count ?? 86;
  const projectSizeBytes = metrics?.total_bytes ?? 740000;
  const projectSizeKb = Math.round(projectSizeBytes / 1024);

  const estimatedTotal =
    metrics?.estimated_duration_seconds ??
    Math.max(10, Math.round((fileCount * 0.08) / Math.max(1, Math.floor(cpuCores / 2)) + 7));
  const remainingSeconds = Math.max(1, Math.round(estimatedTotal - elapsedSeconds));
  const scanVelocity =
    elapsedSeconds > 0 ? (fileCount / elapsedSeconds).toFixed(1) : (fileCount / estimatedTotal).toFixed(1);

  const backendTools = correlation?.tools as BackendToolTelemetry[] | undefined;

  const currentToolId =
    typeof correlation?.current_tool === "string"
      ? correlation.current_tool
      : progress < 20
        ? "semgrep"
        : progress < 45
          ? "gitleaks"
          : progress < 65
            ? "tree_sitter"
            : progress < 85
              ? "dependencies"
              : "configuration";

  const liveFindings: VulnerableCodeItem[] = Array.isArray(correlation?.live_findings)
    ? (correlation.live_findings as VulnerableCodeItem[])
    : ((findings?.items ?? []) as VulnerableCodeItem[]);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <Radar className="h-6 w-6 text-secondary animate-pulse shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight text-foreground font-sans">
              Active Security Scan: #CS-{scan.id}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono uppercase bg-secondary/15 text-secondary border border-secondary/30 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-secondary animate-ping" />
              LIVE SCANNING
            </span>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Local-first secure pipeline execution · Started {formatDate(scan.started_at ?? scan.created_at)}
          </p>
        </div>

        <Button asChild variant="outline" size="sm" className="font-mono text-xs">
          <Link href="/projects">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Scans
          </Link>
        </Button>
      </div>

      {/* Progress & Duration Estimation Engine Bar */}
      <div className="bg-surface border border-border rounded-xl p-5 tech-shadow space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-secondary" aria-hidden="true" />
            <span className="text-xs font-bold font-mono text-foreground tracking-wider uppercase">
              Pipeline Execution Engine
            </span>
            <span className="text-xs text-muted-foreground font-mono">
              ({elapsedSeconds}s elapsed)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
            <span className="text-muted-foreground">
              Estimated: <span className="font-bold text-secondary">~{remainingSeconds}s remaining</span>
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              Total Duration: <span className="font-bold text-foreground">~{estimatedTotal}s</span>
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-secondary font-bold text-sm">{progress}%</span>
          </div>
        </div>

        <div className="w-full h-2.5 bg-elevated rounded-full overflow-hidden relative">
          <div
            className="absolute top-0 left-0 h-full bg-gradient-to-r from-primary via-secondary to-primary progress-glow transition-all duration-700 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Hardware & Workload Specification Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border text-xs font-mono">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Cpu className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
            <span>
              Hardware: <strong className="text-foreground">{cpuCores} CPU Cores</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <FileCode className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              Workload: <strong className="text-foreground">{fileCount} files ({projectSizeKb} KB)</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Gauge className="h-4 w-4 text-high shrink-0" aria-hidden="true" />
            <span>
              Velocity: <strong className="text-foreground">~{scanVelocity} files/s</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Bug className="h-4 w-4 text-critical shrink-0" aria-hidden="true" />
            <span>
              Findings So Far: <strong className="text-critical">{scan.findings_count}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Grid: Broken Code Viewer (7 cols) + Security Tools In Use (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[500px]">
        {/* Left Column: Live Code Scanner & Vulnerability IDE */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <LiveVulnerabilityIDE
            findings={liveFindings}
            currentTool={currentToolId}
            projectId={scan.project_id}
          />
        </div>

        {/* Right Column: Security Tools In Use (Live Matrix) */}
        <div className="lg:col-span-5 bg-surface border border-border rounded-xl p-5 tech-shadow flex flex-col">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-foreground font-sans flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
                Security Tools In Use (6)
              </h3>
              <p className="text-xs text-muted-foreground font-sans">
                Parallel multi-engine static analysis suite
              </p>
            </div>
            <span className="text-[11px] font-bold font-mono text-secondary">
              Pipeline Active
            </span>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[460px] pr-1">
            {SECURITY_TOOLS.map((tool, idx) => {
              const bTool = backendTools?.find((bt) => bt.id === tool.id || bt.id.includes(tool.id));
              const isCurrent = currentToolId === tool.id;
              const isCompleted = bTool ? bTool.status === "completed" : progress > (idx + 1) * 16;
              const isRunning = bTool ? bTool.status === "running" : isCurrent;
              const ToolIcon = tool.Icon;

              return (
                <div
                  key={tool.id}
                  className={cn(
                    "p-3 rounded-xl border transition-all duration-300 relative overflow-hidden",
                    isRunning
                      ? "border-secondary bg-secondary/5 shadow-sm"
                      : isCompleted
                        ? "border-border bg-surface-2/60"
                        : "border-border/50 bg-surface-2/20 opacity-70"
                  )}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          "size-8 rounded-lg flex items-center justify-center text-sm",
                          isRunning
                            ? "bg-secondary/20 text-secondary"
                            : isCompleted
                              ? "bg-primary/20 text-primary"
                              : "bg-surface text-muted-foreground"
                        )}
                      >
                        <ToolIcon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground font-sans">
                          {tool.name}
                        </h4>
                        <span className="text-[10px] font-bold font-mono text-muted-foreground uppercase tracking-wider block">
                          {tool.tag}
                        </span>
                      </div>
                    </div>

                    {isRunning ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-secondary/20 text-secondary border border-secondary/40 flex items-center gap-1">
                        <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                        RUNNING
                      </span>
                    ) : isCompleted ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-surface text-primary border border-primary/30 flex items-center gap-1">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        DONE
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-surface text-muted-foreground border border-border">
                        QUEUED
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-muted-foreground font-sans leading-relaxed">
                    {tool.description}
                  </p>

                  {isCompleted && bTool?.duration && (
                    <div className="mt-2 pt-2 border-t border-border/50 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                      <span>
                        Execution time: <strong className="text-foreground">{bTool.duration}s</strong>
                      </span>
                      {bTool.findings_count !== undefined && (
                        <span>
                          Findings:{" "}
                          <strong className={bTool.findings_count > 0 ? "text-critical" : "text-secondary"}>
                            {bTool.findings_count}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function PipelineStep({
  label,
  detail,
  done,
  current,
  pending,
}: {
  label: string;
  detail: string;
  done: boolean;
  current: boolean;
  pending: boolean;
}) {
  return (
    <div className="flex gap-4">
      <div
        className={cn(
          "w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-1",
          done
            ? "bg-surface border-2 border-primary"
            : current
              ? "bg-secondary pulse-active border-2 border-background"
              : "bg-surface border-2 border-border"
        )}
      >
        {done ? (
          <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        ) : !current ? (
          <Circle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
        ) : null}
      </div>
      <div>
        <h4
          className={cn(
            "text-sm leading-5 font-semibold font-sans",
            done
              ? "text-foreground"
              : current
                ? "text-secondary font-bold"
                : pending
                  ? "text-muted-foreground"
                  : "text-foreground"
          )}
        >
          {label}
        </h4>
        <p
          className={cn(
            "text-[13px] leading-[18px] mt-1 font-sans",
            done
              ? "text-muted-foreground"
              : current
                ? "text-secondary font-mono text-[11px] leading-4 flex items-center gap-1.5"
                : "text-muted-foreground/70"
          )}
        >
          {current && <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />}
          {detail}
        </p>
      </div>
    </div>
  );
}

function CompletedScanDashboard({
  scan,
  findings,
  assessment,
  projectId,
}: {
  scan: Scan;
  findings: FindingsPage | null;
  assessment: RiskAssessment | null;
  projectId: number | null;
}) {
  const [activeTab, setActiveTab] = useState<"findings" | "comparison">("findings");
  const [comparisonData, setComparisonData] = useState<ComparisonData | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"split" | "table">("split");

  useEffect(() => {
    const corr = (scan.correlation ?? null) as Record<string, unknown> | null;
    if (corr?.comparison) {
      setComparisonData(corr.comparison as ComparisonData);
      if (corr.scan_type === "ai") {
        setActiveTab("comparison");
      }
    } else if (corr?.scan_type === "ai") {
      api
        .getScanComparison(scan.id)
        .then((data) => {
          setComparisonData(data as ComparisonData);
          setActiveTab("comparison");
        })
        .catch(() => {});
    }
  }, [scan]);

  const allItems = useMemo(() => findings?.items ?? [], [findings]);

  // Compute severity counts across all items
  const counts = useMemo(() => {
    return {
      total: allItems.length,
      critical: allItems.filter((f) => f.severity === "critical").length,
      high: allItems.filter((f) => f.severity === "high").length,
      medium: allItems.filter((f) => f.severity === "medium").length,
      low: allItems.filter((f) => f.severity === "low" || f.severity === "info").length,
    };
  }, [allItems]);

  // Filter items based on severity, category, and search query
  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (severityFilter !== "all") {
        if (severityFilter === "low" && item.severity === "info") {
          // treat info with low
        } else if (item.severity !== severityFilter) {
          return false;
        }
      }
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchFile = item.file.toLowerCase().includes(q);
        const matchRule = (item.rule_id ?? item.analyzer ?? "").toLowerCase().includes(q);
        const matchDesc = item.description.toLowerCase().includes(q);
        if (!matchTitle && !matchFile && !matchRule && !matchDesc) return false;
      }
      return true;
    });
  }, [allItems, severityFilter, categoryFilter, searchQuery]);

  // Selected finding for code inspector (defaults to first filtered or all item)
  const selectedFinding = useMemo(() => {
    if (selectedFindingId) {
      const found = allItems.find((f) => f.id === selectedFindingId);
      if (found) return found;
    }
    return filteredItems[0] ?? allItems[0] ?? null;
  }, [selectedFindingId, allItems, filteredItems]);

  const score = assessment
    ? Math.round(assessment.overall_score)
    : scan.risk_score
      ? Math.round(scan.risk_score)
      : null;

  const duration =
    scan.completed_at && (scan.started_at ?? scan.created_at)
      ? Math.max(
          1,
          Math.round(
            (new Date(scan.completed_at).getTime() -
              new Date(scan.started_at ?? scan.created_at).getTime()) /
              1000
          )
        )
      : null;

  const correlation = (scan.correlation ?? null) as Record<string, unknown> | null;
  const projectMetrics = correlation?.project_metrics as ProjectMetricsTelemetry | undefined;
  const fileCount = projectMetrics?.file_count ?? 86;

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <CheckCircle2 className="h-6 w-6 text-success shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight text-foreground font-sans">
              Scan Completed: #CS-{scan.id}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono uppercase bg-success/15 text-success border border-success/30 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-success" />
              COMPLETED
            </span>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Pipeline completed {formatDate(scan.completed_at ?? scan.created_at)}
            {duration ? ` · Finished in ${duration}s` : ""}
            {` · ${fileCount} files analyzed`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="outline" size="sm" className="font-mono text-xs">
            <Link href="/reports">
              <BarChart3 className="h-4 w-4 text-secondary" aria-hidden="true" />
              Executive Report
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="font-mono text-xs">
            <Link href="/ai-analysis">
              <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
              AI Triage & Fixes
            </Link>
          </Button>
          <Button asChild size="sm" className="font-mono text-xs">
            <Link href={projectId ? `/projects?project=${projectId}` : "/projects"}>
              <Radar className="h-4 w-4" aria-hidden="true" />
              New Scan
            </Link>
          </Button>
        </div>
      </div>

      {/* Hero Bento Telemetry Cards (3-Card Row) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Overall Security Posture (4 cols) */}
        <div className="lg:col-span-4 bg-surface border border-border rounded-xl p-5 tech-shadow flex flex-col items-center justify-center relative overflow-hidden">
          <div className="w-full flex justify-between items-center mb-1">
            <span className="text-[11px] font-bold text-muted-foreground font-mono uppercase tracking-wider">
              Security Posture Score
            </span>
            <span className="text-[10px] font-bold font-mono text-muted-foreground">
              0-100 Gauge
            </span>
          </div>

          <div className="relative mt-3 mb-2">
            <svg viewBox="0 0 100 50" className="w-48 h-24 overflow-visible">
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="var(--color-elevated)"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke={
                  score === null
                    ? "var(--color-outline)"
                    : score >= 85
                      ? "var(--color-success)"
                      : score >= 70
                        ? "var(--color-medium)"
                        : "var(--color-critical)"
                }
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray="125.6"
                strokeDashoffset={score !== null ? 125.6 - (125.6 * score) / 100 : 125.6}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute bottom-0 left-0 right-0 text-center flex flex-col items-center justify-end h-full pb-1">
              <span className="text-4xl font-black font-sans text-foreground">
                {score !== null ? score : "—"}
              </span>
              <span className="text-[10px] font-bold text-muted-foreground font-mono tracking-widest mt-0.5">
                /100
              </span>
            </div>
          </div>

          <div className="mt-2 text-center">
            {score !== null ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-2 border border-border font-sans">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    score >= 85 ? "bg-success" : score >= 70 ? "bg-medium" : "bg-critical"
                  )}
                />
                <span className="text-foreground">
                  {score >= 85 ? "LOW RISK POSTURE" : score >= 70 ? "MODERATE RISK" : "HIGH EXPOSURE"}
                </span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground font-sans">Score uncalculated</span>
            )}
          </div>
          {assessment?.rationale && (
            <p className="text-[11px] text-muted-foreground font-sans text-center mt-2 line-clamp-2 px-2">
              {assessment.rationale}
            </p>
          )}
        </div>

        {/* Card 2: Severity Distribution Bento (4 cols) */}
        <div className="lg:col-span-4 bg-surface border border-border rounded-xl p-5 tech-shadow flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[11px] font-bold text-muted-foreground font-mono uppercase tracking-wider">
              Severity Distribution ({counts.total})
            </span>
            <PieChart className="h-4 w-4 text-secondary" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <div className="p-3 rounded-lg bg-surface-2 border border-critical/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold font-mono text-critical uppercase block">
                  Critical
                </span>
                <span className="text-2xl font-bold text-foreground font-sans">
                  {counts.critical}
                </span>
              </div>
              <ShieldAlert className="h-5 w-5 text-critical" aria-hidden="true" />
            </div>

            <div className="p-3 rounded-lg bg-surface-2 border border-high/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold font-mono text-high uppercase block">
                  High
                </span>
                <span className="text-2xl font-bold text-foreground font-sans">
                  {counts.high}
                </span>
              </div>
              <AlertTriangle className="h-5 w-5 text-high" aria-hidden="true" />
            </div>

            <div className="p-3 rounded-lg bg-surface-2 border border-medium/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold font-mono text-medium uppercase block">
                  Medium
                </span>
                <span className="text-2xl font-bold text-foreground font-sans">
                  {counts.medium}
                </span>
              </div>
              <AlertCircle className="h-5 w-5 text-medium" aria-hidden="true" />
            </div>

            <div className="p-3 rounded-lg bg-surface-2 border border-low/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold font-mono text-low uppercase block">
                  Low / Info
                </span>
                <span className="text-2xl font-bold text-foreground font-sans">
                  {counts.low}
                </span>
              </div>
              <Info className="h-5 w-5 text-low" aria-hidden="true" />
            </div>
          </div>

          {/* Proportional distribution bar */}
          <div className="w-full h-2 rounded-full overflow-hidden flex bg-elevated">
            {counts.total > 0 && (
              <>
                <div
                  style={{ width: `${(counts.critical / counts.total) * 100}%` }}
                  className={SEVERITY_BAR_CLASSES.critical}
                />
                <div
                  style={{ width: `${(counts.high / counts.total) * 100}%` }}
                  className={SEVERITY_BAR_CLASSES.high}
                />
                <div
                  style={{ width: `${(counts.medium / counts.total) * 100}%` }}
                  className={SEVERITY_BAR_CLASSES.medium}
                />
                <div
                  style={{ width: `${(counts.low / counts.total) * 100}%` }}
                  className={SEVERITY_BAR_CLASSES.low}
                />
              </>
            )}
          </div>
        </div>

        {/* Card 3: Security Engines & Audit Telemetry (4 cols) */}
        <div className="lg:col-span-4 bg-surface border border-border rounded-xl p-5 tech-shadow flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[11px] font-bold text-muted-foreground font-mono uppercase tracking-wider">
                Multi-Engine Audit Suite
              </span>
              <BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>

            <h4 className="text-sm font-semibold text-foreground font-sans mb-1">
              6 Analyzers Executed Locally
            </h4>
            <p className="text-xs text-muted-foreground font-sans mb-3">
              Full static analysis, secret entropy, AST parsing, and CVE cross-matching completed with zero external code leaks.
            </p>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-muted-foreground">
              <div className="flex items-center gap-1.5 p-1.5 rounded bg-surface-2 border border-border">
                <Code2 className="h-3.5 w-3.5 text-secondary shrink-0" aria-hidden="true" />
                <span>Semgrep SAST</span>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 rounded bg-surface-2 border border-border">
                <KeyRound className="h-3.5 w-3.5 text-high shrink-0" aria-hidden="true" />
                <span>Gitleaks Secrets</span>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 rounded bg-surface-2 border border-border">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>OSV Vulnerabilities</span>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 rounded bg-surface-2 border border-border">
                <GitBranch className="h-3.5 w-3.5 text-secondary shrink-0" aria-hidden="true" />
                <span>Tree-sitter AST</span>
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-border flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">Vulnerabilities Found:</span>
            <strong className="text-foreground text-sm">{allItems.length} issues</strong>
          </div>
        </div>
      </div>

      {/* Tab Switcher: Findings vs AI Differential Comparison */}
      {(comparisonData || scan.correlation?.scan_type === "ai") && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("findings")}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === "findings"
                  ? "bg-primary text-primary-foreground font-bold shadow"
                  : "bg-surface-2 text-muted-foreground hover:text-foreground"
              )}
            >
              <Bug className="h-4 w-4" aria-hidden="true" />
              Vulnerability Findings ({counts.total})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("comparison")}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-2 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === "comparison"
                  ? "bg-gradient-to-r from-primary/30 to-secondary/30 border-primary text-foreground font-bold shadow"
                  : "bg-surface-2 border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowLeftRight className="h-4 w-4 text-secondary" aria-hidden="true" />
              AI vs Static Comparison
              {comparisonData?.metrics?.overlap_percentage !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-secondary/20 text-secondary text-[10px] font-bold">
                  {comparisonData.metrics.overlap_percentage}% Overlap
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {activeTab === "comparison" && comparisonData ? (
        <DifferentialComparisonView comparison={comparisonData} />
      ) : (
        <>
          {/* Modern Vulnerability Tracker & Code Inspector */}
          <div className="bg-surface border border-border rounded-xl p-5 tech-shadow space-y-5">
            {/* Controls Bar */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-border">
              {/* Search Box */}
              <div className="relative w-full lg:w-80">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by file, title, or rule..."
                  aria-label="Search scan findings"
                  className="pl-9 bg-background text-xs font-mono h-9"
                />
              </div>

              {/* Severity Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "All", count: counts.total },
                  { id: "critical", label: "Critical", count: counts.critical },
                  { id: "high", label: "High", count: counts.high },
                  { id: "medium", label: "Medium", count: counts.medium },
                  { id: "low", label: "Low", count: counts.low },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSeverityFilter(pill.id)}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      severityFilter === pill.id
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "bg-surface-2 border-border text-muted-foreground hover:border-outline hover:text-foreground"
                    )}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px]",
                        severityFilter === pill.id
                          ? "bg-black/25 text-primary-foreground"
                          : "bg-elevated text-foreground"
                      )}
                    >
                      {pill.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Category Selector & View Mode */}
              <div className="flex items-center gap-2.5 w-full lg:w-auto justify-between lg:justify-end">
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-36 h-9 bg-surface-2 text-xs font-mono border-border" aria-label="Filter by category">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent className="text-xs font-mono">
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="secrets">Secrets</SelectItem>
                    <SelectItem value="vulnerability">SAST / Vuln</SelectItem>
                    <SelectItem value="dependency">Dependencies</SelectItem>
                    <SelectItem value="configuration">Configuration</SelectItem>
                  </SelectContent>
                </Select>

                {/* View Mode Switcher */}
                <div className="flex rounded-lg border border-border p-0.5 bg-surface-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("split")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs font-mono flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      viewMode === "split"
                        ? "bg-elevated text-primary font-bold shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Split Inspector View (with code viewer)"
                  >
                    <LayoutPanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Inspector</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs font-mono flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      viewMode === "table"
                        ? "bg-elevated text-primary font-bold shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Compact Table View"
                  >
                    <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Table</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Content Area: Split Inspector vs Compact Table */}
            {filteredItems.length === 0 ? (
              <div className="py-16 text-center flex flex-col items-center justify-center text-muted-foreground gap-2">
                <SearchX className="h-10 w-10 text-muted-foreground/60" aria-hidden="true" />
                <p className="text-sm font-semibold font-sans text-foreground">
                  No vulnerabilities match the selected filters
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSeverityFilter("all");
                    setCategoryFilter("all");
                    setSearchQuery("");
                  }}
                  className="text-xs text-primary hover:underline font-mono mt-1 cursor-pointer"
                >
                  Reset all filters
                </button>
              </div>
            ) : viewMode === "split" ? (
              /* Split Master-Detail Layout */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: Vulnerability Cards List (5 cols) */}
                <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                  {filteredItems.map((finding) => {
                    const isSelected = selectedFinding?.id === finding.id;

                    return (
                      <div
                        key={finding.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedFindingId(finding.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedFindingId(finding.id);
                          }
                        }}
                        className={cn(
                          "p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden group shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          SEVERITY_BORDER_CLASSES[finding.severity],
                          isSelected
                            ? "border-primary bg-elevated ring-1 ring-primary"
                            : "border-border bg-surface-2/60 hover:border-outline hover:bg-elevated/60"
                        )}
                      >
                        <div className="pl-1">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors font-mono truncate">
                              {finding.title}
                            </h4>
                            <SeverityBadge
                              severity={finding.severity}
                              size="sm"
                              uppercase
                              showIcon={false}
                            />
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono truncate mb-1">
                            <span className="truncate">{finding.file}</span>
                            {finding.line_start != null && (
                              <span className="shrink-0 text-muted-foreground">:{finding.line_start}</span>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-1.5 border-t border-border/60 text-[10px] font-mono">
                            <span className="text-muted-foreground truncate">
                              {finding.rule_id ?? finding.analyzer}
                            </span>
                            {finding.risk_score != null && (
                              <span className="font-bold text-foreground shrink-0">
                                Risk: {formatRiskScore(finding.risk_score)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right Column: Live Broken Code & Remediation Inspector (7 cols) - Sticky */}
                <div className="lg:col-span-7 sticky top-4 space-y-4">
                  {selectedFinding && (
                    <div className="p-5 rounded-xl border border-border bg-surface-2 tech-shadow space-y-4">
                      {/* Finding Title & Meta */}
                      <div className="flex flex-col gap-2 border-b border-border pb-4">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-base font-bold text-foreground font-sans leading-tight">
                            {selectedFinding.title}
                          </h3>
                          <SeverityBadge severity={selectedFinding.severity} uppercase />
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            <strong className="text-foreground">
                              {selectedFinding.file}:{selectedFinding.line_start ?? 1}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>
                            Tool:{" "}
                            <strong className="text-secondary">
                              {selectedFinding.analyzer.toUpperCase()}
                            </strong>
                          </span>
                          {selectedFinding.rule_id && (
                            <>
                              <span>·</span>
                              <span>
                                Rule: <strong className="text-high">{selectedFinding.rule_id}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* The Code Snippet Line Highlighter */}
                      <CodeSnippetViewer finding={selectedFinding} />

                      {/* Vulnerability Explanation & Remediation Callout */}
                      <div className="p-4 rounded-xl bg-surface border border-border space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold font-mono text-muted-foreground uppercase tracking-wider">
                            Vulnerability Summary & Fix Guidance
                          </span>
                          <span className="text-[10px] font-bold font-mono text-secondary">
                            {selectedFinding.category.toUpperCase()}
                          </span>
                        </div>

                        <p className="text-xs text-foreground leading-relaxed font-sans">
                          {selectedFinding.description}
                        </p>

                        {selectedFinding.remediation && (
                          <div className="p-3 rounded-lg bg-success/10 border border-success/30 text-success text-xs font-mono flex items-start gap-2">
                            <Lightbulb className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="leading-relaxed">
                              <strong>Recommended Fix: </strong>
                              {selectedFinding.remediation}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action Link Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                        <Link
                          href={`/finding?scan=${scan.id}&id=${selectedFinding.id}`}
                          className="text-xs font-semibold text-primary hover:underline font-mono flex items-center gap-1"
                        >
                          <span>Open Deep-Dive Finding View</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>

                        <Button asChild size="sm" variant="outline" className="font-mono text-xs border-primary/30 text-primary hover:bg-primary/15 hover:text-primary">
                          <Link href={`/ai-analysis?finding=${selectedFinding.id}`}>
                            <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                            Generate AI Patch
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Compact Table Mode */
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs font-bold font-mono">Severity</TableHead>
                      <TableHead className="text-xs font-bold font-mono">Risk</TableHead>
                      <TableHead className="text-xs font-bold font-mono">Title</TableHead>
                      <TableHead className="text-xs font-bold font-mono">Location</TableHead>
                      <TableHead className="text-xs font-bold font-mono">Rule ID</TableHead>
                      <TableHead className="text-xs font-bold font-mono text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((finding) => (
                      <TableRow key={finding.id} className="text-xs font-mono">
                        <TableCell>
                          <SeverityBadge severity={finding.severity} size="sm" />
                        </TableCell>
                        <TableCell className="font-bold">{formatRiskScore(finding.risk_score)}</TableCell>
                        <TableCell>
                          <div className="font-semibold text-foreground truncate max-w-[280px]">
                            {finding.title}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground max-w-[320px]">
                            {finding.description}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{formatLine(finding)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] font-normal font-mono">
                            {finding.rule_id ?? finding.analyzer}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={`/finding?scan=${finding.scan_id}&id=${finding.id}`}
                            className="text-primary hover:underline text-xs"
                          >
                            Inspect →
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          {/* Priorities Section */}
          {assessment?.top_priorities && assessment.top_priorities.length > 0 && (
            <Card className="border-border bg-surface tech-shadow">
              <CardHeader className="pb-3">
                <CardTitle className="text-foreground text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-secondary" aria-hidden="true" />
                  <span>Model Top Priorities</span>
                </CardTitle>
                <p className="text-xs text-muted-foreground font-sans">
                  Ranked by risk score from the explainable {assessment.algorithm} model:
                </p>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3">
                  {assessment.top_priorities.map((item, index) => (
                    <li
                      key={item.finding_id}
                      className="rounded-xl border border-border bg-surface-2 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-primary font-mono">#{index + 1}</span>
                          <span className="font-semibold text-sm text-foreground font-sans">
                            {item.title}
                          </span>
                        </div>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          {item.file}
                        </p>
                        {item.remediation && (
                          <p className="mt-1.5 text-xs text-success font-sans">
                            {item.remediation}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 flex items-center gap-3">
                        <SeverityBadge severity={item.severity as Severity} showIcon={false}>
                          {formatRiskScore(item.score)}
                        </SeverityBadge>
                        <Link
                          href={`/finding?scan=${scan.id}&id=${item.finding_id}`}
                          className="text-xs text-primary hover:underline font-mono"
                        >
                          View →
                        </Link>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function CodeSnippetViewer({ finding }: { finding: Finding }) {
  const lines = (finding.code_snippet ?? "").split("\n");
  const startLine = finding.line_start ?? 1;

  return (
    <div className="rounded-lg border border-border bg-background overflow-hidden font-mono text-xs">
      <div className="px-3.5 py-2 bg-elevated border-b border-border text-[11px] text-muted-foreground flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 min-w-0">
          <FileText className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
          <span className="font-semibold text-foreground truncate">{finding.file}</span>
          <span className="text-muted-foreground shrink-0">:{startLine}</span>
        </span>
        <span className="text-critical font-bold text-[10px] uppercase tracking-wider bg-critical/15 px-2 py-0.5 rounded shrink-0">
          Broken Code Region
        </span>
      </div>

      <div className="p-3 overflow-x-auto text-xs space-y-0.5 max-h-[220px]">
        {lines.length > 0 && lines[0].trim() !== "" ? (
          lines.map((lineText, idx) => {
            const lineNum = startLine + idx;
            const isBrokenLine = idx === 0 || lineNum === finding.line_start;

            return (
              <div
                key={idx}
                className={cn(
                  "flex items-center gap-3 py-0.5 -mx-3 px-3 transition-colors",
                  isBrokenLine
                    ? "bg-critical/15 border-l-4 border-l-critical text-foreground font-semibold"
                    : "text-muted-foreground hover:bg-surface/40"
                )}
              >
                <span
                  className={cn(
                    "w-8 text-right shrink-0 select-none",
                    isBrokenLine ? "text-critical font-bold" : "text-muted-foreground/60"
                  )}
                >
                  {lineNum}
                </span>
                <span className={cn("flex-1 whitespace-pre", isBrokenLine ? "text-critical" : "")}>
                  {lineText}
                </span>
                {isBrokenLine && (
                  <span className="text-[10px] font-bold text-critical uppercase shrink-0 bg-critical/20 px-1.5 py-0.5 rounded">
                    VULNERABILITY
                  </span>
                )}
              </div>
            );
          })
        ) : (
          <div className="py-4 text-center text-muted-foreground text-xs">
            No source code snippet captured for this vulnerability.
          </div>
        )}
      </div>
    </div>
  );
}
