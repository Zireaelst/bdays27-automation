import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";
import { contacts, leads, teamMembers, touchpoints } from "@/lib/db/schema";
import { changeStage, recordTouchpoint } from "@/lib/services/core";
import { applySource, RETIRED_SOURCE, SuspiciousDrop } from "../apply";
import { parseSource, type Cell } from "../parse";

const head = ["Kurum", "Tür", "İletişim Kişisi", "İletişim", "İletişime Geçen", "Durum", "Not"];
type Tabs = Record<string, Cell[][]>;
const read = (tabs: Tabs) =>
  parseSource("sponsors", Object.entries(tabs).map(([sheet, rows]) => ({ sheet, data: [head, ...rows] })));
const row = (name: string, status = "Yazılacak", mail = "a@a.co", owner = "") => [name, "Banka", "Elif", mail, owner, status, "n"];

let db: DB;
const sync = (tabs: Tabs, force = false) => applySource("sponsors", read(tabs), db, { force });
const find = async (name: string) => (await db.select().from(leads).where(eq(leads.name, name)))[0];
beforeEach(async () => {
  db = await createTestDb();
});

describe("applySource", () => {
  it("creates, then changes nothing when the sheet is the same", async () => {
    expect(await sync({ Banka: [row("A"), row("B")] })).toEqual({ total: 2, created: 2, updated: 0, removed: 0 });
    expect(await sync({ Banka: [row("A"), row("B")] })).toEqual({ total: 2, created: 0, updated: 0, removed: 0 });
    expect((await db.select().from(contacts)).length).toBe(2);
    expect((await find("A")).tags).toEqual(["Banka"]);
  });

  it("takes over a record that was already in the panel and keeps its note", async () => {
    await db.insert(leads).values({ kind: "sponsor", name: "Odea Bank", notes: "eski not", archived: true });
    await sync({ Banka: [row("ODEA BANK")] });
    const all = await db.select().from(leads);
    expect(all.length).toBe(1);
    expect(all[0]).toMatchObject({ name: "ODEA BANK", notes: "eski not", archived: false, sheetTab: "Banka" });
  });

  it("archives the old import on the first sync, except companies that are in Drive", async () => {
    await db.insert(leads).values([
      { kind: "sponsor", name: "A", source: RETIRED_SOURCE, notes: "araştırma" },
      { kind: "sponsor", name: "Z", source: RETIRED_SOURCE },
      { kind: "sponsor", name: "Elle", source: null },
    ]);
    await expect(sync({})).rejects.toThrow();
    expect((await find("Z")).archived).toBe(false);
    await sync({ Banka: [row("A")] });
    expect(await find("A")).toMatchObject({ archived: false, notes: "araştırma" });
    expect((await find("Z")).archived).toBe(true);
    expect((await find("Elle")).archived).toBe(false);
  });

  it("turns 'Yazıldı' into a contact with a follow-up date and an answer into a reply", async () => {
    await db.insert(teamMembers).values({ name: "Ayşe" });
    await sync({ Banka: [row("A")] });
    await sync({ Banka: [row("A", "Yazıldı", "a@a.co", "ayşe")] });
    let a = await find("A");
    expect(a.stage).toBe("awaiting_reply");
    expect(a.ownerId).not.toBeNull();
    expect(a.nextFollowUpAt! > a.lastContactAt!).toBe(true);
    await sync({ Banka: [row("A", "Yazıldı", "a@a.co", "ayşe")] });
    expect((await db.select().from(touchpoints)).length).toBe(1);
    await sync({ Banka: [row("A", "Görüşülüyor", "a@a.co", "ayşe")] });
    a = await find("A");
    expect(a.stage).toBe("meeting");
    expect(a.lastReplyAt).not.toBeNull();
  });

  it("moves a record between tabs without losing its history", async () => {
    await sync({ Banka: [row("A"), row("B")], Trade: [row("C")] });
    const before = await find("A");
    const counts = await sync({ Banka: [row("B")], Trade: [row("C"), row("A")] });
    expect(counts).toMatchObject({ created: 0, removed: 0 });
    expect(await find("A")).toMatchObject({ id: before.id, sheetTab: "Trade", sheetRow: 3 });
  });

  it("archives a deleted row and brings it back when it returns", async () => {
    await sync({ Banka: [row("A"), row("B")] });
    const { id } = await find("A");
    expect((await sync({ Banka: [row("B")] })).removed).toBe(1);
    expect((await find("A")).archived).toBe(true);
    await sync({ Banka: [row("B"), row("A")] });
    expect(await find("A")).toMatchObject({ id, archived: false });
  });

  it("refuses to wipe the list when most rows vanish, unless forced", async () => {
    const many = Array.from({ length: 30 }, (_, i) => row("F" + i));
    await sync({ Banka: many });
    await expect(sync({ Banka: many.slice(0, 5) })).rejects.toThrow(SuspiciousDrop);
    await expect(sync({})).rejects.toThrow();
    expect((await db.select().from(leads).where(eq(leads.archived, false))).length).toBe(30);
    expect((await sync({ Banka: many.slice(0, 5) }, true)).removed).toBe(25);
  });

  it("updates and removes only its own contacts", async () => {
    await sync({ Banka: [row("A")] });
    const { id } = await find("A");
    await db.insert(contacts).values({ leadId: id, name: "Elle eklenen", email: "el@a.co" });
    await sync({ Banka: [row("A", "Yazılacak", "yeni@a.co")] });
    expect((await db.select().from(contacts)).map((c) => c.email).sort()).toEqual(["el@a.co", "yeni@a.co"]);
  });

  it("does not let the panel change the stage of a Drive record", async () => {
    await sync({ Banka: [row("A")] });
    const { id } = await find("A");
    await expect(changeStage(id, "won", db)).rejects.toThrow("Drive");
    await recordTouchpoint({ leadId: id, channel: "email", direction: "outbound" }, db);
    expect((await find("A")).stage).toBe("target");
  });
});
