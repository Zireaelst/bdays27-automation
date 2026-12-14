import { db } from "@/lib/db";
import { toCsv } from "@/lib/import/csv";
import {
  buildExport,
  EXPORT_ENTITIES,
  type ExportEntity,
} from "@/lib/queries/platform";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/export/[entity]">,
) {
  const { entity } = await params;
  if (!EXPORT_ENTITIES.includes(entity as ExportEntity))
    return new Response("Bilinmeyen dışa aktarma türü", { status: 404 });

  const { headers, rows } = await buildExport(entity as ExportEntity, db);
  const filename = `bdays27-${entity}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
