"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  Bug,
  Code2,
  Folder,
  FolderOpen,
  KeyRound,
  Loader2,
  Lock,
  Network,
  Package,
  Play,
  Plus,
  Radar,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { FindingsPage, Project, RiskAssessment, Scan, Severity } from "@codesentinel/shared";

import { NewProjectDialog } from "@/components/new-project-dialog";
import { NewScanDialog } from "@/components/new-scan-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SEVERITY_ICONS, SeverityBadge } from "@/components/ui/severity-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { SEVERITY_BORDER_CLASSES, SEVERITY_TEXT_CLASSES } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function OverviewDashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [latestScan, setLatestScan] = useState<Scan | null>(null);
  const [findings, setFindings] = useState<FindingsPage | null>(null);
  const [assessment, setAssessment] = useState<RiskAssessment | null>(null);
  const [scanningProjectId, setScanningProjectId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const projectList = await api.listProjects();
      setProjects(projectList);

      // Find the project with the most recent scan
      const scannedProjects = projectList.filter((p) => p.last_scan_id != null);
      if (scannedProjects.length > 0) {
        const target = scannedProjects[0];
        if (target.last_scan_id) {
          const [scanData, findingsData, assessmentData] = await Promise.all([
            api.getScan(target.last_scan_id).catch(() => null),
            api.getFindings(target.last_scan_id, {}).catch(() => null),
            api.getAssessment(target.last_scan_id).catch(() => null),
          ]);
          setLatestScan(scanData);
          setFindings(findingsData);
          setAssessment(assessmentData);
        }
      } else {
        setLatestScan(null);
        setFindings(null);
        setAssessment(null);
      }
    } catch {
      setProjects([]);
      setLatestScan(null);
      setFindings(null);
      setAssessment(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleQuickScan(project: Project) {
    setScanningProjectId(project.id);
    try {
      const scan = await api.createScan(project.id);
      toast.success(`Scan #${scan.id} started for ${project.name}`);
      router.push(`/scan?scan=${scan.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to initiate scan");
    } finally {
      setScanningProjectId(null);
    }
  }

  if (projects === null) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  // Calculate workspace-level aggregate metrics
  const totalProjects = projects.length;
  const localProjects = projects.filter((p) => p.source_type === "local").length;
  const githubProjects = projects.filter((p) => p.source_type === "github").length;
  const totalScans = projects.reduce((acc, p) => acc + p.scan_count, 0);
  const totalFindings = projects.reduce((acc, p) => acc + (p.last_scan_findings_count ?? 0), 0);

  // Compute average score across scanned projects
  const scoredProjects = projects.filter((p) => p.last_scan_score !== null);
  const averageScore =
    scoredProjects.length > 0
      ? Math.round(scoredProjects.reduce((acc, p) => acc + (p.last_scan_score ?? 0), 0) / scoredProjects.length)
      : assessment
        ? Math.round(assessment.overall_score)
        : null;

  // Severity counts from latest assessment
  const severityCounts = assessment?.breakdown?.severity_counts ?? {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  // Onboarding state when 0 projects exist
  if (totalProjects === 0) {
    return (
      <div className="mx-auto flex min-h-[75vh] max-w-[1440px] items-center justify-center p-4">
        <div className="relative w-full max-w-[620px] overflow-hidden rounded-2xl border border-border bg-surface p-8 text-center tech-shadow cyber-glow">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-secondary/10 blur-3xl" />

          <div className="relative mx-auto mb-5 flex size-20 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 cyber-glow">
            <Shield className="size-10 text-primary" aria-hidden="true" />
            <div className="absolute -right-1 -top-1 size-3 rounded-full bg-secondary animate-ping" />
            <div className="absolute -right-1 -top-1 size-3 rounded-full bg-secondary" />
          </div>

          <h2 className="mb-2 font-sans text-2xl font-bold tracking-tight text-foreground">
            Welcome to CodeSentinel
          </h2>
          <p className="mx-auto mb-6 max-w-[460px] font-sans text-sm leading-relaxed text-muted-foreground">
            Local-First Secure Source Code Analysis &amp; Risk Assessment. Start by registering a local directory on this machine or a remote GitHub repository.
          </p>

          <div className="relative z-10 mb-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <NewProjectDialog
              onCreated={load}
              trigger={
                <Button type="button" size="lg" className="w-full sm:w-auto cyber-glow">
                  <Plus className="size-4" aria-hidden="true" />
                  Add First Project
                </Button>
              }
            />
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
              <Link href="/analyzer-status">
                <Activity className="size-4 text-secondary" aria-hidden="true" />
                Check Analyzers
              </Link>
            </Button>
          </div>

          <div className="border-t border-border pt-5">
            <h3 className="mb-3 font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Included Security Engines
            </h3>
            <div className="grid grid-cols-1 gap-3 font-mono text-xs text-foreground sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-2.5">
                <Code2 className="size-4 shrink-0 text-secondary" aria-hidden="true" />
                <span>Semgrep SAST</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-2.5">
                <KeyRound className="size-4 shrink-0 text-high" aria-hidden="true" />
                <span>Gitleaks Secrets</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-2.5">
                <Package className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>OSV Dependencies</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 pb-10">
      {/* Header */}
      <header className="flex flex-col items-start justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2.5">
            <h2 className="font-sans text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Security Command Center
            </h2>
            <Badge variant="outline" className="rounded-full border-secondary/30 bg-secondary/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-secondary">
              Workspace Live
            </Badge>
          </div>
          <p className="font-sans text-sm text-muted-foreground">
            Aggregated security posture, threat intelligence, and project inventory across your local workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NewScanDialog
            trigger={
              <Button type="button" size="sm" className="font-mono text-xs cyber-glow">
                <Radar className="size-4" aria-hidden="true" />
                Run Scan
              </Button>
            }
          />
          <NewProjectDialog
            onCreated={load}
            trigger={
              <Button type="button" variant="outline" size="sm" className="font-mono text-xs">
                <Plus className="size-4 text-primary" aria-hidden="true" />
                Add Target
              </Button>
            }
          />
          <Button asChild variant="outline" size="sm" className="bg-transparent font-mono text-xs">
            <Link href="/reports">
              <BarChart3 className="size-4 text-secondary" aria-hidden="true" />
              Reports
            </Link>
          </Button>
        </div>
      </header>

      {/* Workspace At-A-Glance Bento Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {/* Monitored Projects */}
        <div className="group relative overflow-hidden rounded-xl border border-border bg-surface p-4 tech-shadow transition-colors hover:border-primary/40">
          <div className="mb-2 flex items-start justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Targets Monitored
            </span>
            <FolderOpen className="size-5 text-primary" aria-hidden="true" />
          </div>
          <div className="mb-1 font-sans text-3xl font-bold text-foreground">
            {totalProjects}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <span>{localProjects} local</span>
            <span>·</span>
            <span>{githubProjects} GitHub</span>
          </div>
        </div>

        {/* Completed Scans */}
        <div className="group relative overflow-hidden rounded-xl border border-border bg-surface p-4 tech-shadow transition-colors hover:border-secondary/40">
          <div className="mb-2 flex items-start justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Scans Conducted
            </span>
            <Radar className="size-5 text-secondary" aria-hidden="true" />
          </div>
          <div className="mb-1 font-sans text-3xl font-bold text-foreground">
            {totalScans}
          </div>
          <div className="font-mono text-[11px] text-muted-foreground">
            {scoredProjects.length} active target{scoredProjects.length === 1 ? "" : "s"} evaluated
          </div>
        </div>

        {/* Total Findings */}
        <div className="group relative overflow-hidden rounded-xl border border-border bg-surface p-4 tech-shadow transition-colors hover:border-critical/40">
          <div className="mb-2 flex items-start justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Active Findings
            </span>
            <ShieldAlert className="size-5 text-critical" aria-hidden="true" />
          </div>
          <div className="mb-1 font-sans text-3xl font-bold text-foreground">
            {totalFindings}
          </div>
          <div className="font-mono text-[11px] text-muted-foreground">
            Across all scanned repositories
          </div>
        </div>

        {/* Engine Status */}
        <div className="group relative overflow-hidden rounded-xl border border-border bg-surface p-4 tech-shadow transition-colors hover:border-secondary/40">
          <div className="mb-2 flex items-start justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Security Engine
            </span>
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-success animate-pulse" />
              <span className="font-mono text-[10px] font-bold text-success">READY</span>
            </div>
          </div>
          <div className="mb-1 font-sans text-2xl font-bold text-secondary">
            Local-First
          </div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">
            Semgrep · Gitleaks · OSV
          </div>
        </div>
      </div>

      {/* Posture Gauge & Severity Distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Security Health Score Gauge (4 cols) */}
        <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-border bg-surface p-6 tech-shadow lg:col-span-4">
          <div className="mb-2 flex w-full items-center justify-between">
            <h3 className="font-sans text-base font-semibold text-foreground">
              Portfolio Security Score
            </h3>
            <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
              0-100 Gauge
            </span>
          </div>

          <div className="relative mb-3 mt-4">
            <svg viewBox="0 0 100 50" className="h-26 w-52 overflow-visible">
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="var(--color-surface-2)"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke={
                  averageScore === null
                    ? "var(--color-border)"
                    : averageScore >= 85
                      ? "var(--color-success)"
                      : averageScore >= 70
                        ? "var(--color-high)"
                        : "var(--color-critical)"
                }
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray="125.6"
                strokeDashoffset={averageScore !== null ? 125.6 - (125.6 * averageScore) / 100 : 125.6}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute bottom-0 left-0 right-0 flex h-full flex-col items-center justify-end pb-1 text-center">
              <span className="font-sans text-4xl font-extrabold text-foreground">
                {averageScore !== null ? averageScore : "—"}
              </span>
              <span className="mt-0.5 font-mono text-[10px] font-bold tracking-widest text-muted-foreground">
                /100
              </span>
            </div>
          </div>

          <div className="mt-2 text-center">
            {averageScore !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 font-sans text-xs font-semibold">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    averageScore >= 85 ? "bg-success" : averageScore >= 70 ? "bg-high" : "bg-critical"
                  )}
                />
                <span className="text-foreground">
                  {averageScore >= 85 ? "LOW RISK POSTURE" : averageScore >= 70 ? "MODERATE RISK" : "HIGH EXPOSURE"}
                </span>
              </span>
            ) : (
              <p className="font-sans text-xs text-muted-foreground">
                Awaiting initial project scan to calculate baseline posture.
              </p>
            )}
          </div>
        </div>

        {/* Severity Bento Cards (8 cols) */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <FindingStatBox
              severity="critical"
              count={severityCounts.critical}
              label="CRITICAL"
              desc="Immediate remediation"
            />
            <FindingStatBox
              severity="high"
              count={severityCounts.high}
              label="HIGH"
              desc="High exposure priority"
            />
            <FindingStatBox
              severity="medium"
              count={severityCounts.medium}
              label="MEDIUM"
              desc="Standard backlog"
            />
            <FindingStatBox
              severity="low"
              count={severityCounts.low}
              label="LOW"
              desc="Best practices / info"
            />
          </div>

          {/* Quick Nav Shortcut Ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 tech-shadow">
            <div className="flex items-center gap-2.5">
              <Network className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h4 className="font-sans text-xs font-bold text-foreground">Explore Subsystems</h4>
                <p className="font-sans text-[11px] text-muted-foreground">Deep dive into specialized analysis lenses</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dependencies"
                className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Package className="size-3.5 text-secondary" aria-hidden="true" />
                Dependencies
              </Link>
              <Link
                href="/secrets"
                className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Lock className="size-3.5 text-high" aria-hidden="true" />
                Secrets
              </Link>
              <Link
                href="/ai-analysis"
                className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Brain className="size-3.5 text-primary" aria-hidden="true" />
                AI Triage
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: Projects Portfolio & Recent Findings Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Workspace Projects Portfolio (7 cols) */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface tech-shadow lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border bg-surface-2/60 p-4">
            <div className="flex items-center gap-2">
              <Folder className="size-5 text-primary" aria-hidden="true" />
              <h3 className="font-sans text-base font-semibold text-foreground">
                Workspace Project Inventory ({projects.length})
              </h3>
            </div>
            <Link
              href="/projects"
              className="flex items-center gap-1 font-mono text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Manage Projects <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex-1 overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-surface-2/40">
                  <th className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Project Target
                  </th>
                  <th className="px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Score
                  </th>
                  <th className="px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Issues
                  </th>
                  <th className="px-4 py-2.5 text-right font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono text-xs">
                {projects.map((project) => {
                  const score = project.last_scan_score !== null ? Math.round(project.last_scan_score) : null;
                  const isScanning = scanningProjectId === project.id;
                  const SourceIcon = project.source_type === "local" ? FolderOpen : Code2;

                  return (
                    <tr
                      key={project.id}
                      className="group transition-colors hover:bg-elevated/50"
                    >
                      <td className="min-w-[180px] px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <SourceIcon
                            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/projects?project=${project.id}`}
                              className="block max-w-[200px] truncate text-left font-semibold text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {project.name}
                            </Link>
                            <span className="block max-w-[220px] truncate text-[10px] text-muted-foreground">
                              {project.local_path ?? project.repo_url}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        {score !== null ? (
                          <span
                            className={cn(
                              "font-bold",
                              score >= 85 ? "text-success" : score >= 70 ? "text-high" : "text-critical"
                            )}
                          >
                            {score}/100
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        {project.last_scan_findings_count !== null ? (
                          <span className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-foreground">
                            {project.last_scan_findings_count}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleQuickScan(project)}
                          disabled={isScanning}
                          className="h-7 gap-1 px-2.5 text-[11px] font-semibold text-primary hover:border-primary hover:bg-primary/10"
                        >
                          {isScanning ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Play className="size-3.5" aria-hidden="true" />
                          )}
                          {isScanning ? "Starting…" : "Scan"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Security Findings Feed (5 cols) */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface tech-shadow lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border bg-surface-2/60 p-4">
            <div className="flex items-center gap-2">
              <Bug className="size-5 text-critical" aria-hidden="true" />
              <h3 className="font-sans text-base font-semibold text-foreground">
                Recent Threat Intelligence
              </h3>
            </div>
            {latestScan && (
              <Link
                href={`/scan?scan=${latestScan.id}`}
                className="flex items-center gap-1 font-mono text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Scan Results <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          <div className="max-h-[380px] flex-1 space-y-2.5 overflow-y-auto p-3">
            {findings && findings.items.length > 0 ? (
              findings.items.slice(0, 5).map((finding) => (
                <Link
                  key={finding.id}
                  href={`/finding?scan=${latestScan?.id}&id=${finding.id}`}
                  className={cn(
                    "group block rounded-lg border border-border bg-surface-2/60 p-3 shadow-sm transition-all hover:border-primary/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    SEVERITY_BORDER_CLASSES[finding.severity]
                  )}
                >
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                      {finding.title}
                    </span>
                    <SeverityBadge severity={finding.severity} size="sm" uppercase className="shrink-0" />
                  </div>
                  <p className="line-clamp-1 font-sans text-[11px] text-muted-foreground">
                    {finding.description}
                  </p>
                  <div className="mt-2 flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                    <span className="truncate">{finding.file}</span>
                    {finding.line_start != null && <span>:{finding.line_start}</span>}
                  </div>
                </Link>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
                <ShieldCheck className="size-10 text-muted-foreground/60" aria-hidden="true" />
                <p className="font-sans text-xs">
                  {latestScan
                    ? "No vulnerabilities identified in the latest scan."
                    : "No scan results available yet. Run your first scan to populate findings."}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FindingStatBox({
  severity,
  count,
  label,
  desc,
}: {
  severity: Severity;
  count: number;
  label: string;
  desc: string;
}) {
  const Icon = SEVERITY_ICONS[severity];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-border bg-surface p-3.5 tech-shadow transition-colors hover:border-outline",
        SEVERITY_BORDER_CLASSES[severity]
      )}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className={cn("font-mono text-[10px] font-bold tracking-wider", SEVERITY_TEXT_CLASSES[severity])}>
          {label}
        </span>
        <Icon className={cn("size-4", SEVERITY_TEXT_CLASSES[severity])} aria-hidden="true" />
      </div>
      <div className="mb-0.5 font-sans text-2xl font-bold text-foreground">
        {count}
      </div>
      <div className="truncate font-mono text-[10px] text-muted-foreground">
        {desc}
      </div>
    </div>
  );
}
