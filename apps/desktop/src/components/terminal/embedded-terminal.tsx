"use client";

import { useEffect, useRef, useState } from "react";
import type { FitAddon } from "@xterm/addon-fit";
import type { Terminal } from "@xterm/xterm";
import { Eraser, RotateCw, Terminal as TerminalIcon, X } from "lucide-react";

import { cn } from "@/lib/utils";

export interface EmbeddedTerminalProps {
  cmd?: string;
  projectId?: number;
  prompt?: string;
  onClose?: () => void;
  className?: string;
  autoFocus?: boolean;
}

export function EmbeddedTerminal({
  cmd = "bash",
  projectId,
  prompt,
  onClose,
  className,
  autoFocus = true,
}: EmbeddedTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected" | "error">("connecting");
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function initTerminal() {
      if (!containerRef.current) return;

      // Dynamically import xterm to ensure no SSR execution
      const { Terminal: XTerm } = await import("@xterm/xterm");
      const { FitAddon: XTermFitAddon } = await import("@xterm/addon-fit");

      if (!isMounted || !containerRef.current) return;

      // Clean existing terminal if any
      if (termRef.current) {
        termRef.current.dispose();
      }

      const term = new XTerm({
        cursorBlink: true,
        fontSize: 13,
        lineHeight: 1.25,
        fontFamily: "var(--font-jetbrains), 'JetBrains Mono', monospace",
        theme: {
          background: "#0D1117",
          foreground: "#F4F4F5",
          cursor: "#22D3EE",
          cursorAccent: "#080A0F",
          selectionBackground: "rgba(139, 92, 246, 0.35)",
          black: "#080A0F",
          red: "#F43F5E",
          green: "#22C55E",
          yellow: "#EAB308",
          blue: "#38BDF8",
          magenta: "#8B5CF6",
          cyan: "#22D3EE",
          white: "#F4F4F5",
          brightBlack: "#64748B",
          brightRed: "#FB7185",
          brightGreen: "#4ADE80",
          brightYellow: "#FACC15",
          brightBlue: "#7DD3FC",
          brightMagenta: "#A78BFA",
          brightCyan: "#67E8F9",
          brightWhite: "#FFFFFF",
        },
        convertEol: true,
      });

      const fitAddon = new XTermFitAddon();
      term.loadAddon(fitAddon);

      term.open(containerRef.current);
      fitAddon.fit();

      termRef.current = term;
      fitAddonRef.current = fitAddon;

      if (autoFocus) {
        term.focus();
      }

      // Build WebSocket URL
      const apiEnv = process.env.NEXT_PUBLIC_CODESENTINEL_API || "http://localhost:8000/api";
      const wsBase = apiEnv.replace(/\/api$/, "").replace(/^http/, "ws");
      const queryParams = new URLSearchParams();
      queryParams.set("cmd", cmd);
      if (projectId) {
        queryParams.set("project_id", String(projectId));
      }
      if (prompt) {
        queryParams.set("prompt", prompt);
      }
      queryParams.set("rows", String(term.rows || 24));
      queryParams.set("cols", String(term.cols || 80));

      const wsUrl = `${wsBase}/api/terminal/ws?${queryParams.toString()}`;
      setStatus("connecting");

      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) return;
        setStatus("connected");
        // Inform server of initial dimensions
        try {
          ws.send(JSON.stringify({ type: "resize", rows: term.rows, cols: term.cols }));
        } catch {
          // ignore
        }
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        if (event.data instanceof ArrayBuffer) {
          term.write(new Uint8Array(event.data));
        } else if (typeof event.data === "string") {
          term.write(event.data);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setStatus("disconnected");
        term.writeln("\r\n\x1b[90m--- Session ended ---\x1b[0m\r\n");
      };

      ws.onerror = () => {
        if (!isMounted) return;
        setStatus("error");
      };

      // Handle terminal keystrokes -> send to backend PTY
      term.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data);
        }
      });

      // Handle window/container resize
      const handleResize = () => {
        try {
          if (containerRef.current && fitAddon) {
            fitAddon.fit();
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "resize", rows: term.rows, cols: term.cols }));
            }
          }
        } catch {
          // ignore
        }
      };

      window.addEventListener("resize", handleResize);

      // Resize observer on container element
      const resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      if (containerRef.current) {
        resizeObserver.observe(containerRef.current);
      }

      return () => {
        window.removeEventListener("resize", handleResize);
        resizeObserver.disconnect();
      };
    }

    const cleanupPromise = initTerminal();

    return () => {
      isMounted = false;
      cleanupPromise.then((cleanup) => cleanup && cleanup());
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (termRef.current) {
        termRef.current.dispose();
        termRef.current = null;
      }
    };
  }, [cmd, projectId, prompt, autoFocus]);

  const handleReconnect = () => {
    // Force re-trigger by resetting state
    setStatus("connecting");
    if (wsRef.current) {
      wsRef.current.close();
    }
  };

  const handleClear = () => {
    if (termRef.current) {
      termRef.current.clear();
    }
  };

  return (
    <div className={cn("flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface", className)}>
      {/* Terminal Toolbar */}
      <div className="flex select-none items-center justify-between border-b border-border bg-surface-2 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 font-mono">
          <TerminalIcon className="size-4 text-primary" aria-hidden="true" />
          <span className="font-semibold capitalize text-foreground">{cmd}</span>
          {projectId && (
            <span className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[11px] text-muted-foreground">
              Project #{projectId}
            </span>
          )}
          <span className="ml-2 flex items-center gap-1.5 text-[11px]">
            <span
              className={cn(
                "size-2 rounded-full",
                status === "connected" && "bg-secondary animate-pulse",
                status === "connecting" && "bg-high animate-ping",
                status === "disconnected" && "bg-muted-foreground/50",
                status === "error" && "bg-critical"
              )}
            />
            <span className="text-[10px] uppercase text-muted-foreground">{status}</span>
          </span>
        </div>

        <div className="flex items-center gap-1 text-muted-foreground">
          <button
            type="button"
            onClick={handleClear}
            title="Clear terminal"
            className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 font-mono text-[11px] transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Eraser className="size-3.5" aria-hidden="true" />
            Clear
          </button>
          {status === "disconnected" && (
            <button
              type="button"
              onClick={handleReconnect}
              title="Restart session"
              className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 font-mono text-[11px] text-secondary transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCw className="size-3.5" aria-hidden="true" />
              Restart
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close terminal"
              aria-label="Close terminal"
              className="cursor-pointer rounded p-1 transition-colors hover:bg-elevated hover:text-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Terminal Canvas Container */}
      <div
        ref={containerRef}
        className="h-full w-full flex-1 overflow-hidden p-2 focus:outline-none"
        style={{ minHeight: "180px" }}
      />
    </div>
  );
}
