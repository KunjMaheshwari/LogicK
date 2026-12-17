"use client";

import { useEffect, useRef } from "react";
import { AlertCircleIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMessages,
  prefetchMessages,
} from "@/modules/messages/hooks/message";
import { MESSAGE_ROLE } from "@/lib/constants";
import { Spinner } from "@/components/ui/spinner";
import MessageCard from "./message-card";
import MessageForm from "./message-form";
import MessageLoading from "./message-loader";

const MessageContainer = ({ projectId, activeFragment, setActiveFragment }) => {
  const queryClient = useQueryClient();
  const bottomRef = useRef(null);
  const lastAssistantMessageIdRef = useRef(null);

  const {
    data: messages,
    isPending,
    isError,
    error,
  } = useGetMessages(projectId);

  useEffect(() => {
    if (projectId) {
      prefetchMessages(queryClient, projectId);
    }
  }, [projectId, queryClient]);

  useEffect(() => {
    const lastAssistantMessage = messages?.findLast(
      (message) => message.role === MESSAGE_ROLE.ASSISTANT
    );

    if (
      lastAssistantMessage?.fragments &&
      lastAssistantMessage.id !== lastAssistantMessageIdRef.current
    ) {
      setActiveFragment(lastAssistantMessage.fragments);
      lastAssistantMessageIdRef.current = lastAssistantMessage.id;
    }
  }, [messages, setActiveFragment]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length]);

  if (isPending) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="size-5 text-primary" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <AlertCircleIcon className="size-5 text-destructive" />
        <p className="text-sm font-medium text-foreground">
          Unable to load conversation
        </p>
        <p className="text-xs text-muted-foreground">
          {error?.message || "Please refresh and try again."}
        </p>
      </div>
    );
  }

  const hasMessages = Array.isArray(messages) && messages.length > 0;
  const lastMessage = hasMessages ? messages[messages.length - 1] : null;
  const isLastMessageUser = lastMessage?.role === MESSAGE_ROLE.USER;

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-4">
        {!hasMessages ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Describe a change or feature to start building.
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => (
              <MessageCard
                key={message.id}
                content={message.content}
                role={message.role}
                fragment={message.fragments}
                createdAt={message.createdAt}
                isActiveFragment={
                  Boolean(activeFragment?.id) &&
                  activeFragment?.id === message.fragments?.id
                }
                onFragmentClick={() => setActiveFragment(message.fragments)}
                type={message.type}
              />
            ))}
            {isLastMessageUser && <MessageLoading />}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="relative border-t border-border/60 bg-background p-3">
        <MessageForm projectId={projectId} isGenerating={isLastMessageUser} />
      </div>
    </div>
  );
};

export default MessageContainer;
