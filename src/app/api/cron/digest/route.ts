import { secretMatches } from "@/lib/notify/auth";
import { sendDailyDigest } from "@/lib/notify/send";

export const dynamic = "force-dynamic";

/** Triggered by an external scheduler with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secretMatches(request.headers.get("authorization"), secret ? `Bearer ${secret}` : undefined)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const reports = await sendDailyDigest();
  const failed = reports.some((r) => r.outcome === "failed");
  return Response.json({ ok: !failed, reports }, { status: failed ? 502 : 200 });
}
