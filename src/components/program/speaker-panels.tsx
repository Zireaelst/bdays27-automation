import Link from "next/link";
import { Panel, Disclosure } from "@/components/leads/fields";
import { speakerDetail } from "@/lib/queries/program";
import { SESSION_ROLE_LABELS, type SessionRole } from "@/lib/domain/constants";
import { displayTime } from "@/components/ops/metrics";
import { LogisticsForm } from "./logistics-form";

export async function SpeakerPanels({ leadId }: { leadId: number }) {
  const { logistics, program } = await speakerDetail(leadId);
  return (
    <>
      <Panel title="Lojistik">
        <p className="text-sm">
          {logistics
            ? [
                logistics.city || "Şehir belirtilmedi",
                logistics.arrivalAt && displayTime(logistics.arrivalAt),
                logistics.hotel,
              ]
                .filter(Boolean)
                .join(" · ")
            : "Lojistik bilgileri henüz eklenmedi."}
        </p>
        <Disclosure
          title={logistics ? "Lojistiği düzenle" : "Lojistik bilgisi ekle"}
        >
          <LogisticsForm leadId={leadId} row={logistics} />
        </Disclosure>
      </Panel>
      <Panel title="Oturumlar">
        {program.length ? (
          <ul className="space-y-2">
            {program.map(({ session: s, role }) => (
              <li key={s.id}>
                <strong>{s.title}</strong>
                <div className="text-sm">
                  {s.startsAt ? displayTime(s.startsAt) : "Planlanmamış"} ·{" "}
                  {s.stage || "Sahne belirtilmedi"} ·{" "}
                  {SESSION_ROLE_LABELS[role as SessionRole]}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">Henüz oturum atanmamış.</p>
        )}
        <Link className="text-sm underline" href="/program">
          Etkinlik programına git
        </Link>
      </Panel>
    </>
  );
}
