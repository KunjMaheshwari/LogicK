"use client";

import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowUpRightIcon,
  FolderKanbanIcon,
  MessageSquareIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  useDeleteProject,
  useGetProjects,
} from "@/modules/projects/hooks/project";

const ProjectList = () => {
  const { isSignedIn, isLoaded } = useAuth();
  const { data: projects, isPending, isError } = useGetProjects({
    enabled: Boolean(isLoaded && isSignedIn),
  });
  const { mutateAsync: removeProject, isPending: isDeleting } =
    useDeleteProject();

  if (!isLoaded || !isSignedIn) {
    return null;
  }

  const handleDelete = async (e, project) => {
    e.preventDefault();
    e.stopPropagation();

    const confirmed = window.confirm(
      `Delete "${project.name}" and all its conversation history? This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      await removeProject(project.id);
      toast.success("Project deleted");
    } catch (error) {
      toast.error(error?.message || "Failed to delete project");
    }
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Recent projects
          </h2>
          <p className="text-xs text-muted-foreground">
            Pick up where you left off in your workspace
          </p>
        </div>
        {projects?.length > 0 && (
          <span className="font-mono text-xs text-muted-foreground">
            {projects.length} {projects.length === 1 ? "project" : "projects"}
          </span>
        )}
      </div>

      {isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-6 text-center text-sm text-destructive">
          Unable to load your projects right now. Please refresh the page.
        </div>
      ) : !projects || projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
          <FolderKanbanIcon className="mb-3 size-6 text-muted-foreground/70" />
          <p className="text-sm font-medium text-foreground">No projects yet</p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            Enter a prompt above or select a template to generate your first
            application.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link
              href={`/projects/${project.id}`}
              key={project.id}
              className="group relative flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-foreground/25 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/60 text-muted-foreground transition-colors group-hover:text-primary">
                    <FolderKanbanIcon className="size-4" />
                  </div>
                  <h3 className="truncate text-sm font-medium text-foreground">
                    {project.name}
                  </h3>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isDeleting}
                    aria-label={`Delete ${project.name}`}
                    onClick={(e) => handleDelete(e, project)}
                    className="size-7 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                  <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MessageSquareIcon className="size-3" />
                  {project._count?.messages ?? 0}{" "}
                  {(project._count?.messages ?? 0) === 1 ? "msg" : "msgs"}
                </span>
                <span>
                  Updated{" "}
                  {formatDistanceToNow(
                    new Date(project.updatedAt || project.createdAt),
                    { addSuffix: true }
                  )}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProjectList;
