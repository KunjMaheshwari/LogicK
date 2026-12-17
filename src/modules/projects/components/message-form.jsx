"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import TextAreaAutosize from "react-textarea-autosize";
import { ArrowUpIcon } from "lucide-react";
import { toast } from "sonner";
import z from "zod";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { MAX_PROMPT_LENGTH } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Form, FormField } from "@/components/ui/form";
import { useCreateMessages } from "@/modules/messages/hooks/message";
import { Usage } from "@/modules/usage/components/usage";

const formSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Enter a message to continue")
    .max(MAX_PROMPT_LENGTH, `Message must be ${MAX_PROMPT_LENGTH} characters or less`),
});

const MessageForm = ({ projectId, isGenerating = false }) => {
  const [isFocused, setIsFocused] = useState(false);
  const { mutateAsync, isPending } = useCreateMessages(projectId);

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

  const onSubmit = async (values) => {
    try {
      await mutateAsync(values.content);
      form.reset();
    } catch (error) {
      toast.error(error?.message || "Failed to send message");
    }
  };

  const isDisabled = isPending || isGenerating;
  const isButtonDisabled = isDisabled || !contentValue.trim();

  return (
    <Form {...form}>
      <Usage />
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn(
          "relative rounded-b-xl border border-border bg-card px-3 pb-2.5 pt-2 transition-all",
          isFocused && "border-primary/50 ring-2 ring-primary/15"
        )}
      >
        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <TextAreaAutosize
              {...field}
              disabled={isDisabled}
              placeholder={
                isGenerating
                  ? "Waiting for LogicK to finish..."
                  : "Describe a change or new feature..."
              }
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              minRows={2}
              maxRows={6}
              className={cn(
                "w-full resize-none border-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 outline-none",
                isDisabled && "opacity-60"
              )}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (!isButtonDisabled) {
                    form.handleSubmit(onSubmit)(e);
                  }
                }
              }}
            />
          )}
        />

        <div className="mt-2 flex items-center justify-between pt-1">
          <div className="text-[11px] text-muted-foreground">
            <kbd className="inline-flex h-5 select-none items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              &#8984;Enter
            </kbd>{" "}
            to send
          </div>
          <Button
            size="icon"
            className="size-7 rounded-lg"
            disabled={isButtonDisabled}
            type="submit"
            aria-label="Send message"
          >
            {isPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <ArrowUpIcon className="size-3.5" />
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default MessageForm;
