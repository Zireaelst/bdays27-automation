// Every Server Action must reject a caller without a session: the proxy alone is not enough.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";

const testDb = vi.hoisted(() => ({ current: undefined as unknown as DB }));
vi.mock("@/lib/db", async (orig) => ({
  ...(await orig<typeof import("@/lib/db")>()),
  db: new Proxy({} as DB, {
    get(_target, prop) {
      const value = Reflect.get(testDb.current, prop, testDb.current);
      return typeof value === "function" ? value.bind(testDb.current) : value;
    },
  }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import * as deliverables from "@/app/deliverables/actions";
import * as followups from "@/app/followups/actions";
import * as imports from "@/app/import/actions";
import * as lead from "@/app/leads/[id]/actions";
import * as leads from "@/app/leads/actions";
import * as logistics from "@/app/logistics/actions";
import * as program from "@/app/program/actions";
import * as meetings from "@/app/meetings/actions";
import * as pipeline from "@/app/pipeline/[kind]/actions";
import * as settings from "@/app/settings/actions";
import * as reset from "@/app/settings/reset/actions";
import * as packages from "@/app/sponsorships/packages/actions";
import * as tasks from "@/app/tasks/actions";
import * as team from "@/app/team/actions";
import * as templates from "@/app/templates/actions";
import * as today from "@/app/today/actions";
import { db } from "@/lib/db";
import { activityLog } from "@/lib/db/schema";

const modules = {
  "deliverables/actions.ts": deliverables,
  "followups/actions.ts": followups,
  "import/actions.ts": imports,
  "leads/[id]/actions.ts": lead,
  "leads/actions.ts": leads,
  "logistics/actions.ts": logistics,
  "program/actions.ts": program,
  "meetings/actions.ts": meetings,
  "pipeline/[kind]/actions.ts": pipeline,
  "settings/actions.ts": settings,
  "settings/reset/actions.ts": reset,
  "sponsorships/packages/actions.ts": packages,
  "tasks/actions.ts": tasks,
  "team/actions.ts": team,
  "templates/actions.ts": templates,
  "today/actions.ts": today,
};

beforeAll(async () => {
  testDb.current = await createTestDb();
  vi.stubEnv("APP_PASSWORD", "secret");
  vi.stubEnv("SESSION_SECRET", "key");
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe("server actions without a session", () => {
  it("covers every actions.ts under src/app", () => {
    const root = path.resolve("src/app");
    const found = (
      fs.readdirSync(root, { recursive: true }) as string[]
    ).filter((f) => path.basename(f) === "actions.ts");
    expect(found.sort()).toEqual(Object.keys(modules).sort());
  });

  const actions = Object.entries(modules).flatMap(([file, mod]) =>
    Object.entries(mod).map(
      ([name, fn]) =>
        [
          `${file} ${name}`,
          fn as (...args: unknown[]) => Promise<unknown>,
        ] as const,
    ),
  );

  it.each(actions)("%s is rejected and writes nothing", async (_, action) => {
    await expect(
      action(new FormData(), new FormData(), new FormData()),
    ).rejects.toThrow("Oturum");
    expect(await db.select().from(activityLog)).toEqual([]);
  });
});
