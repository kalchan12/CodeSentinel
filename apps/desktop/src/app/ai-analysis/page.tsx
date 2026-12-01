"use client";

/* eslint-disable react-hooks/set-state-in-effect -- data loading on mount/refresh */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Confidence, Finding, Project, Severity } from "@codesentinel/shared";
import {
  AlertTriangle,
  ArrowLeftRight,
  Brain,
  ChevronRight,
  Copy,
  Folder,
  GitBranch,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeverityBadge } from "@/components/ui/severity-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DifferentialComparisonView,
  type ComparisonData,
} from "@/components/scan/differential-comparison-view";
import { api } from "@/lib/api";
import { openTerminal } from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

export interface AIInsightItem {
  id: string;
  category: "vulnerability" | "architecture" | "secret" | "refactor" | "configuration";
  title: string;
  severity: "critical" | "high" | "medium" | "low";
  confidence: "high" | "medium" | "low";
  summary: string;
  affectedFiles: string[];
  rootCause: string;
  remediationSnippet: string;
  tokenCost: number;
}

type AIStatusData = Awaited<ReturnType<typeof api.getAIStatus>>;

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  vulnerability: ShieldAlert,
  architecture: GitBranch,
  secret: KeyRound,
  refactor: Sparkles,
  configuration: SlidersHorizontal,
};

function mapFindingCategory(cat: string): AIInsightItem["category"] {
  if (cat === "secrets") return "secret";
  if (cat === "configuration") return "configuration";
  if (cat === "code_quality") return "refactor";
  if (cat === "repository") return "architecture";
  return "vulnerability";
}

function mapFindingSeverity(sev: Severity): AIInsightItem["severity"] {
  if (sev === "critical" || sev === "high" || sev === "medium" || sev === "low") {
    return sev;
  }
  return "low";
}

function mapFindingConfidence(conf: Confidence): AIInsightItem["confidence"] {
  if (conf === "high" || conf === "medium" || conf === "low") {
    return conf;
  }
  return "medium";
}

export default function AIAnalysisPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatusData | null>(null);
  const [provider, setProvider] = useState<"opencode" | "agy">("agy");
  const [model, setModel] = useState<string>("default");
  const [insights, setInsights] = useState<AIInsightItem[] | null>(null);
  const [selectedInsight, setSelectedInsight] = useState<AIInsightItem | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"insights" | "benchmark">("insights");
  const [comparison, setComparison] = useState<ComparisonData | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const status = await api.getAIStatus();
      setAiStatus(status);
      if (status.agy?.available) {
        setProvider("agy");
      } else if (status.opencode?.available) {
        setProvider("opencode");
      }
    } catch {
      // ignore when backend is unreachable
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const projList = await api.listProjects();
      setProjects(projList);

      let targetProject = projList.find((p) => p.id === selectedProjectId);
      if (!targetProject && projList.length > 0) {
        targetProject = projList.find((p) => p.last_scan_id != null) || projList[0];
        setSelectedProjectId(targetProject.id);
      }

      if (targetProject) {
        try {
          const scans = await api.listProjectScans(targetProject.id);
          const aiScan = scans.find((s) => s.correlation?.scan_type === "ai");
          if (aiScan) {
            const comp = await api.getScanComparison(aiScan.id);
            setComparison(comp as ComparisonData);
          } else {
            setComparison(null);
          }
        } catch {
          setComparison(null);
        }
      }

      if (targetProject && targetProject.last_scan_id != null) {
        const page = await api.getFindings(targetProject.last_scan_id, {});
        const aiFindings = page.items.filter(
          (f) =>
            f.analyzer === "opencode" ||
            f.analyzer === "agy" ||
            Boolean(f.metadata?.ai_summary) ||
            Boolean(f.remediation)
        );
        if (aiFindings.length > 0) {
          const mapped: AIInsightItem[] = aiFindings.map((f: Finding, i: number) => ({
            id: f.id || `ai-${i}`,
            category: mapFindingCategory(f.category),
            title: f.title || "Untitled AI Finding",
            severity: mapFindingSeverity(f.severity),
            confidence: mapFindingConfidence(f.confidence),
            summary: f.description || "No description provided.",
            affectedFiles: [f.file].filter(Boolean),
            rootCause:
              (typeof f.metadata?.root_cause === "string" ? f.metadata.root_cause : null) ||
              `Identified by ${f.analyzer} analysis engine.`,
            remediationSnippet:
              (typeof f.metadata?.remediation_example === "string"
                ? f.metadata.remediation_example
                : null) ||
              f.remediation ||
              "// Validate and sanitize user input before passing to execution sinks.",
            tokenCost: 280,
          }));
          setInsights(mapped);
          setSelectedInsight(mapped[0]);
          return;
        }
      }
      setInsights([]);
      setSelectedInsight(null);
    } catch {
      setInsights([]);
      setSelectedInsight(null);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadStatus();
    load();
  }, [loadStatus, load]);

  if (insights === null) {
    return (
      <div className="space-y-4 max-w-[1440px] mx-auto">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const handleSelectProvider = (p: "opencode" | "agy") => {
    setProvider(p);
    const models = aiStatus?.[p]?.models;
    if (models && models.length > 0) {
      setModel(models[0]);
    } else {
      setModel("default");
    }
  };

  const availableModels: string[] =
    aiStatus?.[provider]?.models && (aiStatus[provider].models?.length ?? 0) > 0
      ? aiStatus[provider].models!
      : provider === "agy"
        ? ["default", "gemini-2.5-pro", "gemini-2.5-flash"]
        : ["anthropic/claude-3-7-sonnet", "openai/gpt-4o", "ollama/qwen2.5-coder"];

  const handleRunAIReview = async () => {
    if (!selectedProjectId) {
      toast.error("Please select a project to analyze");
      return;
    }
    setAnalyzing(true);
    toast.info(`Invoking local ${provider === "opencode" ? "OpenCode" : "Antigravity CLI"} assessment...`);
    try {
      const scan = await api.runAIScan(selectedProjectId, {
        provider,
        model: model !== "default" ? model : undefined,
      });
      toast.success(`AI Scan #${scan.id} queued! Redirecting to live scan dashboard...`);
      router.push(`/scan?scan=${scan.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI Scan failed to execute");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLaunchTerminal = (prompt?: string) => {
    openTerminal({
      cmd: provider,
      projectId: selectedProjectId ?? undefined,
      initialPrompt: prompt,
    });
    toast.success(`Launched interactive ${provider === "opencode" ? "OpenCode" : "Antigravity"} session`);
  };

  const filtered = insights.filter(
    (ins) => categoryFilter === "all" || ins.category === categoryFilter
  );

  const activeProviderStatus = aiStatus?.[provider];

  return (
    <div className="max-w-[1440px] mx-auto space-y-4">
      {/* Streamlined Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <Brain className="h-6 w-6 text-primary shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-bold text-foreground font-sans">
              AI Security Analysis
            </h1>
          </div>
          <p className="text-xs text-muted-foreground font-sans mt-0.5">
            Local deep reasoning & automated patch generation powered by CLI agents.
          </p>
        </div>

        {/* Compact Controls Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Project Selector */}
          {projects.length > 0 && (
            <div className="w-48">
              <Select
                value={selectedProjectId !== null ? String(selectedProjectId) : ""}
                onValueChange={(val) => setSelectedProjectId(Number(val))}
              >
                <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-8" aria-label="Select project">
                  <span className="flex items-center gap-1.5 truncate">
                    <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                    <SelectValue placeholder="Project" />
                  </span>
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

          {/* Provider Toggle */}
          <div className="flex bg-surface-2 rounded-md p-0.5 border border-border text-xs font-mono">
            <button
              type="button"
              onClick={() => handleSelectProvider("opencode")}
              className={cn(
                "px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                provider === "opencode"
                  ? "bg-primary text-primary-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>OpenCode</span>
              {aiStatus?.opencode?.available && (
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelectProvider("agy")}
              className={cn(
                "px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                provider === "agy"
                  ? "bg-primary text-primary-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>Antigravity</span>
              {aiStatus?.agy?.available && (
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              )}
            </button>
          </div>

          {/* Model Selector */}
          <div className="w-48">
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger className="bg-surface-2 border-border text-xs font-mono h-8" aria-label="Select AI model">
                <span className="flex items-center gap-1.5 truncate">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <SelectValue placeholder="Model" />
                </span>
              </SelectTrigger>
              <SelectContent className="text-xs font-mono">
                {availableModels.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Interactive Terminal */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleLaunchTerminal()}
            className="h-8 text-xs font-mono hover:border-primary"
            title="Launch live interactive terminal session inside CodeSentinel"
          >
            <Terminal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Terminal
          </Button>

          {/* Run AI Scan */}
          <Button
            type="button"
            size="sm"
            onClick={handleRunAIReview}
            disabled={analyzing}
            className="h-8 text-xs font-mono"
          >
            {analyzing ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {analyzing ? "Auditing..." : "Run AI Audit"}
          </Button>
        </div>
      </header>

      {/* Warning banner if OpenCode selected but no credentials configured */}
      {provider === "opencode" && activeProviderStatus?.available && !activeProviderStatus?.authenticated && (
        <div className="bg-medium/10 border border-medium/30 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-foreground tech-shadow">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-medium shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold font-sans text-medium">
                OpenCode CLI is not authenticated
              </p>
              <p className="text-[11px] text-muted-foreground font-sans mt-0.5 max-w-2xl">
                OpenCode has 0 API keys configured in ~/.local/share/opencode/auth.json. Automated headless runs will fail. Run interactive login or switch to Google Antigravity CLI.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openTerminal({ cmd: "opencode-auth", projectId: selectedProjectId ?? undefined })}
              className="h-8 bg-medium/15 hover:bg-medium/25 border-medium/40 text-medium hover:text-medium text-xs font-mono"
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              Run `opencode auth`
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleSelectProvider("agy")}
              className="h-8 bg-primary/15 hover:bg-primary/25 border-primary/40 text-primary hover:text-primary text-xs font-mono"
            >
              Switch to Antigravity
            </Button>
          </div>
        </div>
      )}

      {/* Tabs & Status Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-border pb-2">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("insights")}
            className={cn(
              "px-3 py-1 text-xs font-mono font-semibold rounded transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === "insights"
                ? "bg-primary/20 text-primary border border-primary/40"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Brain className="h-3.5 w-3.5" aria-hidden="true" />
            AI Findings & Patches
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary/20 text-primary border border-primary/30">
              {insights.length}
            </span>
          </button>

          {comparison && (
            <button
              type="button"
              onClick={() => setActiveTab("benchmark")}
              className={cn(
                "px-3 py-1 text-xs font-mono font-semibold rounded transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === "benchmark"
                  ? "bg-secondary/20 text-secondary border border-secondary/40"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Differential Benchmark
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-secondary/20 text-secondary border border-secondary/30">
                AI vs Static
              </span>
            </button>
          )}
        </div>

        {/* Engine Status & Execution Pill */}
        <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-2 border border-border">
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full",
                activeProviderStatus?.available ? "bg-success" : "bg-critical"
              )}
            />
            {activeProviderStatus?.available
              ? `${provider === "opencode" ? "OpenCode" : "Antigravity"} Ready`
              : "CLI Not Found"}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 border border-border">
            <Lock className="h-3 w-3 text-high" aria-hidden="true" />
            Local Execution
          </span>
        </div>
      </div>

      {/* TAB CONTENT: INSIGHTS & PATCHES */}
      {activeTab === "insights" && (
        <div className="space-y-3">
          {/* Category Filter Pills & Count */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {["all", "vulnerability", "architecture", "secret", "refactor", "configuration"].map(
                (cat) => {
                  const count =
                    cat === "all"
                      ? insights.length
                      : insights.filter((i) => i.category === cat).length;
                  if (cat !== "all" && count === 0) return null;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        "px-2.5 py-0.5 rounded text-[11px] font-mono uppercase transition-colors border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        categoryFilter === cat
                          ? "bg-primary/20 text-primary border-primary/50 font-bold"
                          : "bg-surface-2 text-muted-foreground border-border hover:text-foreground hover:bg-elevated"
                      )}
                    >
                      {cat}
                      <span className="ml-1 opacity-70">({count})</span>
                    </button>
                  );
                }
              )}
            </div>
            <span className="text-[11px] text-muted-foreground font-mono">
              Showing {filtered.length} of {insights.length}
            </span>
          </div>

          {/* Main Content: Streamlined List (7 cols) + Focused Inspector (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            {/* Finding List */}
            <div className="lg:col-span-7 space-y-2">
              {filtered.length === 0 ? (
                <div className="bg-surface border border-border rounded-lg p-8 text-center space-y-2">
                  <Brain className="h-8 w-8 text-primary mx-auto" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-foreground font-sans">
                    No AI Insights Found
                  </h3>
                  <p className="text-xs text-muted-foreground font-sans max-w-sm mx-auto">
                    Execute an automated AI security scan or launch an interactive terminal session to assess this repository.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleRunAIReview}
                    disabled={analyzing}
                    className="mt-2 font-mono text-xs"
                  >
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    Run AI Audit
                  </Button>
                </div>
              ) : (
                filtered.map((ins) => {
                  const isSelected = selectedInsight?.id === ins.id;
                  const CategoryIcon = CATEGORY_ICONS[ins.category] ?? Brain;
                  return (
                    <div
                      key={ins.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedInsight(ins)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedInsight(ins);
                        }
                      }}
                      className={cn(
                        "p-3 rounded-lg border transition-all cursor-pointer bg-surface hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-elevated border-l-4 border-l-primary shadow-xs"
                          : "border-border"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <CategoryIcon className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                          <span className="text-xs font-bold text-foreground font-sans truncate">
                            {ins.title}
                          </span>
                        </div>
                        <SeverityBadge severity={ins.severity} size="sm" uppercase />
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-1 font-sans mb-1.5">
                        {ins.summary}
                      </p>

                      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                        <span className="truncate max-w-[320px]">
                          {ins.affectedFiles.join(", ") || "General Codebase"}
                        </span>
                        <span
                          className={cn(
                            "text-xs flex items-center gap-0.5 shrink-0",
                            isSelected ? "text-primary font-semibold" : "text-muted-foreground"
                          )}
                        >
                          Inspect <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Inspector Panel */}
            <div className="lg:col-span-5">
              {selectedInsight ? (
                <div className="bg-surface border border-border rounded-lg p-3.5 space-y-3 sticky top-20 shadow-sm">
                  {/* Header & Meta */}
                  <div className="border-b border-border pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-muted-foreground font-mono uppercase tracking-wider">
                        {selectedInsight.category} · {selectedInsight.confidence} confidence
                      </span>
                      <SeverityBadge severity={selectedInsight.severity} size="sm" uppercase />
                    </div>
                    <h3 className="text-sm font-bold text-foreground font-sans mt-1">
                      {selectedInsight.title}
                    </h3>
                  </div>

                  {/* Root Cause Diagnosis */}
                  <div className="bg-background p-2.5 rounded border border-border space-y-1">
                    <span className="text-[10px] font-bold text-secondary font-mono uppercase flex items-center gap-1">
                      <Search className="h-3 w-3" aria-hidden="true" />
                      Root Cause Diagnosis
                    </span>
                    <p className="text-xs leading-[17px] text-foreground font-sans">
                      {selectedInsight.rootCause}
                    </p>
                  </div>

                  {/* Remediation Snippet */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground font-mono uppercase">
                      <span>Suggested Code Patch</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(selectedInsight.remediationSnippet);
                          toast.success("Copied patch diff to clipboard");
                        }}
                        className="text-primary hover:underline flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </button>
                    </div>
                    <div className="bg-background border border-border rounded p-2 overflow-x-auto text-[11px] font-mono text-foreground max-h-52">
                      <pre className="m-0 leading-[17px]">
                        <code>
                          {selectedInsight.remediationSnippet.split("\n").map((line, i) => (
                            <span
                              key={i}
                              className={cn(
                                "block",
                                line.startsWith("-") && "bg-critical/15 text-critical px-1 rounded",
                                line.startsWith("+") && "bg-success/15 text-success px-1 rounded"
                              )}
                            >
                              {line}
                            </span>
                          ))}
                        </code>
                      </pre>
                    </div>
                  </div>

                  {/* Affected Files */}
                  <div className="text-[11px] font-mono space-y-1">
                    <span className="text-muted-foreground uppercase font-bold text-[10px] block">
                      Targeted Files
                    </span>
                    {selectedInsight.affectedFiles.map((file) => (
                      <div
                        key={file}
                        className="px-2 py-1 bg-surface-2 rounded border border-border text-foreground flex items-center justify-between text-xs"
                      >
                        <span className="truncate">{file}</span>
                        <Link
                          href={`/finding?search=${encodeURIComponent(file)}`}
                          className="text-primary hover:underline text-[10px] shrink-0 ml-2"
                        >
                          Inspect
                        </Link>
                      </div>
                    ))}
                  </div>

                  {/* 1-Click Fix Button */}
                  <div className="pt-2 border-t border-border">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        handleLaunchTerminal(
                          `Fix security vulnerability "${selectedInsight.title}" in ${selectedInsight.affectedFiles.join(
                            ", "
                          )}`
                        )
                      }
                      className="w-full font-mono text-xs"
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Fix in {provider === "opencode" ? "OpenCode" : "Antigravity"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="bg-surface border border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
                  Select a finding to inspect diagnosis and patch diff.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: DIFFERENTIAL BENCHMARK */}
      {activeTab === "benchmark" && comparison && (
        <div className="space-y-4">
          <DifferentialComparisonView comparison={comparison} />
        </div>
      )}
    </div>
  );
}
