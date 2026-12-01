"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Code2, Folder, FolderOpen, Loader2, Plus, Zap } from "lucide-react";
import { toast } from "sonner";
import type { SourceType } from "@codesentinel/shared";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { isTauri } from "@/lib/tauri";
import { cn } from "@/lib/utils";

const SOURCE_OPTIONS: { value: SourceType; label: string; hint: string }[] = [
  { value: "local", label: "Local Project", hint: "Absolute path to a directory on this machine" },
  { value: "github", label: "GitHub Repository", hint: "Cloned to a managed workspace (over HTTPS)" },
];

export function NewProjectDialog({
  onCreated,
  trigger,
}: {
  onCreated: () => void;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("local");
  const [pathOrUrl, setPathOrUrl] = useState("");
  const [autoScan, setAutoScan] = useState(true);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const payload =
        sourceType === "local"
          ? { name, description: description || null, source_type: "local" as SourceType, local_path: pathOrUrl }
          : {
              name,
              description: description || null,
              source_type: "github" as SourceType,
              repo_url: pathOrUrl,
            };
      const created = await api.createProject(payload);
      toast.success("Project created successfully");
      setOpen(false);
      setName("");
      setDescription("");
      setPathOrUrl("");
      onCreated();

      if (autoScan) {
        try {
          toast.info("Launching initial security scan...");
          const scan = await api.createScan(created.id);
          router.push(`/scan?scan=${scan.id}`);
        } catch (scanErr) {
          toast.error("Project added, but could not start scan: " + (scanErr instanceof Error ? scanErr.message : "Unknown error"));
        }
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not create project");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" className="cyber-glow">
            <Plus className="size-4" aria-hidden="true" />
            Add Project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle className="font-sans text-xl font-bold text-foreground break-words">
              New Project
            </DialogTitle>
            <DialogDescription className="mt-1 font-sans text-sm text-muted-foreground break-words">
              Local-first: source code is analyzed securely on your machine.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            {/* Project Name */}
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="name"
                className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground"
              >
                Project Name <span className="text-critical">*</span>
              </Label>
              <Input
                id="name"
                required
                placeholder="e.g. payments-api"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-background"
              />
            </div>

            {/* Source Type Selector */}
            <div className="flex flex-col gap-1.5">
              <Label className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                Source Type
              </Label>
              <div className="grid grid-cols-2 gap-3">
                {SOURCE_OPTIONS.map((option) => {
                  const isSelected = sourceType === option.value;
                  const OptionIcon = option.value === "local" ? FolderOpen : Code2;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSourceType(option.value)}
                      className={cn(
                        "flex cursor-pointer flex-col justify-between gap-1 rounded-lg border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : "border-border bg-surface-2/60 hover:border-outline hover:bg-surface-2"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <OptionIcon
                          className={cn("size-4 shrink-0", isSelected ? "text-primary" : "text-muted-foreground")}
                          aria-hidden="true"
                        />
                        <span className={cn("font-sans text-xs font-semibold", isSelected ? "text-primary" : "text-foreground")}>
                          {option.label}
                        </span>
                      </div>
                      <span className="line-clamp-2 font-sans text-[11px] leading-tight text-muted-foreground">
                        {option.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Path or URL */}
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="path-or-url"
                className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground"
              >
                {sourceType === "local" ? "Local Directory Path" : "GitHub Repository URL"}{" "}
                <span className="text-critical">*</span>
              </Label>
              <div className="flex gap-2">
                <Input
                  id="path-or-url"
                  required
                  placeholder={sourceType === "local" ? "/home/user/projects/my-app" : "https://github.com/organization/repo"}
                  value={pathOrUrl}
                  onChange={(e) => setPathOrUrl(e.target.value)}
                  className="flex-1 bg-background font-mono"
                />
                {sourceType === "local" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      if (!isTauri()) {
                        toast.info(
                          "Native directory picker is active in the Tauri desktop app. In browser mode, please enter or paste the local folder path directly.",
                          { duration: 5000 }
                        );
                        document.getElementById("path-or-url")?.focus();
                        return;
                      }
                      try {
                        const selected = await openDialog({
                          directory: true,
                          multiple: false,
                        });
                        if (selected && typeof selected === "string") {
                          setPathOrUrl(selected);
                        }
                      } catch (err) {
                        console.error("Failed to open dialog", err);
                      }
                    }}
                    className="shrink-0 text-xs"
                  >
                    <Folder className="size-4" aria-hidden="true" />
                    Browse
                  </Button>
                )}
              </div>
              {sourceType === "local" && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  Tip: specify an absolute directory path on your machine (e.g.{" "}
                  <span className="text-foreground/80">/home/user/project</span>)
                </span>
              )}
            </div>

            {/* Description */}
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="description"
                className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground"
              >
                Description <span className="font-sans font-normal normal-case text-muted-foreground/70">(optional)</span>
              </Label>
              <Input
                id="description"
                placeholder="Brief description of this target..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="bg-background"
              />
            </div>

            {/* Auto-start scan toggle */}
            <div className="flex items-center gap-2.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <input
                type="checkbox"
                id="autoScan"
                checked={autoScan}
                onChange={(e) => setAutoScan(e.target.checked)}
                className="size-4 cursor-pointer rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <label
                htmlFor="autoScan"
                className="flex cursor-pointer select-none items-center gap-1.5 font-sans text-xs font-medium text-foreground"
              >
                <Zap className="size-4 text-primary" aria-hidden="true" />
                Start security scan immediately after adding
              </label>
            </div>
          </div>

          <DialogFooter className="mt-2 flex items-center justify-end gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              className="shrink-0 whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="shrink-0 whitespace-nowrap cyber-glow"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Creating…</span>
                </>
              ) : (
                "Create Project"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
