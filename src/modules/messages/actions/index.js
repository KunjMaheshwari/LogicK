"use server";

import z from "zod";
import { MessageRole, MessageType } from "@prisma/client";
import db from "@/lib/db";
import { inngest } from "@/inngest/client";
import { getCurrentUser } from "@/modules/auth/actions";
import { consumeCredits, refundCredits } from "@/lib/usage";
import { MAX_PROMPT_LENGTH } from "@/lib/constants";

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
    select: { id: true },
  });

  if (!project) throw new Error("Project not found");

  try {
    await consumeCredits();
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "remainingPoints" in error
    ) {
      throw new Error("You have run out of credits. Upgrade your plan or wait for your monthly reset.");
    }
    throw new Error("Unable to verify usage credits right now.");
  }

  try {
    const newMessage = await db.message.create({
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

    return newMessage;
  } catch (error) {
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
