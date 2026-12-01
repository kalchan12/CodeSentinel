"use client";

import Link from "next/link";
import { ArrowRight, GitBranch, LayoutDashboard, Package } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DependencyGraphPage() {
  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1">
            <GitBranch className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-foreground font-sans">Dependency Graph</h2>
            <Badge
              variant="outline"
              className="font-mono text-[10px] uppercase border-medium/40 bg-medium/15 text-medium"
            >
              Preview / Planned
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Visual representation of dependency chains and transitive risk propagation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="font-mono text-xs">
            <Link href="/overview">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              Overview
            </Link>
          </Button>
          <Button asChild size="sm" className="font-mono text-xs">
            <Link href="/dependencies">
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              View Dependencies
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      <Card className="bg-surface border-border tech-shadow">
        <CardContent className="p-10 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
            <GitBranch className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <Badge
              variant="outline"
              className="font-mono text-[10px] uppercase border-primary/30 text-primary"
            >
              Preview / Planned
            </Badge>
            <h3 className="text-lg font-semibold text-foreground font-sans">
              Dependency Tree Visualization
            </h3>
          </div>
          <p className="text-sm text-muted-foreground max-w-md font-sans">
            The interactive node-link dependency graph is currently in preview. In the meantime, inspect parsed lockfiles and OSV advisories in the Dependencies explorer or return to Overview.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Button asChild size="sm" className="font-mono text-xs">
              <Link href="/dependencies">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                Open Dependencies
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="font-mono text-xs">
              <Link href="/overview">
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Overview
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
