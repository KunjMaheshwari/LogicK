"use client";

import Link from "next/link";
import { CrownIcon } from "lucide-react";
import { formatDuration, intervalToDuration } from "date-fns";
import { Button } from "@/components/ui/button";
import { useStatus } from "../hooks/usage";
import { useAuth } from "@clerk/nextjs";
import { Spinner } from "@/components/ui/spinner";

export const Usage = () => {
  const { data, isPending, error } = useStatus();
  const { has } = useAuth();
  const hasProAccess = Boolean(data?.hasProAccess ?? has?.({ plan: "pro" }));

  if (isPending) {
    return (
      <div className="flex items-center gap-2 rounded-t-xl border border-b-0 border-border bg-muted/40 px-3 py-2">
        <Spinner className="size-3.5 text-primary" />
        <span className="text-xs text-muted-foreground">Loading credits...</span>
      </div>
    );
  }

  if (error || !data) {
    return null;
  }

  const points = data.remainingPoints ?? 0;
  const maxPoints = data.maxPoints ?? points;
  const msBeforeNext = Math.max(0, data.msBeforeNext ?? 0);
  const resetLabel = formatDuration(
    intervalToDuration({
      start: 0,
      end: msBeforeNext,
    }),
    { format: ["months", "days", "hours"] }
  );

  return (
    <div className="flex items-center justify-between gap-2 rounded-t-xl border border-b-0 border-border bg-muted/40 px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">
          {points} / {maxPoints} credits remaining
        </p>
        {resetLabel && (
          <p className="text-[11px] text-muted-foreground">
            Resets in {resetLabel}
          </p>
        )}
      </div>

      {!hasProAccess && (
        <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs">
          <Link href="/pricing">
            <CrownIcon className="size-3 text-primary" />
            <span>Upgrade</span>
          </Link>
        </Button>
      )}
    </div>
  );
};
