"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  ExternalLink,
  FolderOpen,
  Info,
  Loader2,
  Play,
  Radar,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, RiskAssessment, Scan, Severity } from "@codesentinel/shared";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SeverityBadge } from "@/components/ui/severity-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import {
  formatDate,
  formatRiskScore,
  SCAN_STATUS_LABELS,
  SCAN_STATUS_STYLES,
  SEVERITY_BAR_CLASSES,
  SEVERITY_LABELS,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export function ProjectDetail({ projectId }: { projectId: number }) {
  const [project, setProject] = useState<Project | null>(null);
  const [scans, setScans] = useState<Scan[]>([]);
  const [assessment, setAssessment] = useState<RiskAssessment | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const [projectData, scansData] = await Promise.all([
        api.getProject(projectId),
        api.listProjectScans(projectId),
      ]);
      setProject(projectData);
      setScans(scansData);
      const completed = scansData.find((s) => s.status === "completed");
      if (completed) {
        setAssessment(await api.getAssessment(completed.id).catch(() => null));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load project");
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function startScan() {
    setStarting(true);
    try {
      const scan = await api.createScan(projectId);
      toast.success(`Scan #${scan.id} started`);
      router.push(`/scan?scan=${scan.id}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not start scan");
    } finally {
      setStarting(false);
    }
  }

  async function removeProject() {
    setDeleting(true);
    try {
      await api.deleteProject(projectId);
      toast.success("Project deleted");
      setConfirmDeleteOpen(false);
      router.push("/projects");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete project");
    } finally {
      setDeleting(false);
    }
  }

  if (project === null) {
    return <Skeleton className="h-64 w-full" />;
  }

  const healthScore = assessment ? Math.round(assessment.overall_score) : null;
  const severityCounts = assessment?.breakdown?.severity_counts ?? {
    info: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  const SourceIcon = project.source_type === "github" ? Code2 : FolderOpen;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 rounded font-sans text-sm text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Projects
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setConfirmDeleteOpen(true)}
          className="text-muted-foreground hover:bg-critical/10 hover:text-critical"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Delete Project
        </Button>
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="size-5 text-critical" aria-hidden="true" />
              Delete Project
            </DialogTitle>
            <DialogDescription>
              Permanently delete <span className="font-semibold text-foreground">{project.name}</span> and all associated scans and findings? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={removeProject}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Deleting…
                </>
              ) : (
                <>
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete Permanently
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Project header bento */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface p-6 lg:col-span-8">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.03]"
            style={{ backgroundImage: "radial-gradient(var(--color-primary) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
          />
          <div className="relative z-10 mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-1.5">
                <SourceIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {project.source_type === "github" ? "GitHub Repository" : "Local Project"}
                </span>
              </div>
              <h2 className="font-sans text-3xl font-bold tracking-tight text-foreground">
                {project.name}
              </h2>
              <p className="mt-1 max-w-2xl break-all font-mono text-sm text-muted-foreground">
                {project.description ?? (project.local_path ?? project.repo_url)}
              </p>
            </div>
            {project.repo_url && (
              <Button asChild variant="outline" size="sm" className="shrink-0 font-mono text-[11px]">
                <a href={project.repo_url} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  GitHub
                </a>
              </Button>
            )}
          </div>
          <div className="relative z-10 grid grid-cols-2 gap-4 border-t border-border pt-4 md:grid-cols-4">
            <StatBlock label="Source" value={project.source_type} mono />
            <StatBlock label="Scans" value={String(project.scan_count)} />
            <StatBlock label="Findings" value={String(scans[0]?.findings_count ?? 0)} />
            <StatBlock
              label="Last Scan"
              value={
                project.last_scan_status
                  ? SCAN_STATUS_LABELS[project.last_scan_status]
                  : "never"
              }
              accent={project.last_scan_status === "completed"}
            />
          </div>
        </div>

        {/* Run scan CTA */}
        <div className="group relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-primary/30 bg-surface p-6 text-center lg:col-span-4">
          <div className="pointer-events-none absolute inset-0 bg-primary/5 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          <div className="mb-4 flex size-16 items-center justify-center rounded-full border border-primary/30 bg-primary/10">
            <Radar className="size-8 text-primary transition-transform group-hover:scale-110" aria-hidden="true" />
          </div>
          <h3 className="mb-1 font-sans text-lg font-semibold text-foreground">Security Audit</h3>
          <p className="mb-6 font-mono text-xs text-muted-foreground">
            Initiate a comprehensive static analysis and dependency check.
          </p>
          <Button
            type="button"
            onClick={startScan}
            disabled={starting}
            className="w-full max-w-[220px] font-mono text-xs font-bold cyber-glow"
          >
            {starting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Starting…
              </>
            ) : (
              <>
                <Play className="size-4" aria-hidden="true" />
                Run Security Scan
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Health + breakdown / scan history */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-6">
          {/* Health score */}
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Project Health Score
              </h3>
              <Info className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="font-sans text-6xl font-bold leading-none tracking-tighter text-secondary">
                {healthScore ?? "—"}
                <span className="text-2xl text-muted-foreground/60">/100</span>
              </div>
              <div className="mb-2">
                {assessment ? (
                  <SeverityBadge severity={assessment.overall_level as Severity} />
                ) : (
                  <Badge variant="outline" className="gap-1 font-mono text-xs text-muted-foreground">
                    <TrendingUp className="size-3.5" aria-hidden="true" />
                    No scan data
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Vulnerability breakdown */}
          <div className="flex-1 rounded-xl border border-border bg-surface p-5">
            <h3 className="mb-4 font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Vulnerability Breakdown
            </h3>
            <div className="space-y-2">
              {(["critical", "high", "medium", "low", "info"] as Severity[]).map((sev) => {
                const count = severityCounts[sev] ?? 0;
                const max = Math.max(...Object.values(severityCounts), 1);
                return (
                  <div key={sev} className="flex items-center justify-between rounded p-1.5 transition-colors hover:bg-surface-2">
                    <div className="flex items-center gap-2">
                      <span className={cn("size-3 rounded-sm", SEVERITY_BAR_CLASSES[sev])} />
                      <span className="font-mono text-sm text-foreground">{SEVERITY_LABELS[sev]}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className={cn("h-full rounded-full transition-all", SEVERITY_BAR_CLASSES[sev])}
                          style={{ width: `${(count / max) * 100}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-mono text-sm text-foreground">{count}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scan history */}
        <div className="flex h-full flex-col rounded-xl border border-border bg-surface lg:col-span-6">
          <div className="flex items-center justify-between border-b border-border p-4">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Recent Scan History
            </h3>
            <Badge variant="outline" className="font-mono text-[10px]">
              {scans.length} {scans.length === 1 ? "scan" : "scans"}
            </Badge>
          </div>
          <div className="min-h-[300px] flex-1 space-y-2 overflow-y-auto p-3">
            {scans.length === 0 && (
              <div className="py-10 text-center font-sans text-sm text-muted-foreground">
                No scans yet. Run your first security scan to begin.
              </div>
            )}
            {scans.map((scan) => (
              <Link
                key={scan.id}
                href={`/scan?scan=${scan.id}`}
                className="group flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface-2/60 p-3 transition-colors hover:border-primary/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex size-10 items-center justify-center rounded-lg border",
                      scan.status === "completed" && "border-success/30 bg-success/10 text-success",
                      scan.status === "running" && "border-secondary/30 bg-secondary/10 text-secondary",
                      (scan.status === "failed" || scan.status === "canceled") &&
                        "border-critical/30 bg-critical/10 text-critical",
                      scan.status === "pending" && "border-border bg-surface text-muted-foreground"
                    )}
                  >
                    {scan.status === "completed" ? (
                      <CheckCircle2 className="size-5" aria-hidden="true" />
                    ) : scan.status === "running" ? (
                      <Radar className="size-5 animate-pulse" aria-hidden="true" />
                    ) : scan.status === "failed" || scan.status === "canceled" ? (
                      <AlertTriangle className="size-5" aria-hidden="true" />
                    ) : (
                      <FolderOpen className="size-5" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold text-foreground">scan-{scan.id}</span>
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold",
                          SCAN_STATUS_STYLES[scan.status]
                        )}
                      >
                        {SCAN_STATUS_LABELS[scan.status]}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      {formatDate(scan.started_at ?? scan.created_at)}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-lg font-semibold text-secondary">
                    {formatRiskScore(scan.risk_score)}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">Score</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBlock({
  label,
  value,
  mono,
  accent,
}: {
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
}) {
  return (
    <div>
      <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("text-lg font-semibold text-foreground", mono && "font-mono text-sm", accent && "text-success")}>
        {value}
      </p>
    </div>
  );
}
