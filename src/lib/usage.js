import { RateLimiterPrisma } from "rate-limiter-flexible";
import { auth } from "@clerk/nextjs/server";
import db from "./db";

export const FREE_POINTS = 10;
export const PRO_POINTS = 100;
export const DURATION = 30 * 24 * 60 * 60; // 30 days in seconds
export const GENERATION_COST = 1;

export async function getUsageTracker(authContext) {
  const { has } = authContext ?? (await auth());
  const hasProAccess = Boolean(has?.({ plan: "pro" }));

  return new RateLimiterPrisma({
    storeClient: db,
    tableName: "Usage",
    points: hasProAccess ? PRO_POINTS : FREE_POINTS,
    duration: DURATION,
  });
}

export async function consumeCredits() {
  const authContext = await auth();
  const { userId } = authContext;

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const usageTracker = await getUsageTracker(authContext);
  return usageTracker.consume(userId, GENERATION_COST);
}

export async function refundCredits() {
  try {
    const authContext = await auth();
    const { userId } = authContext;
    if (!userId) return null;

    const usageTracker = await getUsageTracker(authContext);
    return await usageTracker.reward(userId, GENERATION_COST);
  } catch (error) {
    console.warn("Unable to refund usage credit:", error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function getUsageStatus(authContext) {
  const resolvedAuth = authContext ?? (await auth());
  const { userId } = resolvedAuth;

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const usageTracker = await getUsageTracker(resolvedAuth);

  try {
    const result = await usageTracker.get(userId);
    return result || null;
  } catch (error) {
    console.error("Error getting usage:", error);
    return null;
  }
}
