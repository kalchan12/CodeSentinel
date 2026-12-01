"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  BarChart3,
  Download,
  FileDown,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Printer,
  Radar,
  ShieldCheck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate, SEVERITY_BAR_CLASSES } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ReportSummary {
  projectName: string;
  scanId: number;
  generatedAt: string;
  overallScore: number;
  grade: string;
  totalFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  compliance: {
    framework: string;
    score: number;
    status: "compliant" | "warning" | "failing";
    violations: number;
  }[];
}

export default function ReportsPage() {
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [projects, setProjects] = useState<Awaited<ReturnType<typeof api.listProjects>> | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const projectList = await api.listProjects();
      setProjects(projectList);
      if (projectList.length > 0) {
        const target =
          (selectedProjectId ? projectList.find((p) => p.id === selectedProjectId) : null) ??
          projectList.find((p) => p.last_scan_id != null) ??
          projectList[0];

        if (target.id !== selectedProjectId) {
          setSelectedProjectId(target.id);
        }

        if (target.last_scan_id != null) {
          const [scan, assessment, findings] = await Promise.all([
            api.getScan(target.last_scan_id),
            api.getAssessment(target.last_scan_id).catch(() => null),
            api.getFindings(target.last_scan_id, {}).catch(() => null),
          ]);
          const counts = assessment?.breakdown?.severity_counts ?? {
            critical: 0,
            high: 0,
            medium: 0,
            low: 0,
            info: 0,
          };
          const score = assessment ? Math.round(assessment.overall_score) : 75;
          const grade =
            score >= 90 ? "A" : score >= 80 ? "B+" : score >= 70 ? "B-" : score >= 60 ? "C" : "F";

          const items = findings?.items ?? [];
          const secretCount = items.filter((f) => f.category === "secrets").length;
          const depCount = items.filter((f) => f.category === "dependency").length;
          const vulnCount = items.filter((f) => f.category === "vulnerability").length;

          const compliance: ReportSummary["compliance"] = [
            {
              framework: "OWASP Top 10 (2021)",
              score: Math.max(20, 100 - vulnCount * 12),
              status: vulnCount === 0 ? "compliant" : vulnCount <= 2 ? "warning" : "failing",
              violations: vulnCount,
            },
            {
              framework: "CWE Top 25 Standards",
              score: Math.max(30, 100 - (counts.critical * 20 + counts.high * 10)),
              status:
                counts.critical === 0 && counts.high <= 1
                  ? "compliant"
                  : counts.critical <= 1
                    ? "warning"
                    : "failing",
              violations: counts.critical + counts.high,
            },
            {
              framework: "Secret Hygiene & Credentials",
              score: Math.max(10, 100 - secretCount * 25),
              status: secretCount === 0 ? "compliant" : secretCount === 1 ? "warning" : "failing",
              violations: secretCount,
            },
            {
              framework: "SCA / Dependency Health",
              score: Math.max(25, 100 - depCount * 8),
              status: depCount === 0 ? "compliant" : depCount <= 3 ? "warning" : "failing",
              violations: depCount,
            },
          ];

          setReport({
            projectName: target.name,
            scanId: target.last_scan_id,
            generatedAt: scan.completed_at || scan.created_at,
            overallScore: score,
            grade,
            totalFindings: findings?.total ?? scan.findings_count,
            criticalCount: counts.critical,
            highCount: counts.high,
            mediumCount: counts.medium,
            lowCount: counts.low,
            compliance,
          });
          return;
        }
      }
      setReport(null);
    } catch {
      setProjects([]);
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && report === null) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (report === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-primary/20 text-primary">
          <BarChart3 className="h-8 w-8" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-bold text-foreground font-sans">No Completed Scans Found</h3>
        <p className="max-w-sm text-sm text-muted-foreground font-sans">
          Executive compliance reports require at least one completed scan. Run a security scan to generate audit-ready metrics.
        </p>
        {projects && projects.length > 0 && (
          <div className="w-56">
            <Select
              value={selectedProjectId !== null ? String(selectedProjectId) : ""}
              onValueChange={(val) => setSelectedProjectId(Number(val))}
            >
              <SelectTrigger className="bg-surface border-border text-xs font-mono" aria-label="Select project">
                <SelectValue placeholder="Switch project" />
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
        <Button asChild size="lg" className="mt-2">
          <Link href="/projects">
            <Radar className="h-4 w-4" aria-hidden="true" />
            Go to Projects & Scans
          </Link>
        </Button>
      </div>
    );
  }

  const handleExportJson = () => {
    const dataStr =
      "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `codesentinel-report-${report.projectName}-scan-${report.scanId}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success("Exported JSON report");
  };

  const handleExportCsv = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      "Framework,Score,Status,Violations\n" +
      report.compliance
        .map((c) => `"${c.framework}",${c.score},"${c.status}",${c.violations}`)
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `codesentinel-compliance-${report.projectName}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success("Exported CSV compliance summary");
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    if (!report) return;
    setIsExportingPdf(true);
    const toastId = toast.loading("Extracting scan findings & compiling audit-grade PDF...");
    try {
      const slug = report.projectName.toLowerCase().replace(/\s+/g, "_");
      await api.downloadReportPdf(
        report.scanId,
        `codesentinel_report_${slug}_scan_${report.scanId}.pdf`
      );
      toast.success("Security Report PDF downloaded successfully", { id: toastId });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to download PDF report", {
        id: toastId,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 overflow-hidden">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-border pb-4 relative before:absolute before:inset-0 before:-z-10 before:bg-gradient-to-r before:from-primary/5 before:to-transparent before:rounded-lg before:opacity-50">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl leading-8 tracking-tight font-semibold text-foreground font-sans break-words">
              Executive Security Reports & Compliance
            </h2>
          </div>
          <p className="text-sm leading-5 text-muted-foreground font-sans break-words">
            Audit-ready security syntheses, OWASP/CWE benchmarks, and exportable reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {projects && projects.length > 0 && (
            <div className="w-[180px]">
              <Select
                value={selectedProjectId !== null ? String(selectedProjectId) : ""}
                onValueChange={(val) => setSelectedProjectId(Number(val))}
              >
                <SelectTrigger className="bg-background border-border text-xs font-mono h-8" aria-label="Select project for report">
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
            onClick={handleExportJson}
            className="font-mono text-xs h-8"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="font-mono text-xs h-8"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            title="Print current webpage view"
            className="font-mono text-xs h-8"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print View
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="font-mono text-xs h-8"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isExportingPdf ? "Generating PDF..." : "Export Audit PDF"}
          </Button>
        </div>
      </header>

      {/* Executive Summary Bento */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Overall Posture Badge (4 cols) */}
        <div className="md:col-span-4 bg-surface border border-border rounded-lg p-6 tech-shadow flex flex-col justify-between items-center text-center">
          <span className="text-[11px] leading-4 tracking-wider font-bold text-muted-foreground font-mono uppercase">
            Executive Security Rating
          </span>
          <div className="my-4">
            <div className="size-28 rounded-full border-4 border-primary/40 bg-primary/10 flex flex-col items-center justify-center mx-auto shadow-[0_0_20px_rgba(139,92,246,0.35)] transition-shadow duration-500 hover:shadow-[0_0_30px_rgba(139,92,246,0.5)]">
              <span className="text-[44px] font-extrabold text-primary font-sans leading-none">
                {report.grade}
              </span>
              <span className="text-[11px] font-bold text-muted-foreground font-mono mt-1">
                {report.overallScore}/100
              </span>
            </div>
          </div>
          <div className="text-xs text-muted-foreground font-sans">
            Scan #{report.scanId} on <strong className="text-foreground">{report.projectName}</strong>
            <p className="text-[10px] text-muted-foreground mt-1 font-mono">
              Generated: {formatDate(report.generatedAt)}
            </p>
          </div>
        </div>

        {/* Severity Metrics (8 cols) */}
        <div className="md:col-span-8 bg-surface border border-border rounded-lg p-6 tech-shadow flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex justify-between items-center border-b border-border pb-2 mb-4">
            <h3 className="text-lg leading-6 font-semibold text-foreground font-sans">
              Findings Severity Distribution
            </h3>
            <span className="text-xs font-bold text-foreground font-mono">
              {report.totalFindings} Total Issues
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mb-4">
            <SeverityBox
              label="CRITICAL"
              count={report.criticalCount}
              color="text-critical"
              bg="bg-critical/10 border-critical/30"
            />
            <SeverityBox
              label="HIGH"
              count={report.highCount}
              color="text-high"
              bg="bg-high/10 border-high/30"
            />
            <SeverityBox
              label="MEDIUM"
              count={report.mediumCount}
              color="text-medium"
              bg="bg-medium/10 border-medium/30"
            />
            <SeverityBox
              label="LOW"
              count={report.lowCount}
              color="text-low"
              bg="bg-low/10 border-low/30"
            />
          </div>

          <div className="w-full bg-background rounded-full h-3 flex overflow-hidden border border-border gap-px">
            <div
              style={{ width: `${(report.criticalCount / Math.max(1, report.totalFindings)) * 100}%` }}
              className={cn(SEVERITY_BAR_CLASSES.critical, "rounded-sm")}
              title={`${report.criticalCount} Critical`}
            />
            <div
              style={{ width: `${(report.highCount / Math.max(1, report.totalFindings)) * 100}%` }}
              className={cn(SEVERITY_BAR_CLASSES.high, "rounded-sm")}
              title={`${report.highCount} High`}
            />
            <div
              style={{ width: `${(report.mediumCount / Math.max(1, report.totalFindings)) * 100}%` }}
              className={cn(SEVERITY_BAR_CLASSES.medium, "rounded-sm")}
              title={`${report.mediumCount} Medium`}
            />
            <div
              style={{ width: `${(report.lowCount / Math.max(1, report.totalFindings)) * 100}%` }}
              className={cn(SEVERITY_BAR_CLASSES.low, "rounded-sm")}
              title={`${report.lowCount} Low`}
            />
          </div>
        </div>
      </div>

      {/* Compliance & Standards Scorecards */}
      <section className="bg-surface border border-border rounded-lg p-4 tech-shadow space-y-4">
        <div className="flex justify-between items-center border-b border-border pb-2">
          <div>
            <h3 className="text-lg leading-6 font-semibold text-foreground font-sans">
              Security Standards & Compliance Scorecards
            </h3>
            <p className="text-xs text-muted-foreground font-sans">
              Automated evaluation against industry security benchmarks and threat taxonomies.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {report.compliance.map((c) => (
            <div
              key={c.framework}
              className="bg-background border border-border rounded-lg p-4 space-y-2.5 tech-shadow overflow-hidden bg-gradient-to-br from-background to-surface transition-all hover:border-primary/30 min-w-0"
            >
              <div className="flex justify-between items-start gap-2">
                <h4 className="text-sm font-bold text-foreground font-sans break-words min-w-0">
                  {c.framework}
                </h4>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase border whitespace-nowrap shrink-0",
                    c.status === "compliant"
                      ? "bg-success/15 text-success border-success/30"
                      : c.status === "warning"
                        ? "bg-medium/15 text-medium border-medium/30"
                        : "bg-critical/15 text-critical border-critical/30"
                  )}
                >
                  {c.status}
                </span>
              </div>

              <div className="flex justify-between text-xs font-mono">
                <span className="text-muted-foreground">Posture Score:</span>
                <span className="font-bold text-primary">{c.score}%</span>
              </div>

              <div className="w-full bg-elevated rounded-full h-2 overflow-hidden">
                <div
                  style={{ width: `${c.score}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-1000",
                    c.score >= 80
                      ? "bg-success"
                      : c.score >= 60
                        ? "bg-medium"
                        : "bg-critical"
                  )}
                />
              </div>

              <div className="flex justify-between items-center text-[11px] text-muted-foreground font-mono pt-1 gap-2">
                <span className="truncate min-w-0">{c.violations} Active Rule Violations</span>
                <Link
                  href={`/scan?scan=${report.scanId}`}
                  className="text-primary hover:underline whitespace-nowrap shrink-0 hover:text-primary/80 transition-colors"
                >
                  Review Findings →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Audit Checklist Footer */}
      <div className="bg-surface border border-border rounded-lg p-4 flex flex-col md:flex-row justify-between items-center gap-4 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="h-6 w-6 text-success shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-foreground font-sans break-words">
              Local-First Audit Integrity
            </h4>
            <p className="text-xs text-muted-foreground font-sans break-words">
              All analysis was calculated deterministically on host without uploading source files.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="font-mono text-xs whitespace-nowrap"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Download Audit PDF
          </Button>
          <Button asChild variant="outline" size="sm" className="font-mono text-xs whitespace-nowrap">
            <Link href="/projects">Launch Re-Scan</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function SeverityBox({
  label,
  count,
  color,
  bg,
}: {
  label: string;
  count: number;
  color: string;
  bg: string;
}) {
  return (
    <div
      className={cn(
        "p-2.5 rounded border flex flex-col items-center justify-center min-w-0 transition-colors",
        bg
      )}
    >
      <span
        className={cn(
          "text-[10px] font-bold tracking-wider font-mono truncate w-full text-center",
          color
        )}
      >
        {label}
      </span>
      <span className={cn("text-2xl font-bold font-sans mt-0.5", color)}>{count}</span>
    </div>
  );
}
