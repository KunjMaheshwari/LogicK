"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  PencilIcon,
  SunMoonIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import {
  useDeleteProject,
  useGetProjectById,
  useRenameProject,
} from "../hooks/project";

const ProjectHeader = ({ projectId }) => {
  const router = useRouter();
  const { data: project, isPending } = useGetProjectById(projectId);
  const { mutateAsync: renameProject, isPending: isRenaming } =
    useRenameProject();
  const { mutateAsync: deleteProject, isPending: isDeleting } =
    useDeleteProject();
  const { setTheme, theme } = useTheme();

  const [renameOpen, setRenameOpen] = useState(false);
  const [nameInput, setNameInput] = useState("");

  const openRenameDialog = () => {
    setNameInput(project?.name || "");
    setRenameOpen(true);
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;

    try {
      await renameProject({ projectId, name: trimmed });
      toast.success("Project renamed");
      setRenameOpen(false);
    } catch (error) {
      toast.error(error?.message || "Failed to rename project");
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Delete "${project?.name || "this project"}" permanently?`
    );
    if (!confirmed) return;

    try {
      await deleteProject(projectId);
      toast.success("Project deleted");
      router.push("/");
    } catch (error) {
      toast.error(error?.message || "Failed to delete project");
    }
  };

  return (
    <>
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 max-w-full gap-2 px-2 focus-visible:ring-0"
            >
              <Image
                src="/LogicKLogo.svg"
                alt="LogicK"
                width={20}
                height={20}
                className="shrink-0 invert dark:invert-0"
              />
              <span className="truncate text-sm font-medium text-foreground">
                {isPending ? (
                  <Spinner className="size-3.5" />
                ) : (
                  project?.name || "Untitled Project"
                )}
              </span>
              <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent side="bottom" align="start" className="w-52">
            <DropdownMenuItem asChild>
              <Link href="/" className="flex items-center gap-2">
                <ChevronLeftIcon className="size-4 text-muted-foreground" />
                <span>Back to workspace</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem onSelect={openRenameDialog} disabled={isPending}>
              <PencilIcon className="size-4 text-muted-foreground" />
              <span>Rename project</span>
            </DropdownMenuItem>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-2">
                <SunMoonIcon className="size-4 text-muted-foreground" />
                <span>Appearance</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent sideOffset={5}>
                  <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                    <DropdownMenuRadioItem value="light">
                      Light
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark">
                      Dark
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system">
                      System
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onSelect={handleDelete}
              disabled={isDeleting}
              className="text-destructive focus:text-destructive"
            >
              <Trash2Icon className="size-4" />
              <span>Delete project</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
            <DialogDescription>
              Choose a concise name to identify this workspace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <Input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. analytics-dashboard"
              maxLength={80}
              autoFocus
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRenameOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isRenaming || !nameInput.trim()}
              >
                {isRenaming ? <Spinner className="size-3.5" /> : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProjectHeader;
