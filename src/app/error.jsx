"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircleIcon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error("Application error boundary caught:", error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <div className="flex max-w-md flex-col items-center space-y-4">
        <div className="flex size-10 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircleIcon className="size-5" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="text-sm text-muted-foreground">
          An unexpected error occurred while rendering this page. You can retry
          or return to the workspace.
        </p>
        <div className="flex items-center gap-2 pt-2">
          <Button onClick={() => reset()} size="sm">
            <RefreshCwIcon className="mr-1.5 size-3.5" />
            Try again
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
