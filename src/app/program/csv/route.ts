import { requireAuth } from "@/lib/auth/require";
import { agenda } from "@/lib/queries/program";
import { toCsv } from "@/lib/import/csv";
import { displayTime } from "@/components/ops/metrics";
import {
  SESSION_FORMAT_LABELS,
  SESSION_STATUS_LABELS,
  SESSION_ROLE_LABELS,
  type SessionFormat,
  type SessionStatus,
  type SessionRole,
} from "@/lib/domain/constants";

export async function GET() {
  await requireAuth();
  return new Response(
    toCsv(
      [
        "Başlık",
        "Format",
        "Sahne",
        "Başlangıç (İstanbul)",
        "Süre (dk)",
        "Konuşmacılar",
        "Durum",
        "Sponsor",
        "Açıklama",
      ],
      (await agenda()).map((s) => [
        s.title,
        SESSION_FORMAT_LABELS[s.format as SessionFormat],
        s.stage,
        s.startsAt ? displayTime(s.startsAt) : "Planlanmamış",
        s.durationMin,
        s.speakers
          .map(
            (p) =>
              p.name + " (" + SESSION_ROLE_LABELS[p.role as SessionRole] + ")",
          )
          .join(", "),
        SESSION_STATUS_LABELS[s.status as SessionStatus],
        s.sponsor,
        s.description,
      ]),
    ),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="program.csv"',
        "Cache-Control": "private, no-store",
      },
    },
  );
}
