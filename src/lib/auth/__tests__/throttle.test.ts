import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";
import {
  clearFailures,
  clientKey,
  lockedUntil,
  recordFailure,
  RULES,
} from "../throttle";

let db: DB;
beforeEach(async () => {
  db = await createTestDb();
});

const T0 = new Date("2027-01-01T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;

describe("login throttle", () => {
  it("locks a client after 5 failures for 15 minutes", async () => {
    for (let i = 0; i < 4; i++) await recordFailure("a", at(i * MIN), db);
    expect(await lockedUntil("a", at(4 * MIN), db)).toBeNull();
    await recordFailure("a", at(4 * MIN), db);
    expect(await lockedUntil("a", at(5 * MIN), db)).toBe(
      at(4 * MIN + RULES.client.lockMs).toISOString(),
    );
    expect(await lockedUntil("b", at(5 * MIN), db)).toBeNull();
    expect(
      await lockedUntil("a", at(4 * MIN + RULES.client.lockMs + 1), db),
    ).toBeNull();
  });

  it("starts a new window when failures are spread out", async () => {
    for (let i = 0; i < 10; i++) await recordFailure("a", at(i * 16 * MIN), db);
    expect(await lockedUntil("a", at(10 * 16 * MIN), db)).toBeNull();
  });

  it("clears a client's failures on success", async () => {
    for (let i = 0; i < 4; i++) await recordFailure("a", at(i), db);
    await clearFailures("a", db);
    await recordFailure("a", at(10), db);
    expect(await lockedUntil("a", at(11), db)).toBeNull();
  });

  it("locks everyone after 100 failures in an hour from many clients", async () => {
    for (let i = 0; i < 100; i++)
      await recordFailure(`c${i}`, at(i * 1000), db);
    expect(await lockedUntil("someone-new", at(101 * 1000), db)).not.toBeNull();
  });

  it("derives a hashed key from the forwarded IP", async () => {
    const k1 = await clientKey(
      new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }),
    );
    const k2 = await clientKey(new Headers({ "x-forwarded-for": "1.2.3.4" }));
    expect(k1).toBe(k2);
    expect(k1).not.toContain("1.2.3.4");
  });
});
