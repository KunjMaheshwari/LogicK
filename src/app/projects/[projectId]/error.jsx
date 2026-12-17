"use client";

import Link from "next/link";
import { AlertCircleIcon, ArrowLeftIcon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ProjectError({ error, reset }) {
  return (
    <main className="flex h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <div className="flex max-w-md flex-col items-center space-y-4">
        <div className="flex size-10 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircleIcon className="size-5" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight">
          Unable to open project
        </h1>
        <p className="text-sm text-muted-foreground">
          {error?.message ||
            "This project could not be loaded or you do not have access to it."}
        </p>
        <div className="flex items-center gap-2 pt-2">
          <Button size="sm" onClick={() => reset()}>
            <RefreshCwIcon className="mr-1.5 size-3.5" />
            Retry
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/">
              <ArrowLeftIcon className="mr-1.5 size-3.5" />
              Back to workspace
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
