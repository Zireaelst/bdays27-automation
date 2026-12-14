// Inline keyboard on overdue follow-ups, and what its buttons do.
import { eq } from "drizzle-orm";
import type { DB } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import type { Button } from "./reply";
import { logReply, logSent, snoozeLead } from "./writes";

const ACTIONS = {
  m: async (id: number, db: DB, now: Date) =>
    await logSent(id, "email", db, now),
  w: async (id: number, db: DB, now: Date) =>
    await logSent(id, "whatsapp", db, now),
  r: async (id: number, db: DB, now: Date) => await logReply(id, null, db, now),
  s: async (id: number, db: DB, now: Date) => await snoozeLead(id, 3, db, now),
};

/**
 * The follow-up date is embedded as a version stamp: any later write moves it,
 * so a double tap or an old message cannot log the same thing twice.
 */
const stamp = (nextFollowUpAt: string) =>
  Math.floor(Date.parse(nextFollowUpAt) / 1000).toString(36);

export function followUpKeyboard(
  leadId: number,
  nextFollowUpAt: string,
): Button[][] {
  const button = (text: string, code: keyof typeof ACTIONS): Button => ({
    text,
    callback_data: `fu:${code}:${leadId}:${stamp(nextFollowUpAt)}`,
  });
  return [
    [button("Yazdım (e-posta)", "m"), button("Yazdım (WA)", "w")],
    [button("Dönüş geldi", "r"), button("3 gün ertele", "s")],
  ];
}

export async function handleCallback(
  data: string,
  db: DB,
  now: Date,
): Promise<{ ok: boolean; text: string }> {
  const match = /^fu:([mwrs]):(\d+):([0-9a-z]+)$/.exec(data);
  if (!match) return { ok: false, text: "Bu düğme artık geçerli değil." };
  const [, code, id, version] = match;
  return db.transaction(async (tx) => {
    const [lead] = await tx
      .select()
      .from(leads)
      .where(eq(leads.id, Number(id)))
      .limit(1)
      .for("update");
    if (
      !lead?.nextFollowUpAt ||
      lead.archived ||
      stamp(lead.nextFollowUpAt) !== version
    ) {
      return {
        ok: false,
        text: "Bu kayıt sonradan güncellenmiş. Güncel liste için /gecikenler.",
      };
    }
    return {
      ok: true,
      text: await ACTIONS[code as keyof typeof ACTIONS](lead.id, tx, now),
    };
  });
}
