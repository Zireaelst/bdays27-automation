// Sends the daily digest once per day per channel, tracked in the notifications table.
import { format } from "date-fns";
import { eq } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { collectDigestData } from "./data";
import { buildDailyDigest, type Digest } from "./digest";
import { sendEmail } from "./email";
import { sendTelegram, type SendResult } from "./telegram";

export type ChannelOutcome = "sent" | "duplicate" | "skipped" | "failed";
export interface ChannelReport {
  channel: "telegram" | "email";
  outcome: ChannelOutcome;
  detail?: string;
}

const senders = {
  telegram: (d: Digest) => sendTelegram(d.telegramHtml),
  email: (d: Digest) =>
    sendEmail({ subject: d.emailSubject, html: d.emailHtml, text: d.text }),
} satisfies Record<string, (d: Digest) => Promise<SendResult>>;

export async function sendDailyDigest({
  now = new Date(),
  db = defaultDb,
  force = false,
}: { now?: Date; db?: DB; force?: boolean } = {}): Promise<ChannelReport[]> {
  const digest = buildDailyDigest(await collectDigestData(now, db));
  const day = format(now, "yyyy-MM-dd");
  const reports: ChannelReport[] = [];

  for (const channel of ["telegram", "email"] as const) {
    const dedupeKey = `daily_digest:${day}:${channel}`;
    // Claim the key before sending so two concurrent runs cannot both send.
    const [claim] = await db
      .insert(notifications)
      .values({
        channel,
        kind: "daily_digest",
        dedupeKey,
        payload: digest.text,
      })
      .onConflictDoNothing()
      .returning();
    if (!claim && !force) {
      reports.push({
        channel,
        outcome: "duplicate",
        detail: "Bugün zaten gönderildi",
      });
      continue;
    }
    const result = await senders[channel](digest);
    if (result.ok) {
      reports.push({ channel, outcome: "sent" });
      continue;
    }
    // Release our claim so a later run can retry.
    if (claim)
      await db.delete(notifications).where(eq(notifications.id, claim.id));
    reports.push(
      result.skipped
        ? { channel, outcome: "skipped", detail: result.reason }
        : { channel, outcome: "failed", detail: result.error },
    );
  }
  return reports;
}
