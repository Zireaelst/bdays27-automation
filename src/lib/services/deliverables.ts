// Sponsor tier checklists. Imports only db/schema (+ its own tiny settings read) so core.ts can call it without cycles.
import { and, eq, isNotNull } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import {
  deliverables,
  leads,
  settings,
  sponsorships,
  tierDeliverableTemplates,
} from "@/lib/db/schema";
import { SETTING_KEYS } from "@/lib/domain/constants";

const DAY = 86_400_000;

/** Due date (YYYY-MM-DD) = event date − daysBeforeEvent; null when either is missing/invalid. */
export function dueDateFor(
  eventDate: string | null | undefined,
  daysBeforeEvent: number | null | undefined,
): string | null {
  if (
    !eventDate ||
    daysBeforeEvent == null ||
    !Number.isFinite(daysBeforeEvent)
  )
    return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(eventDate);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - daysBeforeEvent * DAY;
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

const eventDateOf = async (db: DB) =>
  (
    await db
      .select()
      .from(settings)
      .where(eq(settings.key, SETTING_KEYS.eventDate))
      .limit(1)
  )[0]?.value ?? null;

/** Templates of the lead's tier that have not been turned into deliverables yet. */
export async function pendingTierTemplates(leadId: number, db: DB = defaultDb) {
  const [sp] = await db
    .select({ tier: sponsorships.tier })
    .from(sponsorships)
    .where(eq(sponsorships.leadId, leadId))
    .limit(1);
  const tier = sp?.tier;
  if (!tier) return [];
  const applied = new Set(
    (
      await db
        .select({ t: deliverables.templateId })
        .from(deliverables)
        .where(
          and(
            eq(deliverables.leadId, leadId),
            isNotNull(deliverables.templateId),
          ),
        )
    ).map((r) => r.t),
  );
  const presets = await db
    .select()
    .from(tierDeliverableTemplates)
    .where(eq(tierDeliverableTemplates.tier, tier))
    .orderBy(tierDeliverableTemplates.sortOrder, tierDeliverableTemplates.id);
  return presets.filter((t) => !applied.has(t.id));
}

/** Creates deliverables from the sponsor's tier presets. Idempotent (skips templateIds already applied). Returns created count. */
export async function applyTierTemplates(
  leadId: number,
  db: DB = defaultDb,
): Promise<number> {
  const [lead] = await db
    .select({ id: leads.id })
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  if (!lead) return 0;
  const todo = await pendingTierTemplates(leadId, db);
  if (!todo.length) return 0;
  const event = await eventDateOf(db);
  await db
    .insert(deliverables)
    .values(
      todo.map((t) => ({
        leadId,
        direction: t.direction,
        title: t.title,
        dueDate: dueDateFor(event, t.daysBeforeEvent),
        templateId: t.id,
      })),
    );
  return todo.length;
}
