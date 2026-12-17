import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, MessageRole, MessageType } from "@prisma/client";
import {
  consumeUserCredits,
  getUserUsageStatus,
  refundUserCredits,
  UsageLimitError,
} from "../src/lib/usage-store.js";

const TEST_DB_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5431/postgres?schema=public";

const prisma = new PrismaClient({
  datasources: { db: { url: TEST_DB_URL } },
});

let dbAvailable = false;

test.before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbAvailable = true;
  } catch {
    dbAvailable = false;
  }
});

test.after(async () => {
  await prisma.$disconnect();
});

test("atomic concurrent credit consumption prevents P2002 and over-spending", async (t) => {
  if (!dbAvailable) {
    t.skip("PostgreSQL is not reachable at DATABASE_URL");
    return;
  }

  const userKey = `test-user-${randomUUID()}`;
  const maxPoints = 5;

  try {
    // 1. Fire 5 simultaneous first-time requests (tests ON CONFLICT race on cold key)
    const firstWave = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        consumeUserCredits(prisma, userKey, maxPoints, 1, 3600)
      )
    );
    const firstSucceeded = firstWave.filter((r) => r.status === "fulfilled");
    assert.equal(firstSucceeded.length, 5, "All 5 initial requests within limit must succeed");

    // 2. Refund 2 credits so exactly 2 remain (3/5 consumed)
    await refundUserCredits(prisma, userKey, 2);
    const midStatus = await getUserUsageStatus(prisma, userKey, maxPoints, 3600);
    assert.equal(midStatus?.consumedPoints, 3);
    assert.equal(midStatus?.remainingPoints, 2);

    // 3. Fire 5 simultaneous requests when only 2 credits remain
    const secondWave = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        consumeUserCredits(prisma, userKey, maxPoints, 1, 3600)
      )
    );
    const succeeded = secondWave.filter((r) => r.status === "fulfilled");
    const rejected = secondWave.filter((r) => r.status === "rejected");

    assert.equal(succeeded.length, 2, "Exactly 2 concurrent requests should succeed");
    assert.equal(rejected.length, 3, "Exactly 3 concurrent requests should hit UsageLimitError");
    for (const r of rejected) {
      assert.ok(r.reason instanceof UsageLimitError);
      assert.equal(r.reason.remainingPoints, 0);
    }

    const finalStatus = await getUserUsageStatus(prisma, userKey, maxPoints, 3600);
    assert.equal(finalStatus?.consumedPoints, 5);
    assert.equal(finalStatus?.remainingPoints, 0);

    // 4. Refund more than consumed floors cleanly at 0
    await refundUserCredits(prisma, userKey, 20);
    const refundedStatus = await getUserUsageStatus(prisma, userKey, maxPoints, 3600);
    assert.equal(refundedStatus?.consumedPoints, 0);
    assert.equal(refundedStatus?.remainingPoints, 5);
  } finally {
    await prisma.usage.deleteMany({ where: { key: userKey } });
  }
});

test("database enforces user-scoped project isolation and cascading fragment deletes", async (t) => {
  if (!dbAvailable) {
    t.skip("PostgreSQL is not reachable at DATABASE_URL");
    return;
  }

  const suffix = randomUUID().slice(0, 8);
  const userA = await prisma.user.create({
    data: {
      clerkId: `clerk-a-${suffix}`,
      email: `a-${suffix}@example.com`,
      name: "User A",
    },
  });
  const userB = await prisma.user.create({
    data: {
      clerkId: `clerk-b-${suffix}`,
      email: `b-${suffix}@example.com`,
      name: "User B",
    },
  });

  try {
    const projectA = await prisma.project.create({
      data: {
        name: `proj-a-${suffix}`,
        userId: userA.id,
        messages: {
          create: [
            {
              content: "Build a dashboard",
              role: MessageRole.User,
              type: MessageType.RESULT,
            },
            {
              content: "Created dashboard",
              role: MessageRole.ASSISTANT,
              type: MessageType.RESULT,
              fragments: {
                create: {
                  sandboxUrl: "https://3000-test.e2b.app/",
                  title: "Admin Dashboard",
                  files: { "src/app/page.tsx": "export default function Page() { return null; }" },
                },
              },
            },
          ],
        },
      },
      include: { messages: { include: { fragments: true } } },
    });

    // Cross-user lookup returns null
    const crossRead = await prisma.project.findFirst({
      where: { id: projectA.id, userId: userB.id },
    });
    assert.equal(crossRead, null);

    // Cross-user delete affects 0 rows
    const crossDelete = await prisma.project.deleteMany({
      where: { id: projectA.id, userId: userB.id },
    });
    assert.equal(crossDelete.count, 0);

    // Owner delete cascades to messages and fragments
    const ownerDelete = await prisma.project.deleteMany({
      where: { id: projectA.id, userId: userA.id },
    });
    assert.equal(ownerDelete.count, 1);

    const remainingMessages = await prisma.message.count({
      where: { projectId: projectA.id },
    });
    assert.equal(remainingMessages, 0);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
  }
});
