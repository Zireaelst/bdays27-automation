// npm run digest                → send today's digest (once per day per channel) + overdue-task alert (once per task per day)
// npm run digest -- --dry-run   → print it, send nothing
// npm run digest -- --force     → send even if already sent today
import "../src/lib/notify/load-env";
import {
  buildTaskAlert,
  overdueTasks,
  sendOverdueTaskAlert,
} from "../src/lib/notify/alerts";
import { db } from "../src/lib/db";
import { collectDigestData } from "../src/lib/notify/data";
import { buildDailyDigest } from "../src/lib/notify/digest";
import { sendDailyDigest } from "../src/lib/notify/send";

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--dry-run")) {
    const digest = buildDailyDigest(await collectDigestData());
    console.log(`Konu: ${digest.emailSubject}\n\n${digest.text}`);
    const late = await overdueTasks(new Date(), db);
    if (late.length)
      console.log(
        `\n--- Geciken görev uyarısı (Telegram) ---\n${buildTaskAlert(late, new Date())}`,
      );
    return;
  }
  const reports = await sendDailyDigest({ force: args.includes("--force") });
  for (const r of reports)
    console.log(
      `${r.channel}: ${r.outcome}${r.detail ? ` (${r.detail})` : ""}`,
    );
  const alert = await sendOverdueTaskAlert();
  console.log(
    `görev uyarısı: ${alert.outcome} (${alert.count} görev)${alert.detail ? ` ${alert.detail}` : ""}`,
  );
  if (alert.outcome === "failed" || reports.some((r) => r.outcome === "failed"))
    process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .then(() => process.exit(process.exitCode ?? 0));
