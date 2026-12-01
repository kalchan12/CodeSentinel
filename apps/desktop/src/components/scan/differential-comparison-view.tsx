"use client";

import { useState } from "react";
import type { Severity } from "@codesentinel/shared";
import {
  ArrowLeftRight,
  BadgeCheck,
  Brain,
  ListChecks,
  Package,
  Terminal,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { SeverityBadge } from "@/components/ui/severity-badge";
import { openTerminal } from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

export interface DifferentialItem {
  id: string;
  title: string;
  severity: string;
  category: string;
  file: string;
  line_start?: number | null;
  description: string;
  remediation?: string;
  analyzer?: string;
  badge?: string;
}

export interface CorroboratedPair {
  static: DifferentialItem;
  ai: DifferentialItem;
  agreement: string;
  file: string;
  line?: number | null;
}

export interface ComparisonData {
  static_scan_id?: number | null;
  ai_scan_id?: number | null;
  metrics: {
    total_static: number;
    total_ai: number;
    corroborated_count: number;
    ai_only_count: number;
    static_only_count: number;
    overlap_percentage: number;
    ai_discovery_percentage: number;
  };
  executive_summary: string;
  corroborated: CorroboratedPair[];
  ai_only: DifferentialItem[];
  static_only: DifferentialItem[];
}

function normalizeSeverity(value: string): Severity {
  const lower = value.toLowerCase();
  if (lower === "critical" || lower === "high" || lower === "medium" || lower === "low" || lower === "info") {
    return lower;
  }
  return "medium";
}

export function DifferentialComparisonView({
  comparison,
  className,
}: {
  comparison: ComparisonData;
  className?: string;
}) {
  const [filter, setFilter] = useState<"all" | "corroborated" | "ai_only" | "static_only">("all");

  const { metrics, executive_summary, corroborated, ai_only, static_only } = comparison;

  const totalItems = (corroborated?.length || 0) + (ai_only?.length || 0) + (static_only?.length || 0);

  return (
    <div className={cn("space-y-6", className)}>
      {/* Executive Summary Card */}
      <div className="bg-surface border border-border rounded-xl p-5 tech-shadow relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-secondary/20 border border-primary/30 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-foreground font-sans">
                Cross-Engine Differential Analysis
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono uppercase bg-secondary/15 text-secondary border border-secondary/30">
                {metrics?.overlap_percentage ?? 0}% Overlap Rate
              </span>
            </div>
            <p className="text-sm text-muted-foreground font-sans leading-relaxed">
              {executive_summary ||
                "Comparison between deterministic static analysis (Semgrep, Gitleaks, Tree-sitter) and local AI reasoning (OpenCode / Antigravity CLI)."}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Comparison Matrix */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Corroborated */}
        <div className="bg-surface border border-border rounded-xl p-4 tech-shadow flex flex-col justify-between">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[11px] font-bold font-mono uppercase text-muted-foreground">
              Corroborated by Both
            </span>
            <BadgeCheck className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="text-3xl font-bold font-sans text-primary">
            {metrics?.corroborated_count ?? 0}
          </div>
          <p className="text-xs text-muted-foreground font-mono mt-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary inline-block" />
            High Confidence ({metrics?.overlap_percentage ?? 0}%)
          </p>
        </div>

        {/* AI-Only Discoveries */}
        <div className="bg-surface border border-border rounded-xl p-4 tech-shadow flex flex-col justify-between">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[11px] font-bold font-mono uppercase text-muted-foreground">
              AI-Only Discoveries
            </span>
            <Brain className="h-5 w-5 text-high shrink-0" aria-hidden="true" />
          </div>
          <div className="text-3xl font-bold font-sans text-high">
            {metrics?.ai_only_count ?? 0}
          </div>
          <p className="text-xs text-muted-foreground font-mono mt-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-high inline-block" />
            Logic & Context Flaws
          </p>
        </div>

        {/* Static-Only Discoveries */}
        <div className="bg-surface border border-border rounded-xl p-4 tech-shadow flex flex-col justify-between">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[11px] font-bold font-mono uppercase text-muted-foreground">
              Static-Only Rules
            </span>
            <ListChecks className="h-5 w-5 text-secondary shrink-0" aria-hidden="true" />
          </div>
          <div className="text-3xl font-bold font-sans text-secondary">
            {metrics?.static_only_count ?? 0}
          </div>
          <p className="text-xs text-muted-foreground font-mono mt-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-secondary inline-block" />
            Exact Secrets & AST Sinks
          </p>
        </div>

        {/* Total Analyzed */}
        <div className="bg-surface border border-border rounded-xl p-4 tech-shadow flex flex-col justify-between">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[11px] font-bold font-mono uppercase text-muted-foreground">
              Total Scope
            </span>
            <Package className="h-5 w-5 text-muted-foreground shrink-0" aria-hidden="true" />
          </div>
          <div className="text-3xl font-bold font-sans text-foreground">
            {(metrics?.total_static ?? 0) + (metrics?.total_ai ?? 0)}
          </div>
          <p className="text-xs text-muted-foreground font-mono mt-2">
            {metrics?.total_static ?? 0} Static · {metrics?.total_ai ?? 0} AI
          </p>
        </div>
      </div>

      {/* Filter Tabs Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border rounded-xl p-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === "all"
                ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground hover:bg-elevated"
            )}
          >
            All Results ({totalItems})
          </button>
          <button
            type="button"
            onClick={() => setFilter("corroborated")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === "corroborated"
                ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground hover:bg-elevated"
            )}
          >
            <span className="w-2 h-2 rounded-full bg-primary" />
            Corroborated by Both ({corroborated?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setFilter("ai_only")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === "ai_only"
                ? "bg-high text-background border-high font-bold shadow-sm"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground hover:bg-elevated"
            )}
          >
            <span className="w-2 h-2 rounded-full bg-high" />
            AI-Only ({ai_only?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setFilter("static_only")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === "static_only"
                ? "bg-secondary text-secondary-foreground border-secondary font-bold shadow-sm"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground hover:bg-elevated"
            )}
          >
            <span className="w-2 h-2 rounded-full bg-secondary" />
            Static-Only ({static_only?.length || 0})
          </button>
        </div>

        <span className="text-xs text-muted-foreground font-mono px-2">
          Comparing Static vs AI Engines
        </span>
      </div>

      {/* Cards List with Distinct Separated Categories */}
      <div className="space-y-8">
        {/* Section 1: Similar Threats Found (Corroborated by Both Engines) */}
        {(filter === "all" || filter === "corroborated") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-primary/30">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
                <h4 className="text-sm font-bold text-foreground font-sans uppercase tracking-wide">
                  Similar Threats Found ({corroborated?.length || 0})
                </h4>
                <span className="text-[11px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                  Cross-Validated / High Confidence
                </span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                Both Static SAST and AI Reasoner agreed on these vulnerabilities
              </span>
            </div>

            {corroborated && corroborated.length > 0 ? (
              corroborated.map((pair, idx) => (
                <div
                  key={`corr-${idx}`}
                  className="bg-surface border border-primary/40 rounded-xl p-5 tech-shadow relative overflow-hidden group hover:border-primary transition-all"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2 mb-3 pb-3 border-b border-border">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono uppercase bg-primary/20 text-primary border border-primary/40 flex items-center gap-1">
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Corroborated Match
                      </span>
                      <span className="text-xs font-mono text-foreground">
                        <strong>{pair.file}</strong>:{pair.line ?? "—"}
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openTerminal({
                          cmd: "agy",
                          initialPrompt: `Fix cross-validated security vulnerability "${pair.ai.title}" in ${pair.file}:${pair.line || 1}`,
                        })
                      }
                      className="h-7 text-xs font-mono text-primary hover:border-primary"
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Fix in AI Terminal
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Static Analyzer View */}
                    <div className="bg-background/80 border border-border rounded-lg p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground uppercase">
                        <span className="flex items-center gap-1">
                          <ListChecks className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                          Static Detection ({pair.static.analyzer})
                        </span>
                        <SeverityBadge
                          severity={normalizeSeverity(pair.static.severity)}
                          size="sm"
                          uppercase
                        />
                      </div>
                      <h4 className="text-sm font-bold text-foreground font-sans">
                        {pair.static.title}
                      </h4>
                      <p className="text-xs text-muted-foreground font-sans line-clamp-3">
                        {pair.static.description}
                      </p>
                    </div>

                    {/* AI Agent View */}
                    <div className="bg-background/80 border border-primary/30 rounded-lg p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground uppercase">
                        <span className="flex items-center gap-1">
                          <Brain className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          AI Confirmation ({pair.ai.analyzer})
                        </span>
                        <SeverityBadge
                          severity={normalizeSeverity(pair.ai.severity)}
                          size="sm"
                          uppercase
                        />
                      </div>
                      <h4 className="text-sm font-bold text-foreground font-sans">
                        {pair.ai.title}
                      </h4>
                      <p className="text-xs text-muted-foreground font-sans line-clamp-3">
                        {pair.ai.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : filter === "corroborated" ? (
              <div className="p-6 text-center bg-surface border border-border rounded-xl text-muted-foreground text-xs font-mono">
                No corroborated matches recorded between static and AI scans.
              </div>
            ) : null}
          </div>
        )}

        {/* Section 2: AI-Only Discoveries (What Static SAST Missed!) */}
        {(filter === "all" || filter === "ai_only") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-high/30">
              <div className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-high shrink-0" aria-hidden="true" />
                <h4 className="text-sm font-bold text-foreground font-sans uppercase tracking-wide">
                  Threats Missed by Static Scan ({ai_only?.length || 0})
                </h4>
                <span className="text-[11px] font-mono text-high bg-high/10 px-2 py-0.5 rounded border border-high/20">
                  AI-Exclusive Discoveries
                </span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                Vulnerabilities found exclusively through contextual AI reasoning
              </span>
            </div>

            {ai_only && ai_only.length > 0 ? (
              ai_only.map((item, idx) => (
                <div
                  key={`ai-only-${idx}`}
                  className="bg-surface border border-high/40 rounded-xl p-5 tech-shadow hover:border-high transition-all"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono uppercase bg-high/20 text-high border border-high/40 flex items-center gap-1">
                        <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                        Missed by Static Rules
                      </span>
                      <SeverityBadge severity={normalizeSeverity(item.severity)} size="sm" uppercase />
                      <span className="text-xs font-mono text-foreground">
                        <strong>{item.file}</strong>:{item.line_start ?? "—"}
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openTerminal({
                          cmd: "agy",
                          initialPrompt: `Fix security finding "${item.title}" in ${item.file}:${item.line_start || 1}`,
                        })
                      }
                      className="h-7 text-xs font-mono text-high hover:border-high"
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Fix in AI Terminal
                    </Button>
                  </div>

                  <h4 className="text-base font-bold text-foreground font-sans mb-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-muted-foreground font-sans leading-relaxed mb-3">
                    {item.description}
                  </p>

                  {item.remediation && (
                    <div className="bg-background border border-border rounded-lg p-2.5 text-xs font-mono text-foreground">
                      <span className="text-high font-bold block mb-1">Recommended Fix:</span>
                      <p className="text-muted-foreground font-sans">{item.remediation}</p>
                    </div>
                  )}
                </div>
              ))
            ) : filter === "ai_only" ? (
              <div className="p-6 text-center bg-surface border border-border rounded-xl text-muted-foreground text-xs font-mono">
                No AI-exclusive findings recorded.
              </div>
            ) : null}
          </div>
        )}

        {/* Section 3: Static-Only Rules (Missed by AI) */}
        {(filter === "all" || filter === "static_only") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-secondary/30">
              <div className="flex items-center gap-2">
                <ListChecks className="h-5 w-5 text-secondary shrink-0" aria-hidden="true" />
                <h4 className="text-sm font-bold text-foreground font-sans uppercase tracking-wide">
                  Static-Only Rule Detections ({static_only?.length || 0})
                </h4>
                <span className="text-[11px] font-mono text-secondary bg-secondary/10 px-2 py-0.5 rounded border border-secondary/20">
                  Deterministic AST / Regex Rules
                </span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                Detections from Semgrep / Gitleaks pattern matching
              </span>
            </div>

            {static_only && static_only.length > 0 ? (
              static_only.map((item, idx) => (
                <div
                  key={`static-only-${idx}`}
                  className="bg-surface border border-secondary/30 rounded-xl p-5 tech-shadow hover:border-secondary transition-all"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono uppercase bg-secondary/15 text-secondary border border-secondary/30 flex items-center gap-1">
                        <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                        Static Rule Only
                      </span>
                      <SeverityBadge severity={normalizeSeverity(item.severity)} size="sm" uppercase />
                      <span className="text-xs font-mono text-foreground">
                        <strong>{item.file}</strong>:{item.line_start ?? "—"}
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openTerminal({
                          cmd: "agy",
                          initialPrompt: `Fix security violation "${item.title}" in ${item.file}:${item.line_start || 1}`,
                        })
                      }
                      className="h-7 text-xs font-mono text-secondary hover:border-secondary"
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Fix in AI Terminal
                    </Button>
                  </div>

                  <h4 className="text-base font-bold text-foreground font-sans mb-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-muted-foreground font-sans leading-relaxed mb-3">
                    {item.description}
                  </p>

                  {item.remediation && (
                    <div className="bg-background border border-border rounded-lg p-2.5 text-xs font-mono text-foreground">
                      <span className="text-secondary font-bold block mb-1">Remediation Rule:</span>
                      <p className="text-muted-foreground font-sans">{item.remediation}</p>
                    </div>
                  )}
                </div>
              ))
            ) : filter === "static_only" ? (
              <div className="p-6 text-center bg-surface border border-border rounded-xl text-muted-foreground text-xs font-mono">
                No static-only rules recorded.
              </div>
            ) : null}
          </div>
        )}

        {totalItems === 0 && (
          <div className="p-12 text-center bg-surface border border-border rounded-xl text-muted-foreground">
            No comparative findings recorded between these scans.
          </div>
        )}
      </div>
    </div>
  );
}
