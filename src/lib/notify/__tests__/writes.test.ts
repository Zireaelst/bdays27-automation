import { eq } from "drizzle-orm";
import { createTestDb } from "@/lib/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { handleCommand } from "../commands";
import { handleCallback } from "../followup-buttons";

const now = new Date(2027, 0, 20, 12);
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

let db: DB;
const say = async (text: string, at = now) =>
  (await handleCommand(text, { db, now: at })).map((r) => r.text).join("\n");
const touches = async (leadId: number) =>
  await db
    .select()
    .from(s.touchpoints)
    .where(eq(s.touchpoints.leadId, leadId))
    .orderBy(s.touchpoints.id);
const lead = async (id: number) =>
  (await db.select().from(s.leads).where(eq(s.leads.id, id)).limit(1))[0]!;
const addLead = async (name: string) =>
  (await db.insert(s.leads).values({ kind: "sponsor", name }).returning())[0]
    .id;

let kite: number;
let nebula: number;
let gazette: number;

beforeEach(async () => {
  db = await createTestDb();
  kite = await addLead("Kite Wallet");
  nebula = await addLead("Nebula Chain Labs");
  gazette = await addLead("Chain Gazette");
  await db
    .insert(s.teamMembers)
    .values([{ name: "Ayşe" }, { name: "Mert Can" }, { name: "Mert Demir" }]);
});

describe("/yazdim and /donus", () => {
  it("marks the second outbound as a follow-up", async () => {
    await say("/yazdim kite mail");
    await say("/yazdim kite wa", minutes(1));
    expect(
      (await touches(kite)).map((t) => [t.channel, t.direction, t.isFollowUp]),
    ).toEqual([
      ["email", "outbound", false],
      ["whatsapp", "outbound", true],
    ]);
    expect((await lead(kite)).stage).toBe("awaiting_reply");
  });

  it("records a reply on the channel last written to", async () => {
    await say("/yazdim kite tg");
    await say("/donus kite", minutes(1));
    expect((await touches(kite)).at(-1)).toMatchObject({
      direction: "inbound",
      channel: "telegram",
    });
    expect((await touches(kite))[0].replyStatus).toBe("replied");
  });

  it("writes nothing for an unknown name", async () => {
    expect(await say("/yazdim yokboyle mail")).toContain("bulunamadı");
    expect(await db.select().from(s.touchpoints)).toEqual([]);
  });
});

describe("/sec", () => {
  it("asks when ambiguous, then applies the chosen option once", async () => {
    const question = await say("/yazdim chain mail");
    expect(question).toContain("1. Nebula Chain Labs");
    expect(question).toContain("2. Chain Gazette");
    expect(await db.select().from(s.touchpoints)).toEqual([]);

    await say("/sec 2", minutes(9));
    expect(await touches(gazette)).toHaveLength(1);
    expect(await touches(nebula)).toHaveLength(0);
    expect(await say("/sec 2", minutes(9))).toContain("Bekleyen bir seçim yok");
    expect(await touches(gazette)).toHaveLength(1);
  });

  it("expires after 10 minutes", async () => {
    await say("/yazdim chain mail");
    expect(await say("/sec 1", minutes(11))).toContain("süresi doldu");
    expect(await db.select().from(s.touchpoints)).toEqual([]);
  });

  it("keeps the question open after an out-of-range number", async () => {
    await say("/yazdim chain mail");
    expect(await say("/sec 5")).toContain("1 ile 2");
    await say("/sec 1");
    expect(await touches(nebula)).toHaveLength(1);
  });

  it("is dropped when another write comes in", async () => {
    await say("/yazdim chain mail");
    await say("/yazdim kite mail");
    expect(await say("/sec 1")).toContain("Bekleyen bir seçim yok");
  });

  it("confirms a typo before writing", async () => {
    expect(await say("/yazdim nebla mail")).toContain(
      "Bunu mu demek istediniz?",
    );
    expect(await touches(nebula)).toHaveLength(0);
    await say("/sec 1");
    expect(await touches(nebula)).toHaveLength(1);
  });
});

describe("/ertele", () => {
  it("moves the follow-up", async () => {
    await say("/yazdim kite mail", new Date(2027, 0, 1));
    await say("/ertele kite 3");
    expect((await lead(kite)).nextFollowUpAt).toBe(
      new Date(2027, 0, 23, 9).toISOString(),
    );
  });
  it("says so when there is nothing to snooze", async () => {
    expect(await say("/ertele kite 3")).toContain("planlı follow-up yok");
  });
});

describe("/gorev and /tamam", () => {
  const allTasks = async () => await db.select().from(s.tasks);

  it("creates a task for the member and completes it by number", async () => {
    await say("/gorev ayse sponsor deck hazırla 2027-02-01");
    const [task] = await allTasks();
    expect(task).toMatchObject({
      title: "sponsor deck hazırla",
      dueDate: "2027-02-01",
      status: "todo",
    });
    expect(await say(`/tamam ${task.id}`)).toContain("tamamlandı");
    expect((await allTasks())[0]).toMatchObject({ status: "done" });
    expect(await say(`/tamam ${task.id}`)).toContain("zaten");
    expect(await say("/tamam 999")).toContain("görev yok");
  });

  it("understands a two-word member name", async () => {
    await say("/gorev mert demir logo iste");
    expect((await allTasks())[0]).toMatchObject({
      title: "logo iste",
      assigneeId: 3,
    });
  });

  it("asks which member when ambiguous", async () => {
    expect(await say("/gorev mert logo iste")).toContain("Görev kime atansın?");
    await say("/sec 1");
    expect((await allTasks())[0]).toMatchObject({
      title: "logo iste",
      assigneeId: 2,
    });
  });

  it("lists members when none matches", async () => {
    expect(await say("/gorev zeynep logo iste")).toContain("Ayşe");
    expect(await allTasks()).toEqual([]);
  });
});

describe("follow-up buttons", () => {
  const keyboard = async () =>
    (await handleCommand("/gecikenler", { db, now }))[1].buttons!.flat();

  beforeEach(async () => {
    await say("/yazdim kite mail", new Date(2027, 0, 1));
  });

  it("offers the four actions within Telegram's 64-byte limit", async () => {
    expect((await keyboard()).map((b) => b.text)).toEqual([
      "Yazdım (e-posta)",
      "Yazdım (WA)",
      "Dönüş geldi",
      "3 gün ertele",
    ]);
    for (const b of await keyboard())
      expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
  });

  it.each([
    [0, "outbound", "email"],
    [1, "outbound", "whatsapp"],
    [2, "inbound", "email"],
  ])("button %i records %s on %s", async (index, direction, channel) => {
    expect(
      (await handleCallback((await keyboard())[index].callback_data, db, now))
        .ok,
    ).toBe(true);
    expect((await touches(kite)).at(-1)).toMatchObject({ direction, channel });
  });

  it("snoozes for three days", async () => {
    await handleCallback((await keyboard())[3].callback_data, db, now);
    expect((await lead(kite)).nextFollowUpAt).toBe(
      new Date(2027, 0, 23, 9).toISOString(),
    );
  });

  it("ignores a second tap and malformed data", async () => {
    const data = (await keyboard())[0].callback_data;
    await handleCallback(data, db, now);
    expect((await handleCallback(data, db, now)).ok).toBe(false);
    expect((await handleCallback("fu:z:1:abc", db, now)).ok).toBe(false);
    expect(await touches(kite)).toHaveLength(2);
  });
});
