"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon, ExternalLinkIcon, RefreshCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";

const getSafePreviewUrl = (rawUrl) => {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return null;
  }
};

const FragmentWeb = ({ data }) => {
  const [fragmentKey, setFragmentKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const previewUrl = getSafePreviewUrl(data?.sandboxUrl);

  const onRefresh = () => {
    setFragmentKey((prev) => prev + 1);
  };

  const onCopy = async () => {
    if (!previewUrl) return;
    try {
      await navigator.clipboard.writeText(previewUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Failed to copy preview URL:", error);
    }
  };

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border bg-sidebar/70 px-2.5 py-1.5">
        <Hint text="Refresh preview" side="bottom" align="start">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={onRefresh}
            className="size-7 text-muted-foreground hover:text-foreground"
            aria-label="Refresh preview"
          >
            <RefreshCcwIcon className="size-3.5" />
          </Button>
        </Hint>

        <Hint
          text={copied ? "Copied URL" : "Copy preview URL"}
          side="bottom"
          align="center"
        >
          <button
            type="button"
            onClick={onCopy}
            disabled={!previewUrl}
            className="flex h-7 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-border/80 bg-background px-2.5 text-left font-mono text-[11px] text-muted-foreground transition-colors hover:border-border hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="truncate">{previewUrl || "No preview URL"}</span>
            {copied ? (
              <CheckIcon className="size-3 shrink-0 text-primary" />
            ) : (
              <CopyIcon className="size-3 shrink-0 opacity-60" />
            )}
          </button>
        </Hint>

        <Hint text="Open in new tab" side="bottom" align="end">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={!previewUrl}
            onClick={() => {
              if (!previewUrl) return;
              window.open(previewUrl, "_blank", "noopener,noreferrer");
            }}
            className="size-7 text-muted-foreground hover:text-foreground"
            aria-label="Open preview in new tab"
          >
            <ExternalLinkIcon className="size-3.5" />
          </Button>
        </Hint>
      </div>

      <iframe
        key={`${previewUrl || "blank"}-${fragmentKey}`}
        title={data?.title || "Sandbox preview"}
        className="w-full flex-1 border-0 bg-white"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        loading="lazy"
        src={previewUrl || "about:blank"}
      />
    </div>
  );
};

export default FragmentWeb;
