"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Code2, FolderOpen, FolderX, Loader2, Play, Plus, Radar, Search } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@codesentinel/shared";

import { NewProjectDialog } from "@/components/new-project-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { SCAN_STATUS_LABELS } from "@/lib/format";

export function NewScanDialog({
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  trigger,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const setIsOpen = isControlled ? (setControlledOpen ?? (() => {})) : setInternalOpen;

  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [startingProjectId, setStartingProjectId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return api.listProjects();
      })
      .then((data) => {
        if (active) setProjects(data);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : "Failed to load projects");
          setProjects([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  async function handleStartScan(project: Project) {
    setStartingProjectId(project.id);
    try {
      const scan = await api.createScan(project.id);
      toast.success(`Scan #${scan.id} started for ${project.name}`);
      setIsOpen(false);
      router.push(`/scan?scan=${scan.id}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not start scan");
    } finally {
      setStartingProjectId(null);
    }
  }

  const filteredProjects = (projects ?? []).filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.local_path && p.local_path.toLowerCase().includes(search.toLowerCase())) ||
      (p.repo_url && p.repo_url.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="flex items-center gap-2 font-sans text-xl font-bold text-foreground break-words">
            <Radar className="size-6 shrink-0 text-primary" aria-hidden="true" />
            Run New Security Scan
          </DialogTitle>
          <DialogDescription className="mt-1 font-sans text-sm text-muted-foreground break-words">
            Select a project from your workspace to run static analysis, secrets detection, and dependency audits.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 py-2">
          {/* Search bar */}
          {projects && projects.length > 0 && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                className="bg-background pl-9 font-mono"
                placeholder="Search projects by name or path..."
                aria-label="Search projects by name or path"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          {/* Project list */}
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
                <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
                <p className="font-sans text-sm">Loading projects...</p>
              </div>
            ) : projects && projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
                  <FolderX className="size-6" aria-hidden="true" />
                </div>
                <h4 className="font-sans text-base font-semibold text-foreground">No Projects Found</h4>
                <p className="max-w-sm font-sans text-xs text-muted-foreground break-words">
                  Add your first local codebase or GitHub repository before launching a scan.
                </p>
                <div className="mt-2">
                  <NewProjectDialog
                    onCreated={() => {
                      api.listProjects().then(setProjects);
                    }}
                    trigger={
                      <Button type="button" size="sm" className="whitespace-nowrap cyber-glow">
                        <Plus className="size-4" aria-hidden="true" />
                        Add Project
                      </Button>
                    }
                  />
                </div>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="py-8 text-center font-sans text-sm text-muted-foreground break-words">
                No projects match &ldquo;{search}&rdquo;.
              </div>
            ) : (
              filteredProjects.map((project) => {
                const isStarting = startingProjectId === project.id;
                const isLocal = project.source_type === "local";
                const SourceIcon = isLocal ? FolderOpen : Code2;

                return (
                  <div
                    key={project.id}
                    className="group flex items-center justify-between gap-4 overflow-hidden rounded-xl border border-border bg-surface-2 p-3 transition-all hover:border-primary/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-elevated text-primary transition-colors group-hover:border-primary/50">
                        <SourceIcon className="size-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="truncate font-sans text-sm font-semibold text-foreground">
                            {project.name}
                          </h4>
                          <Badge variant="outline" className="shrink-0 px-1.5 py-0 font-mono text-[10px] uppercase">
                            {isLocal ? "Local" : "GitHub"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                          {project.local_path ?? project.repo_url}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                          <span>
                            {project.scan_count === 0
                              ? "Never scanned"
                              : `${project.scan_count} scan${project.scan_count > 1 ? "s" : ""} · ${
                                  project.last_scan_status
                                    ? SCAN_STATUS_LABELS[project.last_scan_status] ?? project.last_scan_status
                                    : "completed"
                                }`}
                          </span>
                          {project.last_scan_score !== null && (
                            <span className="font-bold text-secondary">
                              Score: {Math.round(project.last_scan_score)}/100
                            </span>
                          )}
                          {project.last_scan_findings_count !== null && (
                            <span className="font-bold text-critical">
                              {project.last_scan_findings_count} findings
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleStartScan(project)}
                      disabled={isStarting || startingProjectId !== null}
                      className="shrink-0 whitespace-nowrap cyber-glow"
                    >
                      {isStarting ? (
                        <>
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          <span>Starting…</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5" aria-hidden="true" />
                          <span>Run Scan</span>
                        </>
                      )}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
          <NewProjectDialog
            onCreated={() => {
              api.listProjects().then(setProjects);
            }}
            trigger={
              <button
                type="button"
                className="flex cursor-pointer items-center gap-1 font-sans text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add another project
              </button>
            }
          />
          <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
