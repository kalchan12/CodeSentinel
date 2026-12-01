"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, LayoutDashboard, Package, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function SecurityMetricsPage() {
  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1">
            <TrendingUp className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-foreground font-sans">Security Metrics</h2>
            <Badge
              variant="outline"
              className="font-mono text-[10px] uppercase border-medium/40 bg-medium/15 text-medium"
            >
              Preview / Planned
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground font-sans">
            Global portfolio risk trends and vulnerability resolution times.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="font-mono text-xs">
            <Link href="/dependencies">
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              Dependencies
            </Link>
          </Button>
          <Button asChild size="sm" className="font-mono text-xs">
            <Link href="/overview">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              Portfolio Overview
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      <Card className="bg-surface border-border tech-shadow">
        <CardContent className="p-10 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-secondary/15 border border-secondary/30 flex items-center justify-center text-secondary">
            <BarChart3 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <Badge
              variant="outline"
              className="font-mono text-[10px] uppercase border-secondary/30 text-secondary"
            >
              Preview / Planned
            </Badge>
            <h3 className="text-lg font-semibold text-foreground font-sans">
              Historical Portfolio Metrics
            </h3>
          </div>
          <p className="text-sm text-muted-foreground max-w-md font-sans">
            Longitudinal risk trend aggregation is planned for an upcoming release. View current project posture in Overview or inspect package advisories in Dependencies.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Button asChild size="sm" className="font-mono text-xs">
              <Link href="/overview">
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                Go to Overview
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="font-mono text-xs">
              <Link href="/dependencies">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                View Dependencies
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
