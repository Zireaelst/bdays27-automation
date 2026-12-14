import {
  activityLog,
  deliverables,
  leads,
  meetings,
  notifications,
  sessions,
  settings,
  speakerLogistics,
  tasks,
  teamMembers,
  templates,
  tierDeliverableTemplates,
  touchpoints,
} from "@/lib/db/schema";
import type { DB } from "@/lib/db";

export interface ClearOptions {
  keepTemplates: boolean;
  keepTierPresets: boolean;
  keepSettings: boolean;
}

/** Wipes demo/working data in one transaction. Leads cascade to contacts, sponsorships, deliverables, session_speakers... */
export async function clearAllData(db: DB, opts: ClearOptions) {
  await db.transaction(async (tx) => {
    // Explicit deletes, children first.
    for (const t of [
      notifications,
      activityLog,
      deliverables,
      speakerLogistics,
      tasks,
      meetings,
      touchpoints,
      sessions,
    ])
      await tx.delete(t);
    await tx.delete(leads); // cascades contacts, sponsorships, session_speakers
    await tx.delete(teamMembers);
    if (!opts.keepTemplates) await tx.delete(templates);
    if (!opts.keepTierPresets) await tx.delete(tierDeliverableTemplates);
    if (!opts.keepSettings) await tx.delete(settings);
  });
}
