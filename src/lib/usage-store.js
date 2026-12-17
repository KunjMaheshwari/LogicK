export const FREE_POINTS = 10;
export const PRO_POINTS = 100;
export const DURATION = 30 * 24 * 60 * 60; // 30 days in seconds
export const GENERATION_COST = 1;

export class UsageLimitError extends Error {
  constructor({
    remainingPoints = 0,
    consumedPoints = 0,
    msBeforeNext = DURATION * 1000,
  }) {
    super(
      "You have run out of credits. Upgrade your plan or wait for your monthly reset."
    );
    this.name = "UsageLimitError";
    this.remainingPoints = remainingPoints;
    this.consumedPoints = consumedPoints;
    this.msBeforeNext = msBeforeNext;
  }
}

/**
 * Atomically consumes credits in PostgreSQL using INSERT ... ON CONFLICT DO UPDATE ... WHERE.
 * Prevents both P2002 first-request races and lost-update races under concurrent requests.
 */
export async function consumeUserCredits(
  client,
  userId,
  maxPoints,
  cost = GENERATION_COST,
  durationSeconds = DURATION
) {
  const now = new Date();
  const newExpire = new Date(now.getTime() + durationSeconds * 1000);

  const rows = await client.$queryRaw`
    INSERT INTO "Usage" ("key", "points", "expire")
    VALUES (${userId}, ${cost}, ${newExpire})
    ON CONFLICT ("key") DO UPDATE
    SET
      "points" = CASE
        WHEN "Usage"."expire" IS NULL OR "Usage"."expire" <= ${now} THEN ${cost}
        ELSE "Usage"."points" + ${cost}
      END,
      "expire" = CASE
        WHEN "Usage"."expire" IS NULL OR "Usage"."expire" <= ${now} THEN ${newExpire}
        ELSE "Usage"."expire"
      END
    WHERE
      "Usage"."expire" IS NULL
      OR "Usage"."expire" <= ${now}
      OR "Usage"."points" + ${cost} <= ${maxPoints}
    RETURNING "points", "expire"
  `;

  if (!Array.isArray(rows) || rows.length === 0) {
    const current = await client.usage.findUnique({ where: { key: userId } });
    const msBeforeNext = current?.expire
      ? Math.max(new Date(current.expire).getTime() - now.getTime(), 0)
      : durationSeconds * 1000;
    throw new UsageLimitError({
      remainingPoints: 0,
      consumedPoints: current?.points ?? maxPoints,
      msBeforeNext,
    });
  }

  const record = rows[0];
  const consumedPoints = Number(record.points);
  const remainingPoints = Math.max(0, maxPoints - consumedPoints);
  const msBeforeNext = record.expire
    ? Math.max(new Date(record.expire).getTime() - now.getTime(), 0)
    : durationSeconds * 1000;

  return {
    consumedPoints,
    remainingPoints,
    msBeforeNext,
  };
}

/**
 * Atomically refunds a credit (floored at 0) when a downstream step fails.
 */
export async function refundUserCredits(client, userId, cost = GENERATION_COST) {
  const now = new Date();
  const rows = await client.$queryRaw`
    UPDATE "Usage"
    SET "points" = GREATEST(0, "points" - ${cost})
    WHERE "key" = ${userId} AND ("expire" IS NULL OR "expire" > ${now})
    RETURNING "points", "expire"
  `;

  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function getUserUsageStatus(
  client,
  userId,
  maxPoints,
  durationSeconds = DURATION
) {
  const now = new Date();
  const record = await client.usage.findUnique({
    where: { key: userId },
  });

  if (!record || (record.expire && new Date(record.expire) <= now)) {
    return null;
  }

  const consumedPoints = Number(record.points);
  const remainingPoints = Math.max(0, maxPoints - consumedPoints);
  const msBeforeNext = record.expire
    ? Math.max(new Date(record.expire).getTime() - now.getTime(), 0)
    : durationSeconds * 1000;

  return {
    consumedPoints,
    remainingPoints,
    msBeforeNext,
  };
}
