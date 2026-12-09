// npm run digest                → send today's digest (once per day per channel)
// npm run digest -- --dry-run   → print it, send nothing
// npm run digest -- --force     → send even if already sent today
import "../src/lib/notify/load-env";
import { collectDigestData } from "../src/lib/notify/data";
import { buildDailyDigest } from "../src/lib/notify/digest";
import { sendDailyDigest } from "../src/lib/notify/send";

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--dry-run")) {
    const digest = buildDailyDigest(collectDigestData());
    console.log(`Konu: ${digest.emailSubject}\n\n${digest.text}`);
    return;
  }
  const reports = await sendDailyDigest({ force: args.includes("--force") });
  for (const r of reports) console.log(`${r.channel}: ${r.outcome}${r.detail ? ` (${r.detail})` : ""}`);
  if (reports.some((r) => r.outcome === "failed")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
