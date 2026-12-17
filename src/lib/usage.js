import { auth } from "@clerk/nextjs/server";
import db from "./db";
import {
  DURATION,
  FREE_POINTS,
  GENERATION_COST,
  PRO_POINTS,
  UsageLimitError,
  consumeUserCredits,
  getUserUsageStatus,
  refundUserCredits,
} from "./usage-store";

export {
  DURATION,
  FREE_POINTS,
  GENERATION_COST,
  PRO_POINTS,
  UsageLimitError,
  consumeUserCredits,
  getUserUsageStatus,
  refundUserCredits,
};

export async function consumeCredits() {
  const authContext = await auth();
  const { userId, has } = authContext;

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const hasProAccess = Boolean(has?.({ plan: "pro" }));
  const maxPoints = hasProAccess ? PRO_POINTS : FREE_POINTS;

  return consumeUserCredits(db, userId, maxPoints, GENERATION_COST, DURATION);
}

export async function refundCredits() {
  try {
    const authContext = await auth();
    const { userId } = authContext;
    if (!userId) return null;

    return await refundUserCredits(db, userId, GENERATION_COST);
  } catch (error) {
    console.warn(
      "Unable to refund usage credit:",
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}

export async function getUsageStatus(authContext) {
  const resolvedAuth = authContext ?? (await auth());
  const { userId, has } = resolvedAuth;

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const hasProAccess = Boolean(has?.({ plan: "pro" }));
  const maxPoints = hasProAccess ? PRO_POINTS : FREE_POINTS;

  try {
    return await getUserUsageStatus(db, userId, maxPoints, DURATION);
  } catch (error) {
    console.error("Error getting usage:", error);
    return null;
  }
}
