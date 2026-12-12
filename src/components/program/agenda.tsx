"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import {
  SESSION_FORMAT_LABELS,
  SESSION_STATUS_LABELS,
  type SessionStatus,
  type SessionFormat,
} from "@/lib/domain/constants";
import {
  type AgendaSession,
  conflicts,
  endTime,
  sessionDays,
  time,
  dayLabel,
} from "./schedule";
import { SessionEditor } from "./session-editor";
import type { ProgramChoice } from "@/lib/queries/program";

function SessionCard({
  s,
  edit,
}: {
  s: AgendaSession;
  edit?: (s: AgendaSession) => void;
}) {
  const content = (
    <>
      <span className="block text-xs font-medium">
        {s.startsAt
          ? time(s.startsAt) + "–" + time(new Date(endTime(s)).toISOString())
          : s.durationMin + " dk"}{" "}
        · {s.stage || "Sahne belirtilmedi"}
      </span>
      <strong className="block">{s.title}</strong>
      <span className="flex flex-wrap gap-1">
        <Badge tone="violet">
          {SESSION_FORMAT_LABELS[s.format as SessionFormat]}
        </Badge>
        <Badge>{SESSION_STATUS_LABELS[s.status as SessionStatus]}</Badge>
        {s.sponsor && <Badge tone="blue">Sponsor · {s.sponsor}</Badge>}
      </span>
      <span className="block text-sm">
        {s.speakers
          .map((p) => p.name + (p.role === "moderator" ? " (moderatör)" : ""))
          .join(", ") || "Konuşmacı atanmamış"}
      </span>
    </>
  );
  const style =
    "program-card block w-full min-w-0 space-y-1 rounded-lg border border-violet-500/40 bg-violet-500/5 p-2 text-left break-words " +
    (s.status === "draft"
      ? "border-dashed"
      : s.status === "cancelled"
        ? "opacity-55"
        : "");
  return edit ? (
    <button
      className={style + " hover:bg-violet-500/10"}
      onClick={() => edit(s)}
    >
      {content}
    </button>
  ) : (
    <article className={style}>{content}</article>
  );
}

function DayGrid({
  items,
  day,
  edit,
}: {
  items: AgendaSession[];
  day: string;
  edit: (s: AgendaSession) => void;
}) {
  const midnight = Date.parse(day + "T00:00:00+03:00");
  const blocks = items.map((s) => ({
    s,
    from: Math.max(
      0,
      Math.floor((Date.parse(s.startsAt!) - midnight) / 900000),
    ),
    to: Math.min(96, Math.ceil((endTime(s) - midnight) / 900000)),
  }));
  const start = Math.min(...blocks.map((b) => b.from)),
    end = Math.max(...blocks.map((b) => b.to));
  // Separate lanes keep simultaneous or sub-quarter-hour bookings individually clickable.
  const stages = [...new Set(items.map((s) => s.stage))].map((stage) => {
    const ends: number[] = [];
    const entries = blocks
      .filter((b) => b.s.stage === stage)
      .map((b) => {
        let lane = ends.findIndex((end) => end <= b.from);
        if (lane < 0) lane = ends.length;
        ends[lane] = b.to;
        return { ...b, lane };
      });
    return { stage, entries, lanes: ends.length };
  });
  let column = 2;
  const columns = stages.map((group) => {
    const col = column;
    column += group.lanes;
    return { ...group, col };
  });
  return (
    <div className="overflow-x-auto">
      <div
        className="grid gap-x-1 rounded-xl border border-black/10 p-2 dark:border-white/15"
        style={{
          gridTemplateColumns:
            "3.5rem repeat(" + (column - 2) + ", minmax(11rem, 1fr))",
          gridTemplateRows:
            "auto repeat(" + (end - start) + ", minmax(2.75rem, auto))",
        }}
      >
        <span className="text-xs opacity-65">Saat</span>
        {columns.map((g) => (
          <div
            key={g.col}
            className="pb-3 font-semibold"
            style={{ gridRow: 1, gridColumn: g.col + " / span " + g.lanes }}
          >
            {g.stage || "Sahne belirtilmedi"}
          </div>
        ))}
        {Array.from({ length: end - start }, (_, i) => (
          <div
            key={i}
            className="border-t border-black/10 pt-1 text-xs tabular-nums opacity-60 dark:border-white/15"
            style={{ gridRow: i + 2, gridColumn: "1 / -1" }}
          >
            {time(new Date(midnight + (start + i) * 900000).toISOString())}
          </div>
        ))}
        {columns.flatMap((g) =>
          g.entries.map((b) => (
            <div
              key={b.s.id}
              className="relative mb-1 flex bg-background"
              style={{
                gridColumn: g.col + b.lane,
                gridRow: 2 + b.from - start + " / span " + (b.to - b.from),
              }}
            >
              <SessionCard s={b.s} edit={edit} />
            </div>
          )),
        )}
      </div>
    </div>
  );
}

export function Agenda({
  items,
  choices,
  eventDay,
  print,
}: {
  items: AgendaSession[];
  choices: ProgramChoice[];
  eventDay: string;
  print: boolean;
}) {
  const [day, setDay] = useState(eventDay);
  const [list, setList] = useState(false);
  const [editing, setEditing] = useState<AgendaSession | "new" | null>(null);
  const days = [...new Set([eventDay, ...items.flatMap(sessionDays)])].sort();
  const unscheduled = items.filter((s) => !s.startsAt);
  const warnings = conflicts(items);
  const edit = print ? undefined : setEditing;
  return (
    <div className={print ? "agenda-print space-y-5" : "space-y-5"}>
      <PageHeader
        title="Etkinlik programı"
        subtitle="Tüm saatler İstanbul saatidir."
      />
      {!print && (
        <>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Button onClick={() => setEditing("new")}>Oturum oluştur</Button>
            <a download href="/program/csv" className="underline">
              Programı CSV indir
            </a>
            <Link className="underline" href="/program?print=1">
              Yazdırma görünümü
            </Link>
          </div>
          {!!warnings.length && (
            <aside className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <h2 className="font-semibold">
                Program uyarıları ({warnings.length})
              </h2>
              <ul className="list-inside list-disc text-sm">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </aside>
          )}
          <div className="flex flex-wrap justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {days.map((d) => (
                <Button
                  aria-pressed={day === d}
                  key={d}
                  variant={day === d ? "primary" : "secondary"}
                  onClick={() => setDay(d)}
                >
                  {dayLabel(d)}
                </Button>
              ))}
            </div>
            <div className="flex gap-1">
              {["Izgara", "Liste"].map((label, i) => (
                <Button
                  key={label}
                  aria-pressed={list === !!i}
                  variant={list === !!i ? "primary" : "secondary"}
                  onClick={() => setList(!!i)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </>
      )}
      {print && (
        <div className="print:hidden flex gap-4 items-center">
          <Button onClick={() => window.print()}>Yazdır</Button>
          <Link href="/program">Programa dön</Link>
        </div>
      )}
      {(print ? days : [day]).map((d) => {
        const group = items.filter((s) => sessionDays(s).includes(d));
        return (
          <section key={d} className="space-y-2">
            {print && <h2 className="font-semibold">{dayLabel(d)}</h2>}
            {!group.length ? (
              <EmptyState>Bu gün için planlanmış oturum yok.</EmptyState>
            ) : list || print ? (
              group.map((s) => <SessionCard key={s.id} s={s} edit={edit} />)
            ) : (
              <DayGrid items={group} day={d} edit={setEditing} />
            )}
          </section>
        );
      })}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">
          Planlanmamış ({unscheduled.length})
        </h2>
        {unscheduled.length ? (
          unscheduled.map((s) => <SessionCard key={s.id} s={s} edit={edit} />)
        ) : (
          <EmptyState>Planlanmamış oturum yok.</EmptyState>
        )}
      </section>
      {editing && (
        <SessionEditor
          choices={choices}
          session={editing === "new" ? undefined : editing}
          close={() => setEditing(null)}
        />
      )}
    </div>
  );
}
