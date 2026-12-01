"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronRight,
  Code2,
  Eye,
  Folder,
  FolderOpen,
  History,
  Loader2,
  Plus,
  Radar,
  Search,
  Settings,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, Scan } from "@codesentinel/shared";

import { NewProjectDialog } from "@/components/new-project-dialog";
import { NewScanDialog } from "@/components/new-scan-dialog";
import { ProjectDetail } from "@/components/project-detail";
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
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDate, SCAN_STATUS_LABELS, SCAN_STATUS_STYLES } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function ProjectsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <ProjectsContent />
    </Suspense>
  );
}

function ProjectsContent() {
  const searchParams = useSearchParams();
  const projectId = Number(searchParams.get("project")) || null;

  if (projectId) {
    return <ProjectDetail projectId={projectId} />;
  }
  return <ProjectsAndScansHub />;
}

interface ScanWithProject {
  scan: Scan;
  projectName: string;
  projectSource: string;
}

function ProjectsAndScansHub() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "scans" ? "scans" : "projects";

  const [activeTab, setActiveTab] = useState<"projects" | "scans">(initialTab);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [allScans, setAllScans] = useState<ScanWithProject[] | null>(null);
  const [loadingScans, setLoadingScans] = useState(false);
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [startingProjectId, setStartingProjectId] = useState<number | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      const data = await api.listProjects();
      setProjects(data);
    } catch {
      setProjects([]);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects, refreshKey]);

  useEffect(() => {
    if (activeTab === "scans" && projects && projects.length > 0) {
      setLoadingScans(true);
      Promise.all(
        projects.map(async (project) => {
          try {
            const projectScans = await api.listProjectScans(project.id);
            return projectScans.map((s) => ({
              scan: s,
              projectName: project.name,
              projectSource: project.source_type,
            }));
          } catch {
            return [];
          }
        })
      )
        .then((nested) => {
          const flat = nested.flat().sort((a, b) => {
            const timeA = new Date(a.scan.started_at || a.scan.created_at || 0).getTime();
            const timeB = new Date(b.scan.started_at || b.scan.created_at || 0).getTime();
            return timeB - timeA;
          });
          setAllScans(flat);
        })
        .finally(() => setLoadingScans(false));
    }
  }, [activeTab, projects]);

  async function handleQuickScan(project: Project) {
    setStartingProjectId(project.id);
    try {
      toast.info(`Starting security scan for ${project.name}...`);
      const scan = await api.createScan(project.id);
      toast.success(`Scan #${scan.id} launched`);
      router.push(`/scan?scan=${scan.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to launch scan");
      setStartingProjectId(null);
    }
  }

  const filteredProjects = useMemo(() => {
    if (!projects) return [];
    if (!search.trim()) return projects;
    const q = search.toLowerCase();
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.repo_url?.toLowerCase().includes(q) ||
        p.local_path?.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const filteredScans = useMemo(() => {
    if (!allScans) return [];
    if (!search.trim()) return allScans;
    const q = search.toLowerCase();
    return allScans.filter(
      (item) =>
        item.projectName.toLowerCase().includes(q) ||
        String(item.scan.id).includes(q) ||
        item.scan.status.toLowerCase().includes(q)
    );
  }, [allScans, search]);

  if (projects === null) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-6">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Header with Title and Unified Actions */}
      <div className="flex flex-col items-start justify-between gap-4 border-b border-border pb-4 lg:flex-row lg:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <FolderOpen className="size-7 text-primary" aria-hidden="true" />
            <h2 className="font-sans text-2xl font-semibold tracking-tight text-foreground">
              Projects &amp; Scans
            </h2>
          </div>
          <p className="font-sans text-[13px] leading-[18px] text-muted-foreground">
            Manage source repositories, launch on-demand scans, and inspect security health in one unified workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <NewScanDialog
            trigger={
              <Button type="button" variant="outline" className="text-xs font-semibold">
                <Radar className="size-4 text-primary" aria-hidden="true" />
                Quick Scan
              </Button>
            }
          />
          <NewProjectDialog
            onCreated={() => setRefreshKey((k) => k + 1)}
            trigger={
              <Button type="button" className="text-xs font-semibold cyber-glow">
                <Plus className="size-4" aria-hidden="true" />
                New Project
              </Button>
            }
          />
        </div>
      </div>

      {/* Tabs & Search Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div role="tablist" aria-label="Workspace view" className="flex w-fit items-center gap-1.5 rounded-xl border border-border bg-surface p-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "projects"}
            onClick={() => setActiveTab("projects")}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg px-4 py-1.5 font-sans text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === "projects"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-elevated hover:text-foreground"
            )}
          >
            <Folder className="size-4" aria-hidden="true" />
            Projects
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold",
                activeTab === "projects" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-surface-2 text-muted-foreground"
              )}
            >
              {projects.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "scans"}
            onClick={() => setActiveTab("scans")}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg px-4 py-1.5 font-sans text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === "scans"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-elevated hover:text-foreground"
            )}
          >
            <Radar className="size-4" aria-hidden="true" />
            Scan History
            {allScans && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold",
                  activeTab === "scans" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-surface-2 text-muted-foreground"
                )}
              >
                {allScans.length}
              </span>
            )}
          </button>
        </div>

        <div className="w-full sm:w-72">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={activeTab === "projects" ? "Filter projects..." : "Filter scans..."}
              aria-label={activeTab === "projects" ? "Filter projects" : "Filter scans"}
              className="h-9 bg-surface pl-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Projects Grid Tab */}
      {activeTab === "projects" && (
        <>
          {projects.length > 0 && filteredProjects.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface p-10 text-center">
              <p className="font-sans text-sm text-muted-foreground">
                No projects match &ldquo;{search}&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              {filteredProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  isScanning={startingProjectId === project.id}
                  onRunScan={() => handleQuickScan(project)}
                  onDelete={() => setRefreshKey((k) => k + 1)}
                />
              ))}
              <AddProjectGhostCard onCreated={() => setRefreshKey((k) => k + 1)} />
            </div>
          )}
        </>
      )}

      {/* Scans Timeline Tab */}
      {activeTab === "scans" && (
        <div className="space-y-4">
          {loadingScans ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : filteredScans.length === 0 ? (
            <div className="space-y-4 rounded-xl border border-border bg-surface p-12 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
                <Radar className="size-7" aria-hidden="true" />
              </div>
              <h3 className="font-sans text-lg font-semibold text-foreground">No Scans Recorded</h3>
              <p className="mx-auto max-w-sm font-sans text-xs text-muted-foreground">
                Run your first security scan on one of your target projects to generate vulnerability reports.
              </p>
              {projects.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleQuickScan(projects[0])}
                  className="cyber-glow"
                >
                  <Zap className="size-4" aria-hidden="true" />
                  Scan {projects[0].name}
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="divide-y divide-border/60">
                {filteredScans.map(({ scan, projectName, projectSource }) => {
                  const statusStyle =
                    SCAN_STATUS_STYLES[scan.status] ??
                    "bg-surface-2 text-muted-foreground border-border";
                  const statusLabel = SCAN_STATUS_LABELS[scan.status] ?? scan.status;

                  return (
                    <div
                      key={scan.id}
                      className="group flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-elevated/40 md:flex-row md:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-primary transition-colors group-hover:border-primary/50">
                          <Radar className="size-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-sans text-sm font-semibold text-foreground">
                              {projectName}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              Scan #{scan.id}
                            </span>
                            <span
                              className={cn(
                                "rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
                                statusStyle
                              )}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                            <span className="capitalize">{projectSource}</span>
                            <span>•</span>
                            <span>{formatDate(scan.started_at || scan.created_at)}</span>
                            {scan.findings_count !== undefined && (
                              <>
                                <span>•</span>
                                <span className={cn(scan.findings_count > 0 ? "text-critical" : "text-success")}>
                                  {scan.findings_count} {scan.findings_count === 1 ? "finding" : "findings"}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-end md:self-auto">
                        <Button asChild variant="outline" size="sm" className="text-xs font-semibold hover:border-primary hover:text-primary">
                          <Link href={`/scan?scan=${scan.id}`}>
                            <Eye className="size-4" aria-hidden="true" />
                            {scan.status === "completed" ? "Inspect Findings" : "View Live Progress"}
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProjectCard({
  project,
  isScanning,
  onRunScan,
  onDelete,
}: {
  project: Project;
  isScanning: boolean;
  onRunScan: () => void;
  onDelete?: () => void;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const score = project.last_scan_score !== null ? Math.round(project.last_scan_score) : "—";
  const findingsCount = project.last_scan_findings_count ?? 0;
  const SourceIcon = project.source_type === "github" ? Code2 : FolderOpen;

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await api.deleteProject(project.id);
      toast.success(`Project "${project.name}" deleted permanently`);
      setConfirmOpen(false);
      onDelete?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete project");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div
        onClick={() => router.push(`?project=${project.id}`)}
        className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface p-5 tech-shadow transition-all hover:border-primary/50"
      >
        <div className="pointer-events-none absolute right-0 top-0 -mr-16 -mt-16 size-32 rounded-full bg-primary/10 blur-2xl transition-all group-hover:bg-primary/20" />

        <div>
          {/* Card Header */}
          <div className="relative z-10 mb-3 flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-primary transition-colors group-hover:border-primary/50">
                <SourceIcon className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <Link
                  href={`?project=${project.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="block truncate font-sans text-base font-semibold text-foreground transition-colors hover:text-primary group-hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {project.name}
                </Link>
                <p className="max-w-[200px] truncate font-mono text-xs text-muted-foreground">
                  {project.repo_url ?? `local: ${project.local_path}`}
                </p>
              </div>
            </div>

            <Badge variant="outline" className="shrink-0 px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {project.source_type === "github" ? "GitHub" : "Local"}
            </Badge>
          </div>

          {/* Metrics Box */}
          <div className="relative z-10 mb-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-border bg-background/80 p-2.5">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase text-muted-foreground">
                Security Score
              </span>
              <div className="flex items-center gap-1">
                <span
                  className={cn(
                    "font-mono text-[15px] font-bold",
                    typeof project.last_scan_score === "number" && project.last_scan_score >= 85
                      ? "text-success"
                      : typeof project.last_scan_score === "number"
                      ? "text-high"
                      : "text-muted-foreground"
                  )}
                >
                  {score}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">/100</span>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background/80 p-2.5">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase text-muted-foreground">
                Issues
              </span>
              <div className="flex items-center gap-1">
                <span
                  className={cn(
                    "font-mono text-[15px] font-bold",
                    findingsCount > 0 ? "text-critical" : "text-success"
                  )}
                >
                  {project.last_scan_status ? findingsCount : "—"}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">total</span>
              </div>
            </div>
          </div>

          {/* Status indicator */}
          <div className="mb-4 flex items-center justify-between font-mono text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <History className="size-3.5" aria-hidden="true" />
              <span className="text-[11px]">
                Last scan:{" "}
                {project.last_scan_status ? (
                  <span className="font-semibold capitalize text-foreground">{project.last_scan_status}</span>
                ) : (
                  "Never"
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div
          className="relative z-10 flex items-center justify-between gap-2 border-t border-border pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="sm"
            disabled={isScanning}
            onClick={onRunScan}
            className="h-8 gap-1.5 px-3.5 text-xs font-semibold cyber-glow"
          >
            {isScanning ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Scanning…</span>
              </>
            ) : (
              <>
                <Zap className="size-3.5" aria-hidden="true" />
                <span>Run Scan</span>
              </>
            )}
          </Button>

          <div className="flex items-center gap-1.5">
            {project.last_scan_id && (
              <Link
                href={`/scan?scan=${project.last_scan_id}`}
                className="flex items-center gap-0.5 rounded px-1.5 py-1 font-sans text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Findings</span>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            )}
            <Link
              href={`?project=${project.id}`}
              className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Project Details & Settings"
              aria-label={`Inspect ${project.name} details`}
            >
              <Settings className="size-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="cursor-pointer rounded p-1.5 text-muted-foreground transition-colors hover:bg-critical/10 hover:text-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Permanently Delete Project"
              aria-label={`Delete project ${project.name}`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Delete Project Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="size-5 text-critical" aria-hidden="true" />
              Delete Project
            </DialogTitle>
            <DialogDescription>
              Permanently delete project <span className="font-semibold text-foreground">{project.name}</span> and all its scans and findings? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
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
    </>
  );
}

function AddProjectGhostCard({ onCreated }: { onCreated: () => void }) {
  return (
    <NewProjectDialog
      onCreated={onCreated}
      trigger={
        <button
          type="button"
          className="group flex min-h-[240px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-5 text-center transition-all hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
            <Plus className="size-6" aria-hidden="true" />
          </div>
          <h3 className="mb-1 font-sans text-base font-semibold text-foreground transition-colors group-hover:text-primary">
            New Project
          </h3>
          <p className="max-w-[200px] font-sans text-xs text-muted-foreground">
            Connect local workspace or git repository to start scanning.
          </p>
        </button>
      }
    />
  );
}

