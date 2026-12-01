"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

interface AnalyzerInfo {
  name: string;
  description: string;
  enabled: boolean;
  status: string;
}

export default function AnalyzerStatusPage() {
  const [analyzers, setAnalyzers] = useState<AnalyzerInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadAnalyzers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAnalyzers();
      setAnalyzers(data);
    } catch (err) {
      setAnalyzers(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reach CodeSentinel backend API to inspect analyzer engines."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getAnalyzers()
      .then((data) => {
        if (active) {
          setAnalyzers(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setAnalyzers(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to reach CodeSentinel backend API to inspect analyzer engines."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Activity className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-foreground font-sans">Analyzer Status</h2>
          </div>
          <p className="text-muted-foreground font-sans text-sm">
            Live health, runtime availability, and orchestration status of all local security engines.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={loadAnalyzers}
          className="font-mono text-xs"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
          Refresh Status
        </Button>
      </header>

      {loading && analyzers === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-critical/40 bg-critical/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-critical shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground font-sans">
                Backend Connection Unavailable
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {error}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadAnalyzers}
            className="font-mono text-xs border-critical/40 text-critical hover:bg-critical/20 hover:text-critical shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : analyzers && analyzers.length === 0 ? (
        <Card className="bg-surface border-border">
          <CardContent className="p-10 text-center text-sm text-muted-foreground font-sans">
            No analyzer engines reported by the backend.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {analyzers?.map((a) => {
            const isOnline = a.status === "online" || a.status === "available";
            return (
              <Card
                key={a.name}
                className="bg-surface border-border tech-shadow flex flex-col justify-between"
              >
                <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                  <div className="flex justify-between items-center gap-2">
                    <h3 className="text-base font-bold text-foreground font-sans capitalize">
                      {a.name.replaceAll("_", " ")}
                    </h3>
                    <Badge
                      variant={isOnline ? "success" : "destructive"}
                      className="font-mono text-[10px] uppercase gap-1"
                    >
                      {isOnline ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {a.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground font-sans flex-1">
                    {a.description}
                  </p>
                  <div className="pt-2.5 border-t border-border flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>Engine: Local Binary/AST</span>
                    <span className={a.enabled ? "text-primary font-semibold" : "text-muted-foreground"}>
                      {a.enabled ? "Enabled in Pipeline" : "Disabled"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
