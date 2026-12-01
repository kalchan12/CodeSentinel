"use client";

import { useEffect, useState } from "react";
import {
  Brain,
  KeyRound,
  Maximize2,
  Minimize2,
  Sparkles,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";

import { EmbeddedTerminal } from "./embedded-terminal";
import {
  subscribeTerminal,
  type TerminalCommandType,
  type TerminalOpenEvent,
} from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

type TabIconKind = "opencode" | "agy" | "bash" | "auth";

interface TerminalTab {
  id: string;
  cmd: TerminalCommandType;
  label: string;
  icon: TabIconKind;
  projectId?: number;
  prompt?: string;
}

function TabIcon({ kind, className }: { kind: TabIconKind; className?: string }) {
  switch (kind) {
    case "opencode":
      return <Sparkles className={className} aria-hidden="true" />;
    case "agy":
      return <Brain className={className} aria-hidden="true" />;
    case "auth":
      return <KeyRound className={className} aria-hidden="true" />;
    default:
      return <TerminalIcon className={className} aria-hidden="true" />;
  }
}

export function TerminalDrawer() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [activeTabId, setActiveTabId] = useState<string>("opencode");
  const [tabs, setTabs] = useState<TerminalTab[]>([
    { id: "opencode", cmd: "opencode", label: "OpenCode Agent", icon: "opencode" },
    { id: "agy", cmd: "agy", label: "Antigravity CLI", icon: "agy" },
    { id: "bash", cmd: "bash", label: "Project Shell", icon: "bash" },
  ]);

  // Subscribe to external openTerminal() triggers
  useEffect(() => {
    const unsubscribe = subscribeTerminal((event: TerminalOpenEvent) => {
      setIsOpen(true);
      const cmd = event.cmd || "opencode";
      const targetTabId = event.initialPrompt ? `${cmd}-${Date.now()}` : cmd;

      setTabs((prev) => {
        const existing = prev.find((t) => t.id === targetTabId);
        if (existing) {
          return prev.map((t) =>
            t.id === targetTabId
              ? { ...t, projectId: event.projectId ?? t.projectId, prompt: event.initialPrompt ?? t.prompt }
              : t
          );
        }
        // If creating ad-hoc task tab (like specific finding fix)
        const label = event.initialPrompt
          ? `Fix: ${cmd}`
          : cmd === "opencode"
          ? "OpenCode Agent"
          : cmd === "agy"
          ? "Antigravity CLI"
          : "Terminal";

        const icon: TabIconKind =
          cmd === "opencode" ? "opencode" : cmd === "agy" ? "agy" : cmd === "opencode-auth" ? "auth" : "bash";

        return [
          ...prev,
          {
            id: targetTabId,
            cmd,
            label,
            icon,
            projectId: event.projectId,
            prompt: event.initialPrompt,
          },
        ];
      });

      setActiveTabId(targetTabId);
    });

    return unsubscribe;
  }, []);

  // Listen for toggle-terminal events from AppShell header button
  useEffect(() => {
    const handleToggle = () => setIsOpen((prev) => !prev);
    window.addEventListener("codesentinel:toggle-terminal", handleToggle);
    return () => window.removeEventListener("codesentinel:toggle-terminal", handleToggle);
  }, []);

  // Keyboard shortcut Ctrl + ` to toggle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-3 right-6 z-30 flex cursor-pointer items-center gap-2 rounded-full border border-primary/40 bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-primary cyber-glow transition-all hover:scale-105 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title="Open AI Security Terminal (Ctrl + `)"
      >
        <span className="size-2 rounded-full bg-primary animate-pulse" />
        <TerminalIcon className="size-4" aria-hidden="true" />
        <span>AI Terminal</span>
        <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted-foreground">
          Ctrl + `
        </kbd>
      </button>
    );
  }

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const handleCloseTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tabs.length <= 1) {
      setIsOpen(false);
      return;
    }
    const newTabs = tabs.filter((t) => t.id !== tabId);
    setTabs(newTabs);
    if (activeTabId === tabId) {
      setActiveTabId(newTabs[0].id);
    }
  };

  const handleQuickAuth = (provider: "opencode" | "agy") => {
    const authCmd: TerminalCommandType = provider === "opencode" ? "opencode-auth" : "bash";
    const authTabId = `${provider}-auth-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id: authTabId,
        cmd: authCmd,
        label: `${provider} Auth`,
        icon: "auth",
      },
    ]);
    setActiveTabId(authTabId);
  };

  return (
    <aside
      aria-label="Embedded Terminal Drawer"
      className={cn(
        "fixed bottom-0 left-0 right-0 z-30 flex flex-col border-t border-border bg-background shadow-2xl transition-all duration-200 md:left-[280px]",
        isMaximized ? "h-[85vh]" : "h-[360px]"
      )}
    >
      {/* Drawer Header & Tabs */}
      <div className="flex select-none items-center justify-between gap-2 border-b border-border bg-surface-2 px-3">
        {/* Tabs */}
        <div role="tablist" aria-label="Terminal sessions" className="flex items-center gap-1 overflow-x-auto py-1">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                className={cn(
                  "flex items-center rounded-t border-b-2 transition-colors",
                  isActive
                    ? "border-primary bg-surface font-bold text-primary"
                    : "border-transparent text-muted-foreground hover:bg-elevated hover:text-foreground"
                )}
              >
                <button
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className="flex cursor-pointer items-center gap-1.5 px-3 py-1 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <TabIcon kind={tab.icon} className="size-3.5 shrink-0" />
                  <span className="max-w-[140px] truncate">{tab.label}</span>
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => handleCloseTab(tab.id, e)}
                    aria-label={`Close ${tab.label} tab`}
                    className="mr-1.5 cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:text-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Action pills & controls */}
        <div className="flex shrink-0 items-center gap-2 py-1">
          <button
            type="button"
            onClick={() => handleQuickAuth("opencode")}
            className="flex cursor-pointer items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Configure OpenCode AI providers and API keys"
          >
            <KeyRound className="size-3" aria-hidden="true" />
            <span className="hidden sm:inline">OpenCode Sign In</span>
          </button>

          <div className="mx-1 h-3 w-px bg-border" />

          {/* Window controls */}
          <button
            type="button"
            onClick={() => setIsMaximized((prev) => !prev)}
            className="cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={isMaximized ? "Restore size" : "Maximize terminal"}
            aria-label={isMaximized ? "Restore terminal size" : "Maximize terminal"}
          >
            {isMaximized ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:bg-elevated hover:text-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Minimize drawer (Ctrl + `)"
            aria-label="Minimize terminal drawer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Terminal View */}
      <div className="h-full w-full flex-1 overflow-hidden bg-background p-2">
        {activeTab && (
          <EmbeddedTerminal
            key={activeTab.id}
            cmd={activeTab.cmd}
            projectId={activeTab.projectId}
            prompt={activeTab.prompt}
            className="h-full border-0"
          />
        )}
      </div>
    </aside>
  );
}
