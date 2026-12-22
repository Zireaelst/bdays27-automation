import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Button, Badge } from "@/components/ui/primitives";
import { ProfileFields } from "@/components/leads/profile";
import { Area, Select, Disclosure, Panel } from "@/components/leads/fields";
import { People, Engagement, FollowUp } from "@/components/leads/engagement";
import {
  Sponsorship,
  Deliverables,
  Meetings,
  Tasks,
} from "@/components/leads/work";
import { SpeakerPanels } from "@/components/program/speaker-panels";
import { Timeline } from "@/components/leads/timeline";
import { findDuplicates } from "@/components/leads/duplicates";
import { DuplicateList } from "@/components/leads/duplicate-list";
import { statusSummary } from "@/components/leads/summary";
import { getLeadDetail, getDuplicateCandidates } from "@/lib/queries/leads";
import {
  LEAD_KIND_LABELS,
  PRIORITY_LABELS,
  STAGE_LABELS,
  stagesFor,
  type LeadKind,
  type Priority,
} from "@/lib/domain/constants";
import { SheetPanel, StatusPill } from "@/components/sheets/view";
import { sheetUrl } from "@/lib/sync/fetch";
import type { SheetSource } from "@/lib/sync/parse";
import { archiveLead, setStage, updateLead } from "./actions";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const detail = await getLeadDetail(Number(id));
  if (!detail) notFound();
  const { lead: l, members } = detail,
    kind = l.kind as LeadKind;
  const matches = findDuplicates(
    { id: l.id, name: l.name, contacts: detail.people },
    await getDuplicateCandidates(),
  );
  const owner = members.find((m) => m.id === l.ownerId)?.name ?? "Atanmamış";
  return (
    <>
      <Link
        className="mb-3 inline-block text-sm opacity-70 hover:underline"
        href="/leads"
      >
        ← Tüm kayıtlar
      </Link>
      <PageHeader
        title={l.name}
        subtitle={[l.company, l.title].filter(Boolean).join(" · ")}
      />
      <p className="mb-4 text-sm leading-relaxed">
        <strong>Durum özeti</strong> · {statusSummary(detail, new Date())}
      </p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={"/pipeline/" + kind}>
          <Badge tone="violet">{LEAD_KIND_LABELS[kind]}</Badge>
        </Link>
        {l.sheetStatus && <StatusPill status={l.sheetStatus} />}
        <Badge>{owner}</Badge>
        <Badge tone={l.priority === "high" ? "amber" : "neutral"}>
          {PRIORITY_LABELS[l.priority as Priority]} öncelik
        </Badge>
        {l.archived && <Badge tone="amber">Arşivde</Badge>}
        {l.tags.map((t) => (
          <Badge key={t}>#{t}</Badge>
        ))}
      </div>
      <div className="mb-5 space-y-3">
        {l.sheetKey && l.sheetFields && (
          <SheetPanel
            tab={l.sheetTab ?? ""}
            fields={l.sheetFields}
            url={sheetUrl(l.sheetKey.split("|")[0] as SheetSource)}
          />
        )}
        {!l.sheetKey && (
        <form
          action={setStage.bind(null, l.id)}
          className="flex items-end gap-2"
        >
          <Select
            name="stage"
            label="Aşama"
            defaultValue={l.stage}
            options={Object.fromEntries(
              stagesFor(kind).map((s) => [s, STAGE_LABELS[s]]),
            )}
          />
          <Button variant="secondary">Aşamayı güncelle</Button>
        </form>
        )}
        {l.notes &&
          (l.sheetKey ? (
            <Disclosure title="Panel notu">
              <p className="whitespace-pre-line text-sm">{l.notes}</p>
            </Disclosure>
          ) : (
            <p className="whitespace-pre-line text-sm">{l.notes}</p>
          ))}
        <Disclosure title={l.sheetKey ? "Panel notunu düzenle" : "Kaydı düzenle"}>
          <form action={updateLead.bind(null, l.id)} className="space-y-3">
            {l.sheetKey ? (
              <>
                <Select
                  name="priority"
                  label="Öncelik"
                  options={PRIORITY_LABELS}
                  defaultValue={l.priority}
                />
                <Area name="notes" label="Panel notu" rows={6} defaultValue={l.notes ?? ""} />
              </>
            ) : (
              <ProfileFields lead={l} members={members} />
            )}
            <Button>Değişiklikleri kaydet</Button>
          </form>
          {!l.sheetKey && (
          <form
            action={archiveLead.bind(null, l.id, !l.archived)}
            className="mt-3"
          >
            <Button variant="secondary">
              {l.archived ? "Arşivden çıkar" : "Kaydı arşivle"}
            </Button>
          </form>
          )}
        </Disclosure>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4">
          <Engagement detail={detail} />
          <People detail={detail} />
          {kind === "speaker" && <SpeakerPanels leadId={l.id} />}
          {kind === "sponsor" && <Sponsorship detail={detail} />}
          <Deliverables detail={detail} />
          <Meetings detail={detail} />
          <Tasks detail={detail} />
        </div>
        <div className="min-w-0 space-y-4">
          <FollowUp detail={detail} />
          <Panel title="Olası kopyalar">
            <DuplicateList matches={matches} />
          </Panel>
          <Timeline detail={detail} />
        </div>
      </div>
    </>
  );
}
