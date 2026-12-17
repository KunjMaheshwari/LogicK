"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import TextAreaAutosize from "react-textarea-autosize";
import {
  ArrowUpIcon,
  FolderKanbanIcon,
  LayoutDashboardIcon,
  MusicIcon,
  ShoppingBagIcon,
  KanbanIcon,
  PlaySquareIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import z from "zod";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { MAX_PROMPT_LENGTH } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Form, FormField } from "@/components/ui/form";
import { useCreateProject } from "@/modules/projects/hooks/project";

const formSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Describe what you want to build")
    .max(MAX_PROMPT_LENGTH, `Description must be ${MAX_PROMPT_LENGTH} characters or less`),
});

const PROJECT_TEMPLATES = [
  {
    icon: LayoutDashboardIcon,
    title: "Admin Dashboard",
    description: "Sidebar, KPI cards, filterable table",
    prompt:
      "Create a minimalist admin dashboard with a collapsible sidebar, key metric cards, a clean analytics chart, and a filterable table with pagination using local state.",
  },
  {
    icon: KanbanIcon,
    title: "Kanban Board",
    description: "Columns, drag-and-drop, task modals",
    prompt:
      "Build a kanban board with drag-and-drop using @dnd-kit/core and @dnd-kit/sortable, supporting adding, editing, and deleting tasks in local state.",
  },
  {
    icon: FolderKanbanIcon,
    title: "File Manager",
    description: "Folder tree, file grid, rename & delete",
    prompt:
      "Build a clean file manager with a folder sidebar, file grid and list toggle, search filter, and options to rename or delete items using local state.",
  },
  {
    icon: ShoppingBagIcon,
    title: "Storefront",
    description: "Product catalog, category filter, cart",
    prompt:
      "Build a modern storefront with category filters, a responsive product grid, product detail drawer, and interactive shopping cart using local state.",
  },
  {
    icon: PlaySquareIcon,
    title: "Video Library",
    description: "Category filters, grid, preview modal",
    prompt:
      "Build a video library interface with a category sidebar, responsive video cards, search bar, and a detail modal using mock data and local state.",
  },
  {
    icon: MusicIcon,
    title: "Music Player",
    description: "Playlists, queue, playback controls",
    prompt:
      "Build a dark-mode music player with a playlist sidebar, track list, active track view, and interactive playback controls using local state.",
  },
];

const ProjectsForm = () => {
  const [isFocused, setIsFocused] = useState(false);
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { mutateAsync, isPending } = useCreateProject();

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      content: "",
    },
    mode: "onChange",
  });

  const contentValue = useWatch({
    control: form.control,
    name: "content",
    defaultValue: "",
  });

  const handleTemplate = (prompt) => {
    form.setValue("content", prompt, { shouldValidate: true, shouldDirty: true });
  };

  const onSubmit = async (values) => {
    if (!isSignedIn) {
      toast.info("Sign in to generate and save your project.");
      router.push("/sign-in");
      return;
    }

    try {
      const project = await mutateAsync(values.content);
      toast.success("Project created. Starting AI builder...");
      form.reset();
      router.push(`/projects/${project.id}`);
    } catch (error) {
      toast.error(error?.message || "Failed to create project");
    }
  };

  const charCount = contentValue.length;
  const isButtonDisabled = isPending || !contentValue.trim();

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className={cn(
            "relative rounded-xl border border-border bg-card p-3.5 shadow-xs transition-all",
            isFocused && "border-primary/50 ring-2 ring-primary/15"
          )}
        >
          <FormField
            control={form.control}
            name="content"
            render={({ field }) => (
              <TextAreaAutosize
                {...field}
                disabled={isPending}
                placeholder="Describe the application you want to build..."
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                minRows={3}
                maxRows={8}
                className={cn(
                  "w-full resize-none border-none bg-transparent px-1 py-1 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 outline-none",
                  isPending && "opacity-60"
                )}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    form.handleSubmit(onSubmit)(e);
                  }
                }}
              />
            )}
          />

          <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2.5">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="hidden items-center gap-1 sm:inline-flex">
                <kbd className="inline-flex h-5 select-none items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                  &#8984;Enter
                </kbd>
                <span>to generate</span>
              </span>
              {charCount > MAX_PROMPT_LENGTH * 0.8 && (
                <span
                  className={cn(
                    "font-mono text-[11px]",
                    charCount > MAX_PROMPT_LENGTH && "text-destructive"
                  )}
                >
                  {charCount}/{MAX_PROMPT_LENGTH}
                </span>
              )}
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={isButtonDisabled}
              className="h-8 gap-1.5 rounded-lg px-3 text-xs font-medium"
            >
              {isPending ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Creating</span>
                </>
              ) : (
                <>
                  <span>Generate</span>
                  <ArrowUpIcon className="size-3.5" />
                </>
              )}
            </Button>
          </div>
        </form>
      </Form>

      <div className="space-y-3">
        <p className="text-xs font-medium text-muted-foreground">
          Or start from a template
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {PROJECT_TEMPLATES.map((template) => {
            const Icon = template.icon;
            return (
              <button
                key={template.title}
                type="button"
                disabled={isPending}
                onClick={() => handleTemplate(template.prompt)}
                className="group flex items-start gap-3 rounded-lg border border-border/80 bg-card/60 p-3 text-left transition-colors hover:border-border hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background text-muted-foreground transition-colors group-hover:text-foreground">
                  <Icon className="size-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">
                    {template.title}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">
                    {template.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ProjectsForm;
