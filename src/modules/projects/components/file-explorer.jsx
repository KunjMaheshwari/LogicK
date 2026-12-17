"use client";

import { useState, useMemo, useCallback, Fragment } from "react";
import { CopyCheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodeView } from "./code-view";
import {
  ResizablePanel,
  ResizableHandle,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbEllipsis,
} from "@/components/ui/breadcrumb";
import { convertFilesToTreeItems } from "@/lib/utils";
import { TreeView } from "./tree-view";
import { Hint } from "@/components/ui/hint";

const FileBreadcrumb = ({ filePath }) => {
  const pathSegments = filePath.split("/");
  const maxSegments = 4;

  const renderBreadcrumbItems = () => {
    if (pathSegments.length <= maxSegments) {
      return pathSegments.map((segment, index) => {
        const isLast = index === pathSegments.length - 1;
        return (
          <Fragment key={`${segment}-${index}`}>
            <BreadcrumbItem>
              {isLast ? (
                <BreadcrumbPage className="font-mono text-xs">
                  {segment}
                </BreadcrumbPage>
              ) : (
                <span className="font-mono text-xs text-muted-foreground">
                  {segment}
                </span>
              )}
            </BreadcrumbItem>
            {!isLast && <BreadcrumbSeparator />}
          </Fragment>
        );
      });
    }

    const firstSegment = pathSegments[0];
    const lastSegment = pathSegments[pathSegments.length - 1];

    return (
      <>
        <BreadcrumbItem>
          <span className="font-mono text-xs text-muted-foreground">
            {firstSegment}
          </span>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbEllipsis />
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage className="font-mono text-xs font-medium">
            {lastSegment}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </>
    );
  };

  return (
    <Breadcrumb>
      <BreadcrumbList>{renderBreadcrumbItems()}</BreadcrumbList>
    </Breadcrumb>
  );
};

function getLanguageFromExtension(filename) {
  const extension = filename.split(".").pop()?.toLowerCase();

  const languageMap = {
    js: "javascript",
    jsx: "jsx",
    mjs: "javascript",
    ts: "typescript",
    tsx: "tsx",
    py: "python",
    html: "html",
    css: "css",
    json: "json",
    md: "markdown",
  };

  return languageMap[extension] || "javascript";
}

export const FileExplorer = ({ files }) => {
  const [copied, setCopied] = useState(false);
  const fileKeys = useMemo(() => Object.keys(files || {}).sort(), [files]);
  const [userSelectedFile, setUserSelectedFile] = useState(null);

  const activeFile =
    userSelectedFile && files?.[userSelectedFile] !== undefined
      ? userSelectedFile
      : fileKeys[0] ?? null;

  const treeData = useMemo(() => {
    return convertFilesToTreeItems(files || {});
  }, [files]);

  const handleFileSelect = useCallback(
    (filePath) => {
      if (files && Object.prototype.hasOwnProperty.call(files, filePath)) {
        setUserSelectedFile(filePath);
      }
    },
    [files]
  );

  const handleCopy = useCallback(async () => {
    if (!activeFile || typeof files?.[activeFile] !== "string") return;
    try {
      await navigator.clipboard.writeText(files[activeFile]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Failed to copy file contents:", error);
    }
  }, [activeFile, files]);

  return (
    <ResizablePanelGroup direction="horizontal" className="h-full">
      <ResizablePanel
        defaultSize={26}
        minSize={18}
        maxSize={40}
        className="bg-sidebar"
      >
        <div className="h-full overflow-auto">
          <TreeView
            data={treeData}
            value={activeFile}
            onSelect={handleFileSelect}
          />
        </div>
      </ResizablePanel>

      <ResizableHandle />

      <ResizablePanel defaultSize={74} minSize={40}>
        {activeFile && typeof files?.[activeFile] === "string" ? (
          <div className="flex h-full w-full flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar/50 px-3 py-1.5">
              <FileBreadcrumb filePath={activeFile} />
              <Hint
                text={copied ? "Copied" : "Copy file"}
                side="bottom"
                align="end"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={handleCopy}
                  aria-label="Copy file content"
                >
                  {copied ? (
                    <CopyCheckIcon className="size-3.5 text-primary" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                </Button>
              </Hint>
            </div>
            <div className="relative flex-1 overflow-auto bg-background">
              <CodeView
                code={files[activeFile]}
                lang={getLanguageFromExtension(activeFile)}
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Select a file to view its source code
          </div>
        )}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
};
