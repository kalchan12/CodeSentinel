import Link from "next/link";
import { Home, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex h-[80vh] flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-[600px] rounded-xl border border-border bg-surface p-8 tech-shadow">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full border border-border bg-surface-2 text-muted-foreground">
          <SearchX className="size-8" aria-hidden="true" />
        </div>
        <h2 className="mb-2 font-sans text-3xl font-bold tracking-tight text-foreground">
          404 - Not Found
        </h2>
        <p className="mb-8 font-sans text-sm text-muted-foreground">
          The page or resource you are looking for does not exist in this workspace.
        </p>

        <div className="flex justify-center">
          <Button asChild size="lg">
            <Link href="/">
              <Home className="size-4" aria-hidden="true" />
              Return to Dashboard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
