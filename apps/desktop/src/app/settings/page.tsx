"use client";

/* eslint-disable react-hooks/set-state-in-effect -- hydrate saved localStorage settings on mount */

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Terminal,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const SETTINGS_STORAGE_KEY = "codesentinel.settings.v1";

type ProviderId = "agy" | "opencode";

interface StoredSettings {
  aiEnabled: boolean;
  defaultProvider: ProviderId;
  defaultModel: string;
  scanPollingIntervalMs: number;
}

const DEFAULT_SETTINGS: StoredSettings = {
  aiEnabled: true,
  defaultProvider: "agy",
  defaultModel: "default",
  scanPollingIntervalMs: 1000,
};

type AIStatusData = Awaited<ReturnType<typeof api.getAIStatus>>;

export default function SettingsPage() {
  const [aiEnabled, setAiEnabled] = useState(DEFAULT_SETTINGS.aiEnabled);
  const [defaultProvider, setDefaultProvider] = useState<ProviderId>(DEFAULT_SETTINGS.defaultProvider);
  const [defaultModel, setDefaultModel] = useState(DEFAULT_SETTINGS.defaultModel);
  const [scanPollingIntervalMs, setScanPollingIntervalMs] = useState<string>(
    String(DEFAULT_SETTINGS.scanPollingIntervalMs)
  );

  const [aiStatus, setAiStatus] = useState<AIStatusData | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredSettings>;
        if (typeof parsed.aiEnabled === "boolean") setAiEnabled(parsed.aiEnabled);
        if (parsed.defaultProvider === "agy" || parsed.defaultProvider === "opencode") {
          setDefaultProvider(parsed.defaultProvider);
        }
        if (typeof parsed.defaultModel === "string" && parsed.defaultModel.trim()) {
          setDefaultModel(parsed.defaultModel);
        }
        if (typeof parsed.scanPollingIntervalMs === "number" && parsed.scanPollingIntervalMs >= 500) {
          setScanPollingIntervalMs(String(parsed.scanPollingIntervalMs));
        }
      }
    } catch {
      // ignore corrupted localStorage payload
    }
  }, []);

  const loadAIStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const data = await api.getAIStatus();
      setAiStatus(data);
    } catch (err) {
      setAiStatus(null);
      setStatusError(
        err instanceof Error ? err.message : "Unable to reach backend to verify local AI CLI status."
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAIStatus();
  }, [loadAIStatus]);

  const handleSave = () => {
    const payload: StoredSettings = {
      aiEnabled,
      defaultProvider,
      defaultModel: defaultModel.trim() || "default",
      scanPollingIntervalMs: Number(scanPollingIntervalMs) || DEFAULT_SETTINGS.scanPollingIntervalMs,
    };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
      toast.success("Preferences saved locally.");
    } catch {
      toast.error("Failed to save preferences to local storage.");
    }
  };

  const handleReset = () => {
    setAiEnabled(DEFAULT_SETTINGS.aiEnabled);
    setDefaultProvider(DEFAULT_SETTINGS.defaultProvider);
    setDefaultModel(DEFAULT_SETTINGS.defaultModel);
    setScanPollingIntervalMs(String(DEFAULT_SETTINGS.scanPollingIntervalMs));
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
      toast.success("Reset preferences to defaults.");
    } catch {
      // ignore
    }
  };

  const suggestedModels =
    aiStatus?.[defaultProvider]?.models && (aiStatus[defaultProvider].models?.length ?? 0) > 0
      ? aiStatus[defaultProvider].models!
      : defaultProvider === "agy"
        ? ["default", "gemini-2.5-pro", "gemini-2.5-flash"]
        : ["default", "anthropic/claude-3-7-sonnet", "openai/gpt-4o", "ollama/qwen2.5-coder"];

  return (
    <div className="max-w-[900px] mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Settings className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-foreground font-sans">Settings</h2>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Configure local AI CLI providers, default models, and scan telemetry polling preferences.
          </p>
        </div>
      </header>

      {/* Live Local CLI Availability & Auth Status */}
      <Card className="bg-surface border-border tech-shadow">
        <CardHeader className="pb-3 flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-base font-sans flex items-center gap-2">
              <Terminal className="h-4 w-4 text-secondary" aria-hidden="true" />
              Local AI CLI Availability
            </CardTitle>
            <CardDescription className="text-xs font-sans mt-1">
              CodeSentinel invokes locally installed CLI agents with zero cloud key leakage.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={statusLoading}
            onClick={loadAIStatus}
            className="font-mono text-xs h-8 shrink-0"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", statusLoading && "animate-spin")} aria-hidden="true" />
            Check CLIs
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {statusLoading && aiStatus === null ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : statusError ? (
            <div className="rounded-lg border border-critical/40 bg-critical/10 p-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-critical">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-mono">{statusError}</span>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={loadAIStatus} className="h-7 text-xs font-mono">
                Retry
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(
                [
                  { id: "agy" as const, title: "Google Antigravity CLI", info: aiStatus?.agy },
                  { id: "opencode" as const, title: "OpenCode CLI", info: aiStatus?.opencode },
                ] as const
              ).map((cli) => {
                const available = Boolean(cli.info?.available);
                const authed = cli.info?.authenticated !== false;
                return (
                  <div
                    key={cli.id}
                    className="rounded-lg border border-border bg-surface-2 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground font-sans">
                        {cli.title}
                      </span>
                      {!available ? (
                        <Badge variant="destructive" className="font-mono text-[10px] gap-1">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          Not Found
                        </Badge>
                      ) : !authed ? (
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] gap-1 border-medium/40 bg-medium/15 text-medium"
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Auth Required
                        </Badge>
                      ) : (
                        <Badge variant="success" className="font-mono text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Ready
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground font-sans">
                      {cli.info?.description || "Local AI security analysis CLI provider."}
                    </p>
                    <div className="text-[11px] font-mono text-muted-foreground space-y-0.5 pt-1 border-t border-border/60">
                      <div className="truncate" title={cli.info?.path ?? "Not installed"}>
                        Path: <span className="text-foreground">{cli.info?.path ?? "—"}</span>
                      </div>
                      <div>
                        Version: <span className="text-foreground">{cli.info?.version ?? "—"}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI & Scan Preferences */}
      <Card className="bg-surface border-border tech-shadow">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-sans flex items-center gap-2">
            <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
            AI Assistance & Polling Preferences
          </CardTitle>
          <CardDescription className="text-xs font-sans">
            Saved locally in your browser/desktop profile (<span className="font-mono">{SETTINGS_STORAGE_KEY}</span>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
            <div>
              <Label htmlFor="ai-enabled-toggle" className="text-sm font-medium text-foreground">
                Enable AI Features
              </Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Allow local CLI agents to assist with vulnerability triage and patch generation.
              </p>
            </div>
            <button
              id="ai-enabled-toggle"
              type="button"
              role="switch"
              aria-checked={aiEnabled}
              aria-label="Enable AI Features"
              onClick={() => setAiEnabled(!aiEnabled)}
              className={cn(
                "w-12 h-6 rounded-full transition-colors flex items-center px-1 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                aiEnabled ? "bg-primary" : "bg-elevated border border-border"
              )}
            >
              <span
                className={cn(
                  "w-4 h-4 rounded-full bg-foreground transition-transform",
                  aiEnabled ? "translate-x-6" : "translate-x-0"
                )}
              />
            </button>
          </div>

          <div className="space-y-4">
            {/* Default Provider */}
            <div className="flex flex-col sm:grid sm:grid-cols-4 gap-2 sm:gap-4 sm:items-center">
              <Label htmlFor="default-provider" className="text-sm font-medium text-foreground sm:text-right">
                Default Provider
              </Label>
              <div className="sm:col-span-3">
                <Select
                  value={defaultProvider}
                  disabled={!aiEnabled}
                  onValueChange={(val) => {
                    const next = val as ProviderId;
                    setDefaultProvider(next);
                    const nextModels = aiStatus?.[next]?.models;
                    setDefaultModel(nextModels && nextModels.length > 0 ? nextModels[0] : "default");
                  }}
                >
                  <SelectTrigger id="default-provider" className="font-mono text-xs">
                    <SelectValue placeholder="Select AI provider" />
                  </SelectTrigger>
                  <SelectContent className="font-mono text-xs">
                    <SelectItem value="agy">Google Antigravity CLI (agy)</SelectItem>
                    <SelectItem value="opencode">OpenCode CLI (opencode)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Default Model */}
            <div className="flex flex-col sm:grid sm:grid-cols-4 gap-2 sm:gap-4 sm:items-center">
              <Label htmlFor="default-model" className="text-sm font-medium text-foreground sm:text-right">
                Default Model
              </Label>
              <div className="sm:col-span-3 space-y-2">
                <Input
                  id="default-model"
                  type="text"
                  disabled={!aiEnabled}
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="font-mono text-xs"
                  placeholder="default"
                />
                <div className="flex flex-wrap gap-1.5">
                  {suggestedModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={!aiEnabled}
                      onClick={() => setDefaultModel(m)}
                      className={cn(
                        "px-2 py-0.5 rounded border text-[11px] font-mono transition-colors cursor-pointer disabled:opacity-50",
                        defaultModel === m
                          ? "bg-primary/20 border-primary/50 text-primary font-semibold"
                          : "bg-surface-2 border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scan Polling Interval */}
            <div className="flex flex-col sm:grid sm:grid-cols-4 gap-2 sm:gap-4 sm:items-center">
              <Label htmlFor="polling-interval" className="text-sm font-medium text-foreground sm:text-right">
                Scan Polling Interval
              </Label>
              <div className="sm:col-span-3">
                <Select value={scanPollingIntervalMs} onValueChange={setScanPollingIntervalMs}>
                  <SelectTrigger id="polling-interval" className="font-mono text-xs">
                    <SelectValue placeholder="Select polling interval" />
                  </SelectTrigger>
                  <SelectContent className="font-mono text-xs">
                    <SelectItem value="1000">1000 ms (1s · Real-time)</SelectItem>
                    <SelectItem value="2000">2000 ms (2s · Balanced)</SelectItem>
                    <SelectItem value="5000">5000 ms (5s · Low overhead)</SelectItem>
                    <SelectItem value="10000">10000 ms (10s · Background)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-border">
            <Button type="button" variant="outline" size="sm" onClick={handleReset} className="font-mono text-xs">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Defaults
            </Button>
            <Button type="button" size="sm" onClick={handleSave} className="font-mono text-xs">
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Settings
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
