"use server";

import z from "zod";
import { inngest } from "@/inngest/client";
import db from "@/lib/db";
import { consumeCredits, refundCredits, UsageLimitError } from "@/lib/usage";
import { MAX_PROJECT_NAME_LENGTH, MAX_PROMPT_LENGTH } from "@/lib/constants";
import { getCurrentUser } from "@/modules/auth/actions";
import { MessageRole, MessageType } from "@prisma/client";
import { generateSlug } from "random-word-slugs";

const promptSchema = z
  .string()
  .trim()
  .min(1, "Project description is required")
  .max(MAX_PROMPT_LENGTH, `Description must be ${MAX_PROMPT_LENGTH} characters or less`);

const projectIdSchema = z.string().trim().min(1, "Project ID is required");

const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Project name is required")
  .max(MAX_PROJECT_NAME_LENGTH, `Project name must be ${MAX_PROJECT_NAME_LENGTH} characters or less`);

export const createProject = async (value) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsed = promptSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid project description");
  }
  const cleanPrompt = parsed.data;

  try {
    await consumeCredits();
  } catch (error) {
    if (error instanceof UsageLimitError || (typeof error === "object" && error !== null && "remainingPoints" in error)) {
      throw new Error("You have run out of credits. Upgrade your plan or wait for your monthly reset.");
    }
    throw new Error("Unable to verify usage credits right now.");
  }

  let createdProject = null;
  try {
    createdProject = await db.project.create({
      data: {
        name: generateSlug(2, { format: "kebab" }),
        userId: user.id,
        messages: {
          create: {
            content: cleanPrompt,
            role: MessageRole.User,
            type: MessageType.RESULT,
          },
        },
      },
    });

    await inngest.send({
      name: "code-agent/run",
      data: {
        value: cleanPrompt,
        projectId: createdProject.id,
      },
    });

    return createdProject;
  } catch (error) {
    // Clean up orphaned project if event dispatch failed, and refund credit
    if (createdProject?.id) {
      await db.project.delete({ where: { id: createdProject.id } }).catch(() => {});
    }
    await refundCredits();
    console.error("Failed to create project or trigger workflow:", error);
    throw new Error("Unable to create project right now. Please try again.");
  }
};

export const getProjects = async () => {
  const user = await getCurrentUser();
  if (!user) return [];

  return db.project.findMany({
    where: {
      userId: user.id,
    },
    orderBy: {
      updatedAt: "desc",
    },
    include: {
      _count: {
        select: { messages: true },
      },
    },
  });
};

export const getProjectById = async (projectId) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsedId = projectIdSchema.safeParse(projectId);
  if (!parsedId.success) throw new Error("Project ID is required");

  const project = await db.project.findFirst({
    where: {
      id: parsedId.data,
      userId: user.id,
    },
  });

  if (!project) throw new Error("Project not found");

  return project;
};

export const renameProject = async (projectId, name) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsedId = projectIdSchema.safeParse(projectId);
  if (!parsedId.success) throw new Error("Project ID is required");

  const parsedName = projectNameSchema.safeParse(name);
  if (!parsedName.success) {
    throw new Error(parsedName.error.issues[0]?.message || "Invalid project name");
  }

  const existing = await db.project.findFirst({
    where: {
      id: parsedId.data,
      userId: user.id,
    },
    select: { id: true },
  });

  if (!existing) throw new Error("Project not found");

  return db.project.update({
    where: { id: existing.id },
    data: { name: parsedName.data },
  });
};

export const deleteProject = async (projectId) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");

  const parsedId = projectIdSchema.safeParse(projectId);
  if (!parsedId.success) throw new Error("Project ID is required");

  const deleted = await db.project.deleteMany({
    where: {
      id: parsedId.data,
      userId: user.id,
    },
  });

  if (deleted.count === 0) {
    throw new Error("Project not found");
  }

  return { deleted: true, id: parsedId.data };
};
