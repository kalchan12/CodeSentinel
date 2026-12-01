"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Finding, FindingStatus, Project } from "@codesentinel/shared";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SecretItem {
  id: string;
  ruleId: string;
  title: string;
  type: string;
  file: string;
  line: number;
  commit?: string;
  maskedSecret: string;
  severity: "critical" | "high" | "medium";
  confidence: "high" | "medium" | "low";
  status: "active" | "rotated" | "ignored";
  detectedAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYPE_COLORS: Record<string, string> = {
  "Cloud Credential": "bg-high/15 text-high border-high/30",
  "API Token": "bg-primary/15 text-primary border-primary/30",
  "Auth Secret": "bg-critical/15 text-critical border-critical/30",
  "Database URI": "bg-secondary/15 text-secondary border-secondary/30",
};

function mapBackendStatus(status?: FindingStatus): SecretItem["status"] {
  if (status === "resolved") return "rotated";
  if (status === "false_positive") return "ignored";
  return "active";
}

function mapSecretStatusToBackend(status: SecretItem["status"]): FindingStatus {
  if (status === "rotated") return "resolved";
  if (status === "ignored") return "false_positive";
  return "open";
}

export default function SecretsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [secrets, setSecrets] = useState<SecretItem[] | null>(null);
  const [selectedSecret, setSelectedSecret] = useState<SecretItem | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    try {
      const projectList = await api.listProjects();
      const withScans = projectList.filter((p) => p.last_scan_id != null);
      setProjects(withScans);

      if (withScans.length > 0) {
        const chosen =
          (selectedProjectId
            ? withScans.find((p) => String(p.id) === selectedProjectId)
            : undefined) ?? withScans[0];

        if (String(chosen.id) !== selectedProjectId) {
          setSelectedProjectId(String(chosen.id));
        }

        const latestScanId = chosen.last_scan_id!;
        const page = await api.getFindings(latestScanId, { category: "secrets" });
        if (page.items.length > 0) {
          const mapped: SecretItem[] = page.items.map((f: Finding, i: number) => ({
            id: f.id || `sec-${i}`,
            ruleId: f.rule_id || "gitleaks-secret",
            title: f.title,
            type: String(f.evidence?.leak_type ?? "").includes("aws")
              ? "Cloud Credential"
              : String(f.evidence?.leak_type ?? "").includes("key")
                ? "API Token"
                : "Auth Secret",
            file: f.file || "unknown",
            line: f.line_start || 1,
            commit: (f.evidence?.commit as string) || "HEAD",
            maskedSecret: f.code_snippet
              ? f.code_snippet.slice(0, 8) + "****************"
              : "****************",
            severity: (f.severity as "critical" | "high" | "medium") || "high",
            confidence: (f.confidence as "high" | "medium" | "low") || "high",
            status: mapBackendStatus(f.status),
            detectedAt: f.created_at || new Date().toISOString(),
          }));
          setSecrets(mapped);
          setSelectedSecret(mapped[0]);
          return;
        }
      }
      setSecrets([]);
      setSelectedSecret(null);
    } catch {
      setSecrets([]);
      setSelectedSecret(null);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  if (secrets === null) {
    return (
      <div className="space-y-6 max-w-[1440px] mx-auto">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleUpdateStatus = async (id: string, newStatus: SecretItem["status"]) => {
    if (updatingId !== null) return;
    setUpdatingId(id);
    try {
      if (UUID_REGEX.test(id)) {
        await api.updateFindingStatus(id, mapSecretStatusToBackend(newStatus));
      }
      setSecrets((prev) =>
        prev ? prev.map((s) => (s.id === id ? { ...s, status: newStatus } : s)) : null
      );
      if (selectedSecret?.id === id) {
        setSelectedSecret((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
      toast.success(`Secret status updated to ${newStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to persist secret status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleTriggerScan = async () => {
    if (!selectedProjectId || scanning) {
      toast.error("Select a scanned project first");
      return;
    }
    setScanning(true);
    try {
      const scan = await api.createScan(Number(selectedProjectId));
      toast.success(`Security scan #${scan.id} started`, {
        action: {
          label: "View Live",
          onClick: () => router.push(`/scan?scan=${scan.id}`),
        },
      });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start scan");
    } finally {
      setScanning(false);
    }
  };

  const filtered = secrets.filter((sec) => {
    const matchesSearch =
      sec.title.toLowerCase().includes(search.toLowerCase()) ||
      sec.file.toLowerCase().includes(search.toLowerCase()) ||
      sec.ruleId.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "all" || sec.type === typeFilter;
    const matchesStatus = statusFilter === "all" || sec.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const totalSecrets = secrets.length;
  const activeCount = secrets.filter((s) => s.status === "active").length;
  const rotatedCount = secrets.filter((s) => s.status === "rotated").length;

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Lock className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans">
              Secret Detection & Credential Hygiene
            </h2>
          </div>
          <p className="text-sm leading-5 text-muted-foreground font-sans">
            Gitleaks & Git-hygiene scanner results with automated token redaction and rotation tracking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 && (
            <div className="w-56">
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="bg-surface border-border text-xs font-mono h-9" aria-label="Select scanned project">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent className="text-xs font-mono">
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={scanning || !selectedProjectId}
            onClick={handleTriggerScan}
            className="font-mono text-xs"
          >
            {scanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <History className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {scanning ? "Starting Scan..." : "Re-scan Secrets"}
          </Button>
        </div>
      </header>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="ACTIVE LEAKS"
          value={activeCount}
          Icon={KeyRound}
          desc="Unresolved credential exposures"
          highlight={activeCount > 0 ? "text-critical" : "text-success"}
        />
        <StatCard
          label="ROTATED SECRETS"
          value={rotatedCount}
          Icon={BadgeCheck}
          desc="Safely rotated & invalidated"
          highlight="text-success"
        />
        <StatCard
          label="TOTAL DETECTIONS"
          value={totalSecrets}
          Icon={Lock}
          desc="Tracked across repositories"
          highlight="text-primary"
        />
        <StatCard
          label="REDACTION ENGINE"
          value="ENFORCED"
          Icon={ShieldCheck}
          desc="Zero raw secrets persisted"
          highlight="text-secondary"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-surface border border-border rounded-lg p-4 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            className="pl-9 bg-background text-sm font-mono"
            placeholder="Search secrets by rule, file, or token type..."
            aria-label="Search secrets"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-9" aria-label="Filter by secret type">
                <SelectValue placeholder="All Secret Types" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Secret Types</SelectItem>
                <SelectItem value="Cloud Credential">Cloud Credentials</SelectItem>
                <SelectItem value="API Token">API Tokens</SelectItem>
                <SelectItem value="Auth Secret">Auth Secrets</SelectItem>
                <SelectItem value="Database URI">Database URIs</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-9" aria-label="Filter by status">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active Only</SelectItem>
                <SelectItem value="rotated">Rotated</SelectItem>
                <SelectItem value="ignored">Ignored</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Main Grid: Secrets List & Remediation Drawer */}
      {projects.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-12 text-center space-y-3">
          <Lock className="h-10 w-10 text-primary mx-auto" aria-hidden="true" />
          <h3 className="text-base font-semibold text-foreground font-sans">No Scanned Projects Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto font-sans">
            Run a security scan on a project first to inspect Gitleaks credential exposures and rotation playbooks.
          </p>
          <Button asChild size="sm">
            <Link href="/projects">Go to Projects</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Secrets Table (8 cols) */}
          <div className="lg:col-span-8 bg-surface border border-border rounded-lg tech-shadow overflow-hidden flex flex-col">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase pl-4">
                    EXPOSED SECRET
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    TYPE
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    MASKED VALUE
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    STATUS
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase pr-4">
                    LOCATION
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-[13px] font-mono">
                {filtered.map((sec) => {
                  const isSelected = selectedSecret?.id === sec.id;
                  const isRevealed = revealedIds.has(sec.id);
                  return (
                    <TableRow
                      key={sec.id}
                      onClick={() => setSelectedSecret(sec)}
                      data-state={isSelected ? "selected" : undefined}
                      className={cn(
                        "cursor-pointer",
                        isSelected && "border-l-2 border-l-primary"
                      )}
                    >
                      <TableCell className="pl-4 text-foreground font-semibold">
                        <div className="flex items-center gap-2">
                          {sec.status === "active" ? (
                            <Unlock className="h-4 w-4 text-critical shrink-0" aria-hidden="true" />
                          ) : (
                            <Lock className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
                          )}
                          <span>{sec.title}</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground block mt-0.5">{sec.ruleId}</span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap",
                            TYPE_COLORS[sec.type] ?? "border-border text-muted-foreground"
                          )}
                        >
                          {sec.type}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <span>{isRevealed ? sec.maskedSecret : "••••••••••••••••"}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleReveal(sec.id);
                            }}
                            className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title={isRevealed ? "Hide" : "Show preview"}
                            aria-label={isRevealed ? "Hide masked secret" : "Show masked secret preview"}
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border uppercase",
                            sec.status === "active"
                              ? "bg-critical/15 text-critical border-critical/30"
                              : sec.status === "rotated"
                                ? "bg-success/15 text-success border-success/30"
                                : "bg-surface-2 text-muted-foreground border-border"
                          )}
                        >
                          {sec.status}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4 text-[11px] text-muted-foreground truncate max-w-[130px]">
                        {sec.file}:{sec.line}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                      No secrets found matching the filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Remediation & Details Drawer (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {selectedSecret ? (
              <div className="bg-surface border border-border rounded-lg p-4 tech-shadow space-y-4">
                <div className="flex justify-between items-start gap-2 border-b border-border pb-2.5">
                  <div>
                    <span className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                      Secret Incident Detail
                    </span>
                    <h3 className="text-lg leading-6 font-bold text-foreground font-sans mt-0.5">
                      {selectedSecret.title}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold border font-mono shrink-0",
                      TYPE_COLORS[selectedSecret.type]
                    )}
                  >
                    {selectedSecret.type}
                  </span>
                </div>

                {/* Meta Spec */}
                <div className="space-y-2 bg-background p-2.5 rounded border border-border font-mono text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">FILE PATH</span>
                    <span className="text-foreground truncate max-w-[180px]">{selectedSecret.file}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">LINE NUMBER</span>
                    <span className="text-foreground">{selectedSecret.line}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">LAST COMMIT</span>
                    <span className="text-secondary">{selectedSecret.commit}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">DETECTED</span>
                    <span className="text-muted-foreground">{formatDate(selectedSecret.detectedAt)}</span>
                  </div>
                </div>

                {/* Redacted Token Box */}
                <div className="bg-background border border-critical/30 rounded p-2.5 space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold text-critical font-mono uppercase">
                    <span>Redacted Secret Preview</span>
                    <span className="text-[9px] text-muted-foreground">NEVER EXPOSED IN LOGS</span>
                  </div>
                  <pre className="text-xs font-mono text-foreground truncate select-all">
                    {selectedSecret.maskedSecret}
                  </pre>
                </div>

                {/* Rotation Playbook */}
                <div className="space-y-2">
                  <h4 className="text-[11px] leading-4 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                    Rotation & Remediation Playbook
                  </h4>
                  <ol className="text-xs leading-[18px] text-muted-foreground font-sans space-y-1 list-decimal pl-4">
                    <li>
                      <strong className="text-foreground">Revoke Immediately:</strong> Invalidate this credential in your provider console.
                    </li>
                    <li>
                      <strong className="text-foreground">Erase from Git:</strong> Use{" "}
                      <code className="text-secondary font-mono">git filter-repo</code> or BFG Repo-Cleaner to rewrite history.
                    </li>
                    <li>
                      <strong className="text-foreground">Re-issue safely:</strong> Inject the new secret into environment variables or a vault.
                    </li>
                  </ol>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 border-t border-border grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updatingId !== null || selectedSecret.status === "rotated"}
                    onClick={() => handleUpdateStatus(selectedSecret.id, "rotated")}
                    className="font-mono text-[11px] border-success/40 bg-success/15 text-success hover:bg-success/25 hover:text-success"
                  >
                    {updatingId === selectedSecret.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Mark Rotated
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updatingId !== null || selectedSecret.status === "ignored"}
                    onClick={() => handleUpdateStatus(selectedSecret.id, "ignored")}
                    className="font-mono text-[11px]"
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Ignore / False
                  </Button>
                  {selectedSecret.status !== "active" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updatingId !== null}
                      onClick={() => handleUpdateStatus(selectedSecret.id, "active")}
                      className="col-span-2 font-mono text-[11px] border-primary/40 text-primary hover:bg-primary/15"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reopen Secret Finding
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-surface border border-border rounded-lg p-10 text-center text-muted-foreground text-sm">
                Select a secret to inspect leak history and rotation playbook.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  Icon,
  desc,
  highlight,
}: {
  label: string;
  value: string | number;
  Icon: LucideIcon;
  desc: string;
  highlight: string;
}) {
  return (
    <div className="bg-surface border border-border rounded-lg p-4 tech-shadow flex flex-col justify-between">
      <div className="flex justify-between items-start mb-1">
        <span className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono">
          {label}
        </span>
        <Icon className={cn("h-4 w-4 shrink-0", highlight)} aria-hidden="true" />
      </div>
      <div className={cn("text-3xl leading-9 font-bold font-sans", highlight)}>
        {value}
      </div>
      <p className="text-[11px] leading-4 text-muted-foreground font-mono mt-1">
        {desc}
      </p>
    </div>
  );
}
