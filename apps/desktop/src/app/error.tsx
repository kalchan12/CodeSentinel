"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex h-[80vh] flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-[600px] rounded-xl border border-border bg-surface p-8 tech-shadow">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border border-critical/30 bg-critical/10 text-critical">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </div>
        <h2 className="mb-2 font-sans text-2xl font-bold tracking-tight text-foreground">
          Something went wrong!
        </h2>
        <p className="mb-8 font-sans text-sm text-muted-foreground">
          {error.message || "An unexpected error occurred while rendering the page."}
        </p>

        <div className="flex flex-wrap justify-center gap-4">
          <Button type="button" onClick={() => reset()}>
            <RotateCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">
              <Home className="size-4" aria-hidden="true" />
              Return Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
