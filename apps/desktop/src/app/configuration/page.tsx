"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Finding, FindingStatus, Project, Severity } from "@codesentinel/shared";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ListChecks,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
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
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ConfigItem {
  id: string;
  ruleId: string;
  title: string;
  file: string;
  line: number;
  type: string;
  status: "active" | "resolved" | "ignored";
  severity: "critical" | "high" | "medium" | "low" | "info";
  description: string;
  remediation?: string;
  codeSnippet?: string;
  detectedAt?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYPE_COLORS: Record<string, string> = {
  "Insecure Defaults": "bg-high/15 text-high border-high/30",
  "Open CORS": "bg-critical/15 text-critical border-critical/30",
  "Missing Headers": "bg-primary/15 text-primary border-primary/30",
  "Debug Mode": "bg-secondary/15 text-secondary border-secondary/30",
};

function mapBackendStatus(status?: FindingStatus): ConfigItem["status"] {
  if (status === "resolved") return "resolved";
  if (status === "false_positive") return "ignored";
  return "active";
}

function mapConfigStatusToBackend(status: ConfigItem["status"]): FindingStatus {
  if (status === "resolved") return "resolved";
  if (status === "ignored") return "false_positive";
  return "open";
}

export default function ConfigurationPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [config, setConfigs] = useState<ConfigItem[] | null>(null);
  const [selectedConfig, setSelectedConfig] = useState<ConfigItem | null>(null);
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
        const page = await api.getFindings(latestScanId, { category: "configuration" });
        if (page.items.length > 0) {
          const mapped: ConfigItem[] = page.items.map((f: Finding, i: number) => ({
            id: f.id || `cfg-${i}`,
            ruleId: f.rule_id || "cfg-rule",
            title: f.title,
            type: f.title.toLowerCase().includes("cors")
              ? "Open CORS"
              : f.title.toLowerCase().includes("header")
                ? "Missing Headers"
                : f.title.toLowerCase().includes("debug")
                  ? "Debug Mode"
                  : "Insecure Defaults",
            file: f.file || "unknown",
            line: f.line_start || 1,
            severity: (f.severity as Severity) || "medium",
            status: mapBackendStatus(f.status),
            description: f.description || f.title,
            remediation:
              f.remediation ||
              "Review and update configuration parameters according to security baselines.",
            codeSnippet: f.code_snippet || undefined,
            detectedAt: f.created_at || new Date().toISOString(),
          }));
          setConfigs(mapped);
          setSelectedConfig(mapped[0]);
          return;
        }
      }
      setConfigs([]);
      setSelectedConfig(null);
    } catch {
      setConfigs([]);
      setSelectedConfig(null);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  if (config === null) {
    return (
      <div className="space-y-6 max-w-[1440px] mx-auto">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const handleUpdateStatus = async (id: string, newStatus: ConfigItem["status"]) => {
    if (updatingId !== null) return;
    setUpdatingId(id);
    try {
      if (UUID_REGEX.test(id)) {
        await api.updateFindingStatus(id, mapConfigStatusToBackend(newStatus));
      }
      setConfigs((prev) =>
        prev ? prev.map((s) => (s.id === id ? { ...s, status: newStatus } : s)) : null
      );
      if (selectedConfig?.id === id) {
        setSelectedConfig((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
      toast.success(`Configuration issue status updated to ${newStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to persist configuration status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReaudit = async () => {
    if (!selectedProjectId || scanning) {
      toast.error("Select a scanned project first");
      return;
    }
    setScanning(true);
    try {
      const scan = await api.createScan(Number(selectedProjectId));
      toast.success(`Configuration audit scan #${scan.id} started`, {
        action: {
          label: "View Live",
          onClick: () => router.push(`/scan?scan=${scan.id}`),
        },
      });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start configuration audit");
    } finally {
      setScanning(false);
    }
  };

  const filtered = config.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.file.toLowerCase().includes(search.toLowerCase()) ||
      item.ruleId.toLowerCase().includes(search.toLowerCase()) ||
      item.description.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "all" || item.type === typeFilter;
    const matchesStatus = statusFilter === "all" || item.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const totalConfigs = config.length;
  const activeCount = config.filter((s) => s.status === "active").length;
  const resolvedCount = config.filter((s) => s.status === "resolved").length;

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <SlidersHorizontal className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans">
              Configuration & Hardening Assessment
            </h2>
          </div>
          <p className="text-sm leading-5 text-muted-foreground font-sans">
            Static analysis of framework settings, CORS policies, environment defaults, and security headers.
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
            onClick={handleReaudit}
            className="font-mono text-xs"
          >
            {scanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {scanning ? "Starting Audit..." : "Re-audit Config"}
          </Button>
        </div>
      </header>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="ACTIVE ISSUES"
          value={activeCount}
          Icon={AlertTriangle}
          desc="Unmitigated misconfigurations"
          highlight={activeCount > 0 ? "text-critical" : "text-success"}
        />
        <StatCard
          label="RESOLVED ISSUES"
          value={resolvedCount}
          Icon={BadgeCheck}
          desc="Hardened & validated"
          highlight="text-success"
        />
        <StatCard
          label="TOTAL AUDITED"
          value={totalConfigs}
          Icon={SlidersHorizontal}
          desc="Evaluated configuration points"
          highlight="text-primary"
        />
        <StatCard
          label="HARDENING POLICY"
          value="ENFORCED"
          Icon={Shield}
          desc="Security baseline checks"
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
            placeholder="Search configurations by rule, title, or file..."
            aria-label="Search configuration findings"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-9" aria-label="Filter by issue type">
                <SelectValue placeholder="All Issue Types" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Issue Types</SelectItem>
                <SelectItem value="Insecure Defaults">Insecure Defaults</SelectItem>
                <SelectItem value="Open CORS">Open CORS</SelectItem>
                <SelectItem value="Missing Headers">Missing Headers</SelectItem>
                <SelectItem value="Debug Mode">Debug Mode</SelectItem>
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
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="ignored">Ignored</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Main Grid: Configs List & Remediation Drawer */}
      {projects.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-12 text-center space-y-3">
          <SlidersHorizontal className="h-10 w-10 text-primary mx-auto" aria-hidden="true" />
          <h3 className="text-base font-semibold text-foreground font-sans">No Scanned Projects Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto font-sans">
            Run a security scan on a project first to audit framework configuration, headers, and hardening defaults.
          </p>
          <Button asChild size="sm">
            <Link href="/projects">Go to Projects</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Configs Table (8 cols) */}
          <div className="lg:col-span-8 bg-surface border border-border rounded-lg tech-shadow overflow-hidden flex flex-col">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase pl-4">
                    CONFIGURATION CHECK
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    TYPE
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    SEVERITY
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
                {filtered.map((item) => {
                  const isSelected = selectedConfig?.id === item.id;
                  return (
                    <TableRow
                      key={item.id}
                      onClick={() => setSelectedConfig(item)}
                      data-state={isSelected ? "selected" : undefined}
                      className={cn(
                        "cursor-pointer",
                        isSelected && "border-l-2 border-l-primary"
                      )}
                    >
                      <TableCell className="pl-4 text-foreground font-semibold">
                        <div className="flex items-center gap-2">
                          {item.status === "active" ? (
                            <ListChecks className="h-4 w-4 text-critical shrink-0" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
                          )}
                          <span>{item.title}</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground block mt-0.5">{item.ruleId}</span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap",
                            TYPE_COLORS[item.type] ?? "border-border text-muted-foreground"
                          )}
                        >
                          {item.type}
                        </span>
                      </TableCell>
                      <TableCell>
                        <SeverityBadge severity={item.severity} size="sm" uppercase />
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border uppercase",
                            item.status === "active"
                              ? "bg-critical/15 text-critical border-critical/30"
                              : item.status === "resolved"
                                ? "bg-success/15 text-success border-success/30"
                                : "bg-surface-2 text-muted-foreground border-border"
                          )}
                        >
                          {item.status}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4 text-[11px] text-muted-foreground truncate max-w-[130px]">
                        {item.file}:{item.line}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                      No configuration issues found matching the filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Remediation & Details Drawer (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {selectedConfig ? (
              <div className="bg-surface border border-border rounded-lg p-4 tech-shadow space-y-4">
                <div className="flex justify-between items-start gap-2 border-b border-border pb-2.5">
                  <div>
                    <span className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                      Configuration Finding Detail
                    </span>
                    <h3 className="text-lg leading-6 font-bold text-foreground font-sans mt-0.5">
                      {selectedConfig.title}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold border font-mono shrink-0",
                      TYPE_COLORS[selectedConfig.type]
                    )}
                  >
                    {selectedConfig.type}
                  </span>
                </div>

                {/* Meta Spec */}
                <div className="space-y-2 bg-background p-2.5 rounded border border-border font-mono text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">FILE PATH</span>
                    <span className="text-foreground truncate max-w-[180px]">{selectedConfig.file}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">LINE NUMBER</span>
                    <span className="text-foreground">{selectedConfig.line}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">RULE ID</span>
                    <span className="text-secondary">{selectedConfig.ruleId}</span>
                  </div>
                  {selectedConfig.detectedAt && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">DETECTED</span>
                      <span className="text-muted-foreground">{formatDate(selectedConfig.detectedAt)}</span>
                    </div>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <h4 className="text-[11px] leading-4 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                    Description
                  </h4>
                  <p className="text-[13px] leading-5 text-muted-foreground font-sans">
                    {selectedConfig.description}
                  </p>
                </div>

                {/* Code / Config Snippet */}
                {selectedConfig.codeSnippet && (
                  <div className="bg-background border border-border rounded p-2.5 space-y-1">
                    <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground font-mono uppercase">
                      <span>Config Snippet</span>
                    </div>
                    <pre className="text-xs font-mono text-foreground truncate select-all overflow-x-auto">
                      {selectedConfig.codeSnippet}
                    </pre>
                  </div>
                )}

                {/* Remediation Guide */}
                <div className="space-y-1.5">
                  <h4 className="text-[11px] leading-4 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                    Remediation Guidance
                  </h4>
                  <p className="text-xs leading-[18px] text-muted-foreground font-sans">
                    {selectedConfig.remediation ||
                      "Update the configuration file to comply with secure baseline defaults."}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 border-t border-border grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updatingId !== null || selectedConfig.status === "resolved"}
                    onClick={() => handleUpdateStatus(selectedConfig.id, "resolved")}
                    className="font-mono text-[11px] border-success/40 bg-success/15 text-success hover:bg-success/25 hover:text-success"
                  >
                    {updatingId === selectedConfig.id ? (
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
                    disabled={updatingId !== null || selectedConfig.status === "ignored"}
                    onClick={() => handleUpdateStatus(selectedConfig.id, "ignored")}
                    className="font-mono text-[11px]"
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Ignore / False
                  </Button>
                  {selectedConfig.status !== "active" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updatingId !== null}
                      onClick={() => handleUpdateStatus(selectedConfig.id, "active")}
                      className="col-span-2 font-mono text-[11px] border-primary/40 text-primary hover:bg-primary/15"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reopen Configuration Issue
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-surface border border-border rounded-lg p-10 text-center text-muted-foreground text-sm">
                Select a configuration issue to inspect details and remediation guidance.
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
