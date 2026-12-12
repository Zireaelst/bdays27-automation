import { activityLog, deliverables, leads, meetings, notifications, sessions, settings, speakerLogistics, tasks, teamMembers, templates, tierDeliverableTemplates, touchpoints } from "@/lib/db/schema";
import type { DB } from "@/lib/db";

export interface ClearOptions {
  keepTemplates: boolean;
  keepTierPresets: boolean;
  keepSettings: boolean;
}

/** Wipes demo/working data in one transaction. Leads cascade to contacts, sponsorships, deliverables, session_speakers... */
export function clearAllData(db: DB, opts: ClearOptions) {
  db.transaction((tx) => {
    // Explicit deletes (children first) so we do not depend on the connection's foreign_keys pragma.
    for (const t of [notifications, activityLog, deliverables, speakerLogistics, tasks, meetings, touchpoints, sessions]) tx.delete(t).run();
    tx.delete(leads).run(); // cascades contacts, sponsorships, session_speakers
    tx.delete(teamMembers).run();
    if (!opts.keepTemplates) tx.delete(templates).run();
    if (!opts.keepTierPresets) tx.delete(tierDeliverableTemplates).run();
    if (!opts.keepSettings) tx.delete(settings).run();
  });
}
