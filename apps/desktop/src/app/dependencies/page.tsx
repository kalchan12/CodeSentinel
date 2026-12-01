"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { Finding, Project, Severity } from "@codesentinel/shared";
import {
  AlertTriangle,
  CheckSquare,
  Copy,
  Network,
  Package,
  Puzzle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

export interface DependencyItem {
  id: string;
  name: string;
  version: string;
  latestVersion: string;
  ecosystem: "npm" | "PyPI" | "Go" | "crates.io";
  manifest: string;
  license: string;
  vulnerabilityCount: number;
  maxSeverity: "critical" | "high" | "medium" | "low" | "none";
  advisories: {
    id: string;
    title: string;
    severity: "critical" | "high" | "medium" | "low";
    fixedIn?: string;
  }[];
}

const ECOSYSTEM_BADGES: Record<string, string> = {
  npm: "bg-critical/15 text-critical border-critical/30",
  PyPI: "bg-secondary/15 text-secondary border-secondary/30",
  Go: "bg-high/15 text-high border-high/30",
  "crates.io": "bg-primary/15 text-primary border-primary/30",
};

export default function DependenciesPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [dependencies, setDependencies] = useState<DependencyItem[] | null>(null);
  const [selectedDep, setSelectedDep] = useState<DependencyItem | null>(null);
  const [search, setSearch] = useState("");
  const [ecosystemFilter, setEcosystemFilter] = useState("all");
  const [vulnOnly, setVulnOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (notify = false) => {
    if (notify) setRefreshing(true);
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
        const page = await api.getFindings(latestScanId, { category: "dependency" });
        if (page.items.length > 0) {
          const mapped: DependencyItem[] = page.items.map((f: Finding, i: number) => {
            const pkgName = f.title.split(" ")[0] || "dependency";
            const currentVer = f.evidence?.installed_version || f.title.split(" ")[1] || "1.0.0";
            return {
              id: f.id || `dep-${i}`,
              name: pkgName,
              version: String(currentVer),
              latestVersion: "latest",
              ecosystem: (f.evidence?.ecosystem as "npm" | "PyPI" | "Go" | "crates.io") || "PyPI",
              manifest: f.file || "requirements.txt",
              license: "Open Source",
              vulnerabilityCount: 1,
              maxSeverity: (f.severity as "critical" | "high" | "medium" | "low") || "medium",
              advisories: [
                {
                  id: f.rule_id || "OSV-ADVISORY",
                  title: f.description || f.title,
                  severity: (f.severity as "critical" | "high" | "medium" | "low") || "medium",
                  fixedIn: f.remediation?.match(/to\s+([0-9.]+)/i)?.[1],
                },
              ],
            };
          });
          setDependencies(mapped);
          setSelectedDep(mapped[0]);
          if (notify) toast.success(`Refreshed ${mapped.length} dependency records`);
          return;
        }
      }
      setDependencies([]);
      setSelectedDep(null);
      if (notify) toast.success("Dependency advisories refreshed");
    } catch (err) {
      setDependencies([]);
      setSelectedDep(null);
      if (notify) {
        toast.error(err instanceof Error ? err.message : "Failed to refresh dependency advisories");
      }
    } finally {
      if (notify) setRefreshing(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  if (dependencies === null) {
    return (
      <div className="space-y-6 max-w-[1440px] mx-auto">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const filtered = dependencies.filter((dep) => {
    const matchesSearch =
      dep.name.toLowerCase().includes(search.toLowerCase()) ||
      dep.manifest.toLowerCase().includes(search.toLowerCase());
    const matchesEco = ecosystemFilter === "all" || dep.ecosystem === ecosystemFilter;
    const matchesVuln = !vulnOnly || dep.vulnerabilityCount > 0;
    return matchesSearch && matchesEco && matchesVuln;
  });

  const totalDeps = dependencies.length;
  const vulnerableCount = dependencies.filter((d) => d.vulnerabilityCount > 0).length;
  const criticalCount = dependencies.filter((d) => d.maxSeverity === "critical").length;
  const highCount = dependencies.filter((d) => d.maxSeverity === "high").length;

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Package className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans">
              Software Dependencies (SCA)
            </h2>
          </div>
          <p className="text-sm leading-5 text-muted-foreground font-sans">
            OSV-backed manifest analysis, package licenses, and vulnerability advisory tracking.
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
            disabled={refreshing}
            onClick={() => load(true)}
            className="font-mono text-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden="true" />
            {refreshing ? "Refreshing..." : "Refresh Advisories"}
          </Button>
        </div>
      </header>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="TOTAL PACKAGES"
          value={totalDeps}
          Icon={Package}
          desc="Parsed from manifests"
          highlight="text-primary"
        />
        <StatCard
          label="VULNERABLE PACKAGES"
          value={vulnerableCount}
          Icon={ShieldAlert}
          desc="Known security advisories"
          highlight={vulnerableCount > 0 ? "text-critical" : "text-success"}
        />
        <StatCard
          label="HIGH & CRITICAL CVEs"
          value={criticalCount + highCount}
          Icon={AlertTriangle}
          desc="Require immediate patch"
          highlight="text-high"
        />
        <StatCard
          label="ECOSYSTEMS"
          value="4 ACTIVE"
          Icon={Network}
          desc="npm, PyPI, Go, Cargo"
          highlight="text-secondary"
        />
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-surface border border-border rounded-lg p-4 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            className="pl-9 bg-background text-sm font-mono"
            placeholder="Filter package name or manifest..."
            aria-label="Filter dependencies"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <Select value={ecosystemFilter} onValueChange={setEcosystemFilter}>
              <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-9" aria-label="Filter by ecosystem">
                <SelectValue placeholder="All Ecosystems" />
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                <SelectItem value="all">All Ecosystems</SelectItem>
                <SelectItem value="npm">npm</SelectItem>
                <SelectItem value="PyPI">PyPI</SelectItem>
                <SelectItem value="Go">Go</SelectItem>
                <SelectItem value="crates.io">crates.io</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVulnOnly(!vulnOnly)}
            className={cn(
              "font-mono text-xs h-9",
              vulnOnly && "bg-critical/15 text-critical border-critical/50 hover:bg-critical/20 hover:text-critical"
            )}
          >
            {vulnOnly ? (
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Square className="h-4 w-4" aria-hidden="true" />
            )}
            Vulnerable Only
          </Button>
        </div>
      </div>

      {/* Main Grid: Dependency Table & Inspect Drawer */}
      {projects.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-12 text-center space-y-3">
          <Package className="h-10 w-10 text-primary mx-auto" aria-hidden="true" />
          <h3 className="text-base font-semibold text-foreground font-sans">No Scanned Projects Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto font-sans">
            Run a security scan on a project first to inspect manifest dependencies and OSV vulnerability advisories.
          </p>
          <Button asChild size="sm">
            <Link href="/projects">Go to Projects</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Table Column (8 cols) */}
          <div className="lg:col-span-8 bg-surface border border-border rounded-lg tech-shadow overflow-hidden flex flex-col">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase pl-4">
                    PACKAGE
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    VERSION
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    ECOSYSTEM
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase">
                    STATUS
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wider font-bold font-mono uppercase pr-4">
                    MANIFEST
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-[13px] font-mono">
                {filtered.map((dep) => {
                  const isSelected = selectedDep?.id === dep.id;
                  return (
                    <TableRow
                      key={dep.id}
                      onClick={() => setSelectedDep(dep)}
                      data-state={isSelected ? "selected" : undefined}
                      className={cn(
                        "cursor-pointer",
                        isSelected && "border-l-2 border-l-primary"
                      )}
                    >
                      <TableCell className="pl-4 text-foreground font-semibold">
                        <div className="flex items-center gap-2">
                          <Puzzle className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                          <span>{dep.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{dep.version}</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border",
                            ECOSYSTEM_BADGES[dep.ecosystem] ?? "border-border text-muted-foreground"
                          )}
                        >
                          {dep.ecosystem}
                        </span>
                      </TableCell>
                      <TableCell>
                        {dep.vulnerabilityCount > 0 && dep.maxSeverity !== "none" ? (
                          <SeverityBadge
                            severity={dep.maxSeverity as Severity}
                            size="sm"
                            uppercase
                          >
                            {dep.vulnerabilityCount} VULN
                          </SeverityBadge>
                        ) : (
                          <Badge variant="success" className="font-mono text-[10px]">
                            CLEAN
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-[11px] text-muted-foreground truncate max-w-[140px]">
                        {dep.manifest}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                      No dependencies match the search criteria.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Inspect Panel Column (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {selectedDep ? (
              <div className="bg-surface border border-border rounded-lg p-4 tech-shadow space-y-4">
                <div className="flex justify-between items-start border-b border-border pb-2.5">
                  <div>
                    <span className="text-[10px] leading-3 tracking-wider font-bold text-muted-foreground font-mono uppercase">
                      Package Details
                    </span>
                    <h3 className="text-xl leading-7 font-bold text-foreground font-sans mt-0.5">
                      {selectedDep.name}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold border font-mono",
                      ECOSYSTEM_BADGES[selectedDep.ecosystem]
                    )}
                  >
                    {selectedDep.ecosystem}
                  </span>
                </div>

                {/* Version Specs */}
                <div className="grid grid-cols-2 gap-2 bg-background p-2.5 rounded border border-border font-mono text-xs">
                  <div>
                    <span className="text-muted-foreground text-[10px] block">INSTALLED</span>
                    <span className="text-foreground font-bold">{selectedDep.version}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px] block">LATEST UPSTREAM</span>
                    <span className="text-secondary font-bold">{selectedDep.latestVersion}</span>
                  </div>
                  <div className="col-span-2 pt-1.5 border-t border-border">
                    <span className="text-muted-foreground text-[10px] block">MANIFEST LOCATION</span>
                    <span className="text-muted-foreground text-[11px] truncate block">
                      {selectedDep.manifest}
                    </span>
                  </div>
                </div>

                {/* Advisories Section */}
                <div>
                  <h4 className="text-[11px] leading-4 tracking-wider font-bold text-muted-foreground font-mono uppercase mb-2">
                    Known Advisories ({selectedDep.advisories.length})
                  </h4>
                  {selectedDep.advisories.length === 0 ? (
                    <div className="p-4 rounded bg-surface-2 border border-border text-center text-sm text-success font-sans">
                      <ShieldCheck className="h-6 w-6 text-success mx-auto mb-1" aria-hidden="true" />
                      No known CVEs in OSV database for this version.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedDep.advisories.map((adv) => (
                        <div
                          key={adv.id}
                          className="bg-surface-2 border border-border rounded p-2.5 border-l-2 border-l-critical space-y-1.5"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-[11px] font-bold text-critical font-mono">
                              {adv.id}
                            </span>
                            <SeverityBadge severity={adv.severity} size="sm" uppercase />
                          </div>
                          <p className="text-xs leading-4 text-foreground font-sans">
                            {adv.title}
                          </p>
                          {adv.fixedIn && (
                            <p className="text-[11px] text-secondary font-mono pt-1">
                              Fixed in: <span className="font-bold">{adv.fixedIn}</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action Button */}
                <div className="pt-2 border-t border-border">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `npm install ${selectedDep.name}@${selectedDep.latestVersion}`
                      );
                      toast.success(`Copied update command for ${selectedDep.name}`);
                    }}
                    className="w-full font-mono text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Upgrade Command
                  </Button>
                </div>
              </div>
            ) : (
              <div className="bg-surface border border-border rounded-lg p-10 text-center text-muted-foreground text-sm">
                Select a dependency to inspect advisory details.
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
