"use server";

import db from "@/lib/db";
import { currentUser } from "@clerk/nextjs/server";

const buildUserData = (user) => {
  const { id, firstName, lastName, imageUrl, emailAddresses } = user;
  const fullName =
    firstName && lastName
      ? `${firstName} ${lastName}`
      : firstName || lastName || null;
  const primaryEmail =
    emailAddresses?.find((e) => e.id === user.primaryEmailAddressId)
      ?.emailAddress ||
    emailAddresses?.[0]?.emailAddress ||
    `${id}@clerk.local`;

  return {
    clerkId: id,
    name: fullName,
    image: imageUrl || null,
    email: primaryEmail,
  };
};

export const onBoardUser = async () => {
  try {
    const user = await currentUser();

    if (!user) {
      return {
        success: false,
        error: "No authenticated user found",
      };
    }

    const userData = buildUserData(user);

    const dbUser = await db.user.upsert({
      where: {
        clerkId: userData.clerkId,
      },
      update: {
        name: userData.name,
        image: userData.image,
        email: userData.email,
      },
      create: userData,
    });

    return {
      success: true,
      user: dbUser,
      message: "User onboarded successfully",
    };
  } catch (error) {
    console.error("Error onboarding user:", error);
    return {
      success: false,
      error: "Failed to onboard user",
    };
  }
};

export const getCurrentUser = async () => {
  try {
    const user = await currentUser();

    if (!user) {
      return null;
    }

    const existingUser = await db.user.findUnique({
      where: {
        clerkId: user.id,
      },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        clerkId: true,
      },
    });

    if (existingUser) {
      return existingUser;
    }

    // Auto-onboard authenticated Clerk users who bypassed the root layout
    const userData = buildUserData(user);
    return await db.user.upsert({
      where: { clerkId: userData.clerkId },
      update: {
        name: userData.name,
        image: userData.image,
        email: userData.email,
      },
      create: userData,
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        clerkId: true,
      },
    });
  } catch (error) {
    console.error("Error fetching current user:", error);
    return null;
  }
};
