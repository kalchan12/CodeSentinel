"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  BarChart3,
  Brain,
  FolderOpen,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Terminal,
  X,
  type LucideIcon,
} from "lucide-react";

import { NewScanDialog } from "@/components/new-scan-dialog";
import { TerminalDrawer } from "@/components/terminal/terminal-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { openTerminal, type TerminalCommandType } from "@/lib/terminal-state";
import { cn } from "@/lib/utils";

interface ActiveProjectInfo {
  id: number | null;
  name: string;
}

function ActiveProjectBreadcrumb() {
  const searchParams = useSearchParams();
  const [activeProject, setActiveProject] = useState<ActiveProjectInfo>({
    id: null,
    name: "CodeSentinel",
  });

  useEffect(() => {
    let mounted = true;
    api
      .listProjects()
      .then((data) => {
        if (!mounted || data.length === 0) return;
        const projectParam = searchParams?.get("project");
        if (projectParam) {
          const found = data.find((p) => p.id === Number(projectParam));
          if (found) {
            setActiveProject({ id: found.id, name: found.name });
            return;
          }
        }
        setActiveProject({ id: data[0].id, name: data[0].name });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [searchParams]);

  const badgeClasses =
    "flex h-full items-center border-b-2 border-primary pt-1 pb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-primary";

  if (activeProject.id !== null) {
    return (
      <Link
        href={`/projects?project=${activeProject.id}`}
        className={cn(
          badgeClasses,
          "transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        )}
        title={`Open project ${activeProject.name}`}
      >
        {activeProject.name}
      </Link>
    );
  }

  return <span className={badgeClasses}>{activeProject.name}</span>;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/projects", label: "Projects & Scans", icon: FolderOpen },
  { href: "/finding", label: "Findings", icon: ShieldAlert },
  { href: "/dependencies", label: "Dependencies", icon: Package },
  { href: "/secrets", label: "Secrets", icon: Lock },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/ai-analysis", label: "AI Analysis", icon: Brain },
];

const FOOTER_ITEMS: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/analyzer-status", label: "Analyzer Status", icon: Activity },
  { href: "#logs", label: "Logs", icon: Terminal },
];

interface AIReadyState {
  label: string;
  available: boolean;
  cmd: TerminalCommandType;
}

function SidebarContent({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      {/* Brand */}
      <div className="mb-8 flex items-center gap-3 px-4">
        <Shield className="size-8 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h1 className="font-sans text-2xl font-bold leading-tight tracking-tighter text-primary">
            CodeSentinel
          </h1>
          <p className="font-mono text-[10px] font-bold uppercase leading-3 tracking-[0.08em] text-muted-foreground">
            Local-First Security
          </p>
        </div>
      </div>

      {/* Run New Scan CTA */}
      <div className="mb-6 px-4">
        <NewScanDialog
          trigger={
            <Button
              type="button"
              onClick={onNavigate}
              className="h-10 w-full rounded-lg font-sans text-base font-semibold cyber-glow"
            >
              <Plus className="size-5" aria-hidden="true" />
              Run New Scan
            </Button>
          }
        />
      </div>

      {/* Nav Items */}
      <div className="flex-1 space-y-1 overflow-y-auto px-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = (() => {
            if (item.href === "/overview") return pathname.startsWith("/overview");
            if (item.href === "/projects")
              return pathname.startsWith("/projects") || pathname.startsWith("/scan");
            if (item.href === "/finding") return pathname.startsWith("/finding");
            if (item.href === "/dependencies") return pathname.startsWith("/dependencies");
            if (item.href === "/secrets") return pathname.startsWith("/secrets");
            if (item.href === "/reports") return pathname.startsWith("/reports");
            if (item.href === "/ai-analysis") return pathname.startsWith("/ai-analysis");
            return false;
          })();

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-4 py-2 font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "sidebar-active font-semibold"
                  : "sidebar-inactive hover:bg-elevated"
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span
                className={cn(
                  active && "font-bold",
                  item.label === "AI Analysis" && !active && "text-secondary"
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-auto space-y-1 border-t border-border px-2 pt-4">
        {FOOTER_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.href !== "#logs" && pathname.startsWith(item.href);

          if (item.href === "#logs") {
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  openTerminal({ cmd: "bash" });
                  onNavigate?.();
                }}
                className="sidebar-inactive flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-4 py-2 text-left font-sans text-sm transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-4 py-2 font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "sidebar-active font-semibold"
                  : "sidebar-inactive hover:bg-elevated"
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isScanRoute = pathname.startsWith("/scan");

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [searchQuery, setSearchQuery] = useState("");
  const [aiState, setAiState] = useState<AIReadyState>({
    label: "Checking AI…",
    available: false,
    cmd: "agy",
  });

  // Auto-close mobile drawer on route change without triggering setState-in-effect
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (mobileNavOpen) {
      setMobileNavOpen(false);
    }
  }

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  // Live AI CLI readiness check
  useEffect(() => {
    let mounted = true;
    api
      .getAIStatus()
      .then((status) => {
        if (!mounted) return;
        if (status.agy?.available) {
          setAiState({ label: "Antigravity Ready", available: true, cmd: "agy" });
        } else if (status.opencode?.available) {
          setAiState({ label: "OpenCode Ready", available: true, cmd: "opencode" });
        } else {
          setAiState({ label: "AI Offline", available: false, cmd: "bash" });
        }
      })
      .catch(() => {
        if (!mounted) return;
        setAiState({ label: "AI Offline", available: false, cmd: "bash" });
      });
    return () => {
      mounted = false;
    };
  }, []);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    router.push(`/finding?search=${encodeURIComponent(trimmed)}`);
  }

  function handleToggleTerminal() {
    window.dispatchEvent(new CustomEvent("codesentinel:toggle-terminal"));
  }

  return (
    <div className="scanline-bg flex h-screen overflow-x-hidden bg-background text-foreground">
      {/* Desktop Sidebar — fixed left */}
      <nav
        aria-label="Primary navigation"
        className="fixed left-0 top-0 z-20 hidden h-full w-[280px] flex-col border-r border-border bg-surface py-6 md:flex"
      >
        <SidebarContent pathname={pathname} />
      </nav>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Mobile navigation"
            className="fixed left-0 top-0 z-50 flex h-full w-[280px] max-w-[85vw] flex-col border-r border-border bg-surface py-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
            <SidebarContent
              pathname={pathname}
              onNavigate={() => setMobileNavOpen(false)}
            />
          </nav>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Topbar (< md) */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-4 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
            >
              <Menu className="size-5" aria-hidden="true" />
            </Button>
            <Link
              href="/overview"
              className="flex items-center gap-2 font-sans text-base font-bold tracking-tight text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Shield className="size-5 shrink-0" aria-hidden="true" />
              <span className="truncate">CodeSentinel</span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleTerminal}
              aria-label="Toggle Terminal (Ctrl + `)"
              title="Toggle Terminal (Ctrl + `)"
            >
              <Terminal className="size-4" aria-hidden="true" />
            </Button>
            <Button asChild variant="ghost" size="icon">
              <Link href="/settings" aria-label="Settings" title="Settings">
                <Settings className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>

        {/* Desktop Topbar (>= md) */}
        <header className="fixed right-0 top-0 z-10 hidden h-16 w-[calc(100%-280px)] items-center justify-between border-b border-border bg-surface px-6 shadow-sm md:flex">
          {isScanRoute ? (
            <nav aria-label="Active project" className="flex h-full items-center">
              <Suspense
                fallback={
                  <span className="flex h-full items-center border-b-2 border-primary pt-1 pb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-primary">
                    CodeSentinel
                  </span>
                }
              >
                <ActiveProjectBreadcrumb />
              </Suspense>
            </nav>
          ) : (
            <div className="flex items-center gap-4">
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-64 bg-background pl-9 pr-3 text-sm"
                  placeholder="Search findings..."
                  aria-label="Search findings"
                  type="search"
                />
              </form>
              <nav aria-label="Active project" className="ml-4 flex h-16 items-center">
                <Suspense
                  fallback={
                    <span className="flex h-full items-center border-b-2 border-primary pt-1 pb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-primary">
                      CodeSentinel
                    </span>
                  }
                >
                  <ActiveProjectBreadcrumb />
                </Suspense>
              </nav>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openTerminal({ cmd: aiState.cmd })}
              className={cn(
                "mr-1 flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                aiState.available
                  ? "border-border bg-surface-2 text-primary hover:border-primary/50 hover:bg-elevated"
                  : "border-border bg-surface-2 text-muted-foreground hover:border-outline hover:text-foreground"
              )}
              title={
                aiState.available
                  ? `${aiState.label}. Click to open ${aiState.cmd} terminal.`
                  : "No AI CLI detected (agy / opencode). Click to open shell."
              }
            >
              <span
                className={cn(
                  "size-2 rounded-full",
                  aiState.available ? "bg-success animate-pulse" : "bg-muted-foreground/60"
                )}
              />
              <span>{aiState.label}</span>
            </button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleToggleTerminal}
              aria-label="Toggle Terminal (Ctrl + `)"
              title="Toggle Terminal (Ctrl + `)"
              className="gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              <Terminal className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Terminal</span>
            </Button>

            <Button asChild variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
              <Link href="/settings" aria-label="Settings" title="Settings">
                <Settings className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 md:ml-[280px] md:mt-16 md:p-6 lg:p-8">
          {children}
        </main>
      </div>

      {/* Global Embedded Terminal Drawer */}
      <TerminalDrawer />
    </div>
  );
}
