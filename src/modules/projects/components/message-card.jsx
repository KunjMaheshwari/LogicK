"use client";

import Image from "next/image";
import { format } from "date-fns";
import { AlertTriangleIcon, ChevronRightIcon, Code2Icon } from "lucide-react";
import { Response } from "@/components/ai-elements/response";
import { cn } from "@/lib/utils";
import { MESSAGE_ROLE, MESSAGE_TYPE } from "@/lib/constants";

const FragmentCard = ({ fragment, isActiveFragment, onFragmentClick }) => {
  const fileCount =
    fragment?.files && typeof fragment.files === "object"
      ? Object.keys(fragment.files).length
      : 0;

  return (
    <button
      type="button"
      onClick={() => onFragmentClick(fragment)}
      className={cn(
        "group flex w-full max-w-xs items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-all",
        isActiveFragment
          ? "border-primary/60 bg-primary/10 text-foreground"
          : "border-border bg-card text-foreground hover:border-foreground/25 hover:bg-accent/50"
      )}
    >
      <div
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md border",
          isActiveFragment
            ? "border-primary/40 bg-primary text-primary-foreground"
            : "border-border bg-muted text-muted-foreground"
        )}
      >
        <Code2Icon className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-medium text-foreground">
          {fragment.title || "Generated App"}
        </div>
        <div className="text-[11px] text-muted-foreground">
          {fileCount > 0 ? `${fileCount} files · Preview` : "Open preview"}
        </div>
      </div>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
};

const UserMessage = ({ content }) => {
  return (
    <div className="flex justify-end pl-8">
      <div className="max-w-[85%] break-words rounded-xl border border-border/70 bg-muted/80 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
        {content}
      </div>
    </div>
  );
};

const AssistantMessage = ({
  content,
  fragment,
  createdAt,
  isActiveFragment,
  onFragmentClick,
  type,
}) => {
  const isError = type === MESSAGE_TYPE.ERROR;

  return (
    <div className="group flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card">
          <Image
            alt="LogicK"
            src="/LogicKLogo.svg"
            height={14}
            width={14}
            className="invert dark:invert-0"
          />
        </div>
        <span className="text-xs font-medium text-foreground">LogicK</span>
        {createdAt && (
          <span className="text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {format(new Date(createdAt), "HH:mm · MMM d")}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 pl-8">
        {isError ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
            <span>{content}</span>
          </div>
        ) : (
          <div className="text-sm leading-relaxed text-foreground/90">
            <Response>{content}</Response>
          </div>
        )}

        {fragment && !isError && (
          <FragmentCard
            fragment={fragment}
            isActiveFragment={isActiveFragment}
            onFragmentClick={onFragmentClick}
          />
        )}
      </div>
    </div>
  );
};

const MessageCard = ({
  content,
  role,
  fragment,
  createdAt,
  isActiveFragment,
  onFragmentClick,
  type,
}) => {
  if (role === MESSAGE_ROLE.ASSISTANT) {
    return (
      <AssistantMessage
        content={content}
        fragment={fragment}
        createdAt={createdAt}
        isActiveFragment={isActiveFragment}
        onFragmentClick={onFragmentClick}
        type={type}
      />
    );
  }

  return <UserMessage content={content} />;
};

export default MessageCard;
