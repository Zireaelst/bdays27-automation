import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { handleCommand } from "../commands";
import { handleCallback } from "../followup-buttons";

const now = new Date(2027, 0, 20, 12);
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

let db: DB;
const say = (text: string, at = now) =>
  handleCommand(text, { db, now: at })
    .map((r) => r.text)
    .join("\n");
const touches = (leadId: number) => db.select().from(s.touchpoints).where(eq(s.touchpoints.leadId, leadId)).all();
const lead = (id: number) => db.select().from(s.leads).where(eq(s.leads.id, id)).get()!;
const addLead = (name: string) => db.insert(s.leads).values({ kind: "sponsor", name }).returning().get().id;

let kite: number;
let nebula: number;
let gazette: number;

beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
  kite = addLead("Kite Wallet");
  nebula = addLead("Nebula Chain Labs");
  gazette = addLead("Chain Gazette");
  db.insert(s.teamMembers).values([{ name: "Ayşe" }, { name: "Mert Can" }, { name: "Mert Demir" }]).run();
});

describe("/yazdim and /donus", () => {
  it("marks the second outbound as a follow-up", () => {
    say("/yazdim kite mail");
    say("/yazdim kite wa", minutes(1));
    expect(touches(kite).map((t) => [t.channel, t.direction, t.isFollowUp])).toEqual([
      ["email", "outbound", false],
      ["whatsapp", "outbound", true],
    ]);
    expect(lead(kite).stage).toBe("awaiting_reply");
  });

  it("records a reply on the channel last written to", () => {
    say("/yazdim kite tg");
    say("/donus kite", minutes(1));
    expect(touches(kite).at(-1)).toMatchObject({ direction: "inbound", channel: "telegram" });
    expect(touches(kite)[0].replyStatus).toBe("replied");
  });

  it("writes nothing for an unknown name", () => {
    expect(say("/yazdim yokboyle mail")).toContain("bulunamadı");
    expect(db.select().from(s.touchpoints).all()).toEqual([]);
  });
});

describe("/sec", () => {
  it("asks when ambiguous, then applies the chosen option once", () => {
    const question = say("/yazdim chain mail");
    expect(question).toContain("1. Nebula Chain Labs");
    expect(question).toContain("2. Chain Gazette");
    expect(db.select().from(s.touchpoints).all()).toEqual([]);

    say("/sec 2", minutes(9));
    expect(touches(gazette)).toHaveLength(1);
    expect(touches(nebula)).toHaveLength(0);
    expect(say("/sec 2", minutes(9))).toContain("Bekleyen bir seçim yok");
    expect(touches(gazette)).toHaveLength(1);
  });

  it("expires after 10 minutes", () => {
    say("/yazdim chain mail");
    expect(say("/sec 1", minutes(11))).toContain("süresi doldu");
    expect(db.select().from(s.touchpoints).all()).toEqual([]);
  });

  it("keeps the question open after an out-of-range number", () => {
    say("/yazdim chain mail");
    expect(say("/sec 5")).toContain("1 ile 2");
    say("/sec 1");
    expect(touches(nebula)).toHaveLength(1);
  });

  it("is dropped when another write comes in", () => {
    say("/yazdim chain mail");
    say("/yazdim kite mail");
    expect(say("/sec 1")).toContain("Bekleyen bir seçim yok");
  });

  it("confirms a typo before writing", () => {
    expect(say("/yazdim nebla mail")).toContain("Bunu mu demek istediniz?");
    expect(touches(nebula)).toHaveLength(0);
    say("/sec 1");
    expect(touches(nebula)).toHaveLength(1);
  });
});

describe("/ertele", () => {
  it("moves the follow-up", () => {
    say("/yazdim kite mail", new Date(2027, 0, 1));
    say("/ertele kite 3");
    expect(lead(kite).nextFollowUpAt).toBe(new Date(2027, 0, 23, 9).toISOString());
  });
  it("says so when there is nothing to snooze", () => {
    expect(say("/ertele kite 3")).toContain("planlı follow-up yok");
  });
});

describe("/gorev and /tamam", () => {
  const allTasks = () => db.select().from(s.tasks).all();

  it("creates a task for the member and completes it by number", () => {
    say("/gorev ayse sponsor deck hazırla 2027-02-01");
    const [task] = allTasks();
    expect(task).toMatchObject({ title: "sponsor deck hazırla", dueDate: "2027-02-01", status: "todo" });
    expect(say(`/tamam ${task.id}`)).toContain("tamamlandı");
    expect(allTasks()[0]).toMatchObject({ status: "done" });
    expect(say(`/tamam ${task.id}`)).toContain("zaten");
    expect(say("/tamam 999")).toContain("görev yok");
  });

  it("understands a two-word member name", () => {
    say("/gorev mert demir logo iste");
    expect(allTasks()[0]).toMatchObject({ title: "logo iste", assigneeId: 3 });
  });

  it("asks which member when ambiguous", () => {
    expect(say("/gorev mert logo iste")).toContain("Görev kime atansın?");
    say("/sec 1");
    expect(allTasks()[0]).toMatchObject({ title: "logo iste", assigneeId: 2 });
  });

  it("lists members when none matches", () => {
    expect(say("/gorev zeynep logo iste")).toContain("Ayşe");
    expect(allTasks()).toEqual([]);
  });
});

describe("follow-up buttons", () => {
  const keyboard = () => handleCommand("/gecikenler", { db, now })[1].buttons!.flat();

  beforeEach(() => {
    say("/yazdim kite mail", new Date(2027, 0, 1));
  });

  it("offers the four actions within Telegram's 64-byte limit", () => {
    expect(keyboard().map((b) => b.text)).toEqual(["Yazdım (e-posta)", "Yazdım (WA)", "Dönüş geldi", "3 gün ertele"]);
    for (const b of keyboard()) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
  });

  it.each([
    [0, "outbound", "email"],
    [1, "outbound", "whatsapp"],
    [2, "inbound", "email"],
  ])("button %i records %s on %s", (index, direction, channel) => {
    expect(handleCallback(keyboard()[index].callback_data, db, now).ok).toBe(true);
    expect(touches(kite).at(-1)).toMatchObject({ direction, channel });
  });

  it("snoozes for three days", () => {
    handleCallback(keyboard()[3].callback_data, db, now);
    expect(lead(kite).nextFollowUpAt).toBe(new Date(2027, 0, 23, 9).toISOString());
  });

  it("ignores a second tap and malformed data", () => {
    const data = keyboard()[0].callback_data;
    handleCallback(data, db, now);
    expect(handleCallback(data, db, now).ok).toBe(false);
    expect(handleCallback("fu:z:1:abc", db, now).ok).toBe(false);
    expect(touches(kite)).toHaveLength(2);
  });
});
