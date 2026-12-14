// Login throttling, stored in Postgres so it holds across serverless instances.
// Per client: 5 wrong passwords within 15 minutes lock that client for 15 minutes.
// Globally: 100 wrong passwords within an hour lock the login for an hour (stops distributed guessing).
import { eq, sql } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { loginAttempts } from "@/lib/db/schema";

const MIN = 60_000;
export const RULES = {
  client: { max: 5, windowMs: 15 * MIN, lockMs: 15 * MIN },
  global: { max: 100, windowMs: 60 * MIN, lockMs: 60 * MIN },
} as const;
const GLOBAL_KEY = "global";

/** Stable, non-reversible key for the caller (the raw IP is never stored). */
export async function clientKey(headers: Headers): Promise<string> {
  const ip =
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`bdays27-login:${ip}`),
  );
  return "ip:" + Buffer.from(digest).toString("hex").slice(0, 32);
}

/** ISO time until which login is locked for this client (or globally), else null. */
export async function lockedUntil(
  key: string,
  now = new Date(),
  db: DB = defaultDb,
): Promise<string | null> {
  const rows = await db
    .select()
    .from(loginAttempts)
    .where(sql`${loginAttempts.key} in (${key}, ${GLOBAL_KEY})`);
  const nowIso = now.toISOString();
  const active = rows
    .map((r) => r.lockedUntil)
    .filter((t): t is string => !!t && t > nowIso);
  return active.length ? active.sort().at(-1)! : null;
}

async function bump(
  key: string,
  rule: { max: number; windowMs: number; lockMs: number },
  now: Date,
  db: DB,
) {
  const nowIso = now.toISOString();
  const windowFloor = new Date(now.getTime() - rule.windowMs).toISOString();
  const [row] = await db
    .insert(loginAttempts)
    .values({ key, failures: 1, windowStartedAt: nowIso })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        // A failure outside the window starts a new window.
        failures: sql`case when ${loginAttempts.windowStartedAt} < ${windowFloor} then 1 else ${loginAttempts.failures} + 1 end`,
        windowStartedAt: sql`case when ${loginAttempts.windowStartedAt} < ${windowFloor} then ${nowIso} else ${loginAttempts.windowStartedAt} end`,
      },
    })
    .returning();
  if (row.failures >= rule.max) {
    await db
      .update(loginAttempts)
      .set({
        lockedUntil: new Date(now.getTime() + rule.lockMs).toISOString(),
        failures: 0,
        windowStartedAt: nowIso,
      })
      .where(eq(loginAttempts.key, key));
  }
}

export async function recordFailure(
  key: string,
  now = new Date(),
  db: DB = defaultDb,
) {
  await bump(key, RULES.client, now, db);
  await bump(GLOBAL_KEY, RULES.global, now, db);
}

/** Successful login: forget this client's failures (the global counter is left alone). */
export async function clearFailures(key: string, db: DB = defaultDb) {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}
