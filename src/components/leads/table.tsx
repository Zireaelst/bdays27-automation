import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui/primitives";
import type { Contact } from "@/lib/db/schema";
import {
  CHANNEL_LABELS,
  LEAD_KIND_LABELS,
  SPONSOR_TYPE_LABELS,
  type SponsorType,
  STAGE_LABELS,
  type LeadKind,
  type Stage,
  type Channel,
} from "@/lib/domain/constants";
import { daysSince, type FollowUpUrgency } from "@/lib/domain/followup";
import { fmtDate } from "@/lib/format";
import type { LeadRow } from "@/lib/queries/leads";
import { param, queryLink, sorts, urgencyLabels, type Params } from "./filter";
import { channelMarks, contactLinks } from "./channels";
import { SelectAll, SelectRow } from "./selection";

export function Channels({ person }: { person?: Contact }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {contactLinks(person).map(([k, url]) => (
        <a
          key={k}
          href={url}
          aria-label={CHANNEL_LABELS[k] + " · " + person?.name}
          title={CHANNEL_LABELS[k]}
          className="rounded border border-current/20 px-1.5 py-0.5 text-xs font-bold hover:bg-current/10"
        >
          {channelMarks[k]}
        </a>
      ))}
    </span>
  );
}
export function Urgency({ value }: { value: FollowUpUrgency }) {
  return (
    <Badge
      tone={
        (
          {
            overdue: "red",
            today: "amber",
            soon: "blue",
            later: "neutral",
            none: "neutral",
          } as const
        )[value]
      }
    >
      {urgencyLabels[value]}
    </Badge>
  );
}
export function LeadTable({
  rows,
  path = "/leads",
  params = {},
  selectable = false,
}: {
  rows: LeadRow[];
  path?: string;
  params?: Params;
  /** Adds checkboxes; the table must then sit inside <BulkSelection>. */
  selectable?: boolean;
}) {
  if (!rows.length) return <EmptyState>Eşleşen kayıt bulunamadı.</EmptyState>;
  return (
    <div className="overflow-x-auto rounded-xl border border-current/10">
      <table className="w-full text-left text-sm">
        <thead className="bg-current/5 text-xs">
          <tr>
            {selectable && (
              <th className="w-8 p-3">
                <SelectAll />
              </th>
            )}
            {Object.entries(sorts).map(([k, v]) => {
              const active = (param(params, "sort") || "name") === k;
              return (
                <th
                  key={k}
                  aria-sort={
                    active
                      ? params.dir === "desc"
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                  className="whitespace-nowrap p-3"
                >
                  <Link
                    href={queryLink(path, params, {
                      page: "",
                      sort: k,
                      dir: active && params.dir !== "desc" ? "desc" : "asc",
                    })}
                  >
                    {v} {active ? (params.dir === "desc" ? "↓" : "↑") : "↕"}
                  </Link>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ lead: l, owner, people, channel, urgency }) => (
            <tr
              key={l.id}
              className="border-t border-current/10 align-top hover:bg-current/[.025]"
            >
              {selectable && (
                <td className="p-3">
                  <SelectRow id={l.id} name={l.name} />
                </td>
              )}
              <td className="min-w-48 p-3">
                <Link
                  className="font-semibold hover:underline"
                  href={"/leads/" + l.id}
                >
                  {l.name}
                </Link>
                <div className="my-1 flex flex-wrap gap-1">
                  <Badge tone="violet">
                    {LEAD_KIND_LABELS[l.kind as LeadKind]}
                  </Badge>
                  {l.sponsorType && (
                    <Badge>
                      {SPONSOR_TYPE_LABELS[l.sponsorType as SponsorType]}
                    </Badge>
                  )}
                  {l.archived && <Badge>Arşiv</Badge>}
                </div>
                <Channels person={people[0]} />
              </td>
              <td className="p-3">
                <Badge tone="blue">{STAGE_LABELS[l.stage as Stage]}</Badge>
              </td>
              <td className="p-3">{owner ?? "Atanmamış"}</td>
              <td className="min-w-32 p-3">
                {l.lastContactAt
                  ? daysSince(l.lastContactAt) + " gün önce"
                  : "Temas yok"}
                {channel && (
                  <div className="text-xs opacity-65">
                    {CHANNEL_LABELS[channel as Channel]}
                  </div>
                )}
              </td>
              <td className="whitespace-nowrap p-3">
                {fmtDate(l.lastReplyAt)}
              </td>
              <td className="space-y-1 whitespace-nowrap p-3">
                <div>{fmtDate(l.nextFollowUpAt)}</div>
                <Urgency value={urgency} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
