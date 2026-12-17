"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import {
  CodeIcon,
  CrownIcon,
  EyeIcon,
  MessageSquareIcon,
  MonitorIcon,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import ProjectHeader from "./project-header";
import MessageContainer from "./message-container";
import FragmentWeb from "./fragment-web";
import { FileExplorer } from "./file-explorer";

const EmptyPreviewState = ({ mode }) => (
  <div className="flex h-full flex-col items-center justify-center bg-muted/20 px-6 text-center">
    <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-2xs">
      {mode === "preview" ? (
        <MonitorIcon className="size-4" />
      ) : (
        <CodeIcon className="size-4" />
      )}
    </div>
    <p className="mt-3 text-sm font-medium text-foreground">
      {mode === "preview" ? "No live preview yet" : "No files to inspect yet"}
    </p>
    <p className="mt-1 max-w-xs text-xs text-muted-foreground">
      {mode === "preview"
        ? "Select a generated version from the conversation or wait for the current build to finish."
        : "Generated source files will appear here once the AI agent completes a build."}
    </p>
  </div>
);

const ProjectView = ({ projectId }) => {
  const [activeFragment, setActiveFragment] = useState(null);
  const [tabState, setTabState] = useState("preview");
  const [mobilePane, setMobilePane] = useState("chat");
  const isMobile = useIsMobile();
  const { has } = useAuth();
  const hasProAccess = Boolean(has?.({ plan: "pro" }));

  const handleSelectFragment = (fragment) => {
    setActiveFragment(fragment);
    if (fragment) {
      setMobilePane("workspace");
    }
  };

  const renderWorkspacePane = () => (
    <Tabs
      className="flex h-full flex-col"
      value={tabState}
      onValueChange={setTabState}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-3">
        <TabsList className="h-8 rounded-lg border border-border/80 bg-muted/60 p-0.5">
          <TabsTrigger
            value="preview"
            className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium"
          >
            <EyeIcon className="size-3.5" />
            <span>Preview</span>
          </TabsTrigger>
          <TabsTrigger
            value="code"
            className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium"
          >
            <CodeIcon className="size-3.5" />
            <span>Code</span>
          </TabsTrigger>
        </TabsList>

        <div className="flex items-center gap-2">
          {activeFragment?.title && (
            <span className="hidden max-w-[200px] truncate rounded-md border border-border/70 bg-muted/40 px-2 py-1 font-mono text-[11px] text-muted-foreground lg:inline-block">
              {activeFragment.title}
            </span>
          )}
          {!hasProAccess && (
            <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
              <Link href="/pricing">
                <CrownIcon className="size-3.5 text-primary" />
                <span>Upgrade</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      <TabsContent
        value="preview"
        className="mt-0 flex-1 overflow-hidden data-[state=inactive]:hidden"
      >
        {activeFragment ? (
          <FragmentWeb data={activeFragment} />
        ) : (
          <EmptyPreviewState mode="preview" />
        )}
      </TabsContent>

      <TabsContent
        value="code"
        className="mt-0 flex-1 overflow-hidden data-[state=inactive]:hidden"
      >
        {activeFragment?.files &&
        Object.keys(activeFragment.files).length > 0 ? (
          <FileExplorer files={activeFragment.files} />
        ) : (
          <EmptyPreviewState mode="code" />
        )}
      </TabsContent>
    </Tabs>
  );

  if (isMobile) {
    return (
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <div className="flex items-center justify-between border-b border-border bg-background px-2 py-1.5">
          <div className="inline-flex w-full rounded-lg border border-border bg-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => setMobilePane("chat")}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors",
                mobilePane === "chat"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground"
              )}
            >
              <MessageSquareIcon className="size-3.5" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane("workspace")}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors",
                mobilePane === "workspace"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground"
              )}
            >
              <EyeIcon className="size-3.5" />
              <span>Preview & Code</span>
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col min-h-0">
          {mobilePane === "chat" ? (
            <div className="flex flex-1 flex-col min-h-0">
              <ProjectHeader projectId={projectId} />
              <MessageContainer
                projectId={projectId}
                activeFragment={activeFragment}
                setActiveFragment={handleSelectFragment}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col min-h-0">
              {renderWorkspacePane()}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <div className="flex flex-1 min-h-0">
        <ResizablePanelGroup direction="horizontal" className="h-full w-full">
          <ResizablePanel
            defaultSize={36}
            minSize={24}
            maxSize={50}
            className="flex min-h-0 flex-col border-r border-border/50"
          >
            <ProjectHeader projectId={projectId} />
            <MessageContainer
              projectId={projectId}
              activeFragment={activeFragment}
              setActiveFragment={setActiveFragment}
            />
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel defaultSize={64} minSize={45} className="min-h-0">
            {renderWorkspacePane()}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  );
};

export default ProjectView;
