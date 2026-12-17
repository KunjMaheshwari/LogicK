import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <div className="flex max-w-md flex-col items-center space-y-4">
        <span className="rounded-md border border-border bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
          404
        </span>
        <h1 className="text-xl font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="text-sm text-muted-foreground">
          The page or project you are looking for does not exist or you may not
          have permission to view it.
        </p>
        <Button asChild size="sm" className="mt-2">
          <Link href="/">
            <ArrowLeftIcon className="mr-1.5 size-3.5" />
            Return to workspace
          </Link>
        </Button>
      </div>
    </main>
  );
}
