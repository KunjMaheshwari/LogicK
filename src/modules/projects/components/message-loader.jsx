"use client";

import { useState, useEffect } from "react";
import Image from "next/image";

const STATUS_MESSAGES = [
  "Analyzing prompt...",
  "Provisioning sandbox...",
  "Generating components...",
  "Writing application files...",
  "Preparing live preview...",
];

const MessageLoading = () => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % STATUS_MESSAGES.length);
    }, 2400);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card">
          <Image
            src="/LogicKLogo.svg"
            alt="LogicK"
            width={14}
            height={14}
            className="invert dark:invert-0"
          />
        </div>
        <span className="text-xs font-medium text-foreground">LogicK</span>
      </div>

      <div className="flex items-center gap-2 pl-8">
        <span className="size-1.5 animate-pulse rounded-full bg-primary" />
        <span className="text-xs text-muted-foreground">
          {STATUS_MESSAGES[index]}
        </span>
      </div>
    </div>
  );
};

export default MessageLoading;
