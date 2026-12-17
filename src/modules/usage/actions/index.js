"use server";

import { auth } from "@clerk/nextjs/server";
import { DURATION, FREE_POINTS, PRO_POINTS, getUsageStatus } from "@/lib/usage";

export const status = async () => {
  try {
    const authContext = await auth();
    const { userId, has } = authContext;

    if (!userId) {
      throw new Error("Unauthorized");
    }

    const hasProAccess = Boolean(has?.({ plan: "pro" }));
    const maxPoints = hasProAccess ? PRO_POINTS : FREE_POINTS;
    const result = await getUsageStatus(authContext);

    if (!result) {
      return {
        remainingPoints: maxPoints,
        msBeforeNext: DURATION * 1000,
        consumedPoints: 0,
        isFirstRequest: true,
        maxPoints,
        hasProAccess,
      };
    }

    const remainingPoints =
      result.remainingPoints ?? Math.max(0, maxPoints - (result.consumedPoints || 0));

    return {
      remainingPoints,
      msBeforeNext: result.msBeforeNext || DURATION * 1000,
      consumedPoints: result.consumedPoints || 0,
      isFirstRequest: false,
      maxPoints,
      hasProAccess,
    };
  } catch (error) {
    console.error("Error in status action:", error);
    throw error;
  }
};
