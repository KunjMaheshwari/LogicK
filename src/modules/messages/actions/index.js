"use server";

import z from "zod";
import { MessageRole, MessageType } from "@prisma/client";
import db from "@/lib/db";
import { inngest } from "@/inngest/client";
import { getCurrentUser } from "@/modules/auth/actions";
import { consumeCredits, refundCredits, UsageLimitError } from "@/lib/usage";
import { MAX_PROMPT_LENGTH } from "@/lib/constants";

const ACTIVE_GENERATION_LOCK_MS = 2 * 60 * 1000; // 2 minutes

const messageContentSchema = z
  .string()
  .trim()
  .min(1, "Message content is required")
  .max(MAX_PROMPT_LENGTH, `Message must be ${MAX_PROMPT_LENGTH} characters or less`);

const projectIdSchema = z.string().trim().min(1, "Project ID is required");

export const createMessages = async (value, projectId) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsedContent = messageContentSchema.safeParse(value);
  if (!parsedContent.success) {
    throw new Error(parsedContent.error.issues[0]?.message || "Message content is required");
  }

  const parsedProjectId = projectIdSchema.safeParse(projectId);
  if (!parsedProjectId.success) {
    throw new Error("Project ID is required");
  }

  const cleanContent = parsedContent.data;
  const cleanProjectId = parsedProjectId.data;

  const project = await db.project.findFirst({
    where: {
      id: cleanProjectId,
      userId: user.id,
    },
    select: {
      id: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { role: true, createdAt: true },
      },
    },
  });

  if (!project) throw new Error("Project not found");

  const latestMessage = project.messages[0];
  if (
    latestMessage?.role === MessageRole.User &&
    Date.now() - new Date(latestMessage.createdAt).getTime() < ACTIVE_GENERATION_LOCK_MS
  ) {
    throw new Error("A generation is already in progress for this project. Please wait for it to finish.");
  }

  try {
    await consumeCredits();
  } catch (error) {
    if (error instanceof UsageLimitError || (typeof error === "object" && error !== null && "remainingPoints" in error)) {
      throw new Error("You have run out of credits. Upgrade your plan or wait for your monthly reset.");
    }
    throw new Error("Unable to verify usage credits right now.");
  }

  let createdMessage = null;
  try {
    createdMessage = await db.message.create({
      data: {
        projectId: cleanProjectId,
        content: cleanContent,
        role: MessageRole.User,
        type: MessageType.RESULT,
      },
    });

    await inngest.send({
      name: "code-agent/run",
      data: {
        value: cleanContent,
        projectId: cleanProjectId,
      },
    });

    return createdMessage;
  } catch (error) {
    // Clean up orphaned message if event dispatch failed, and refund credit
    if (createdMessage?.id) {
      await db.message.delete({ where: { id: createdMessage.id } }).catch(() => {});
    }
    await refundCredits();
    console.error("Failed to create message or trigger workflow:", error);
    throw new Error("Unable to process message right now. Please try again.");
  }
};

export const getMessages = async (projectId) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsedProjectId = projectIdSchema.safeParse(projectId);
  if (!parsedProjectId.success) throw new Error("Project ID is required");

  const project = await db.project.findFirst({
    where: {
      id: parsedProjectId.data,
      userId: user.id,
    },
    select: { id: true },
  });

  if (!project) throw new Error("Project not found or unauthorized");

  return db.message.findMany({
    where: {
      projectId: parsedProjectId.data,
    },
    orderBy: {
      createdAt: "asc",
    },
    include: {
      fragments: true,
    },
  });
};
