import { format } from "date-fns";
import { requireAuth } from "@/lib/auth/require";
import { dumpDatabase } from "@/lib/backup";

export const dynamic = "force-dynamic";

/** Full JSON dump of the database as a download (the hosted filesystem is read-only). Restore with `npm run db:restore`. */
export async function GET() {
  try {
    await requireAuth(); // the proxy already guards /api/*; checked again because this returns everything
  } catch {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = JSON.stringify(await dumpDatabase());
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bdays27-backup-${format(new Date(), "yyyyMMdd-HHmm")}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
