"use client";
import { useState, useTransition } from "react";
import { deleteDeliverable, updateDeliverable } from "@/app/deliverables/actions";
import { Badge, inputClass } from "@/components/ui/primitives";
import { WORK_STATUS_LABELS, WORK_STATUSES } from "@/lib/domain/constants";
import { isOverdue, type Row } from "./logic";

const small = inputClass + " !w-auto !py-1 text-xs";

export function DeliverableRow({ row, members, today }: { row: Row; members: { id: number; name: string }[]; today: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const overdue = isOverdue(row, today);
  const run = (fn: () => Promise<{ error: string | null }>) =>
    start(async () => {
      setError((await fn()).error);
    });
  return (
    <li
      aria-busy={pending}
      className={"flex flex-wrap items-center gap-2 border-t border-black/10 px-3 py-2 dark:border-white/10 " + (overdue ? "bg-red-500/10 " : "") + (pending ? "opacity-60" : "")}
    >
      <div className="min-w-[10rem] flex-1">
        <span className={"text-sm font-medium " + (row.status === "done" ? "line-through opacity-60" : "")}>{row.title}</span>
        {overdue && <Badge tone="red" className="ml-2">Gecikmiş</Badge>}
        {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>}
      </div>
      <select aria-label="Durum" className={small} value={row.status} onChange={(e) => run(() => updateDeliverable(row.id, { status: e.target.value }))}>
        {WORK_STATUSES.map((s) => (
          <option key={s} value={s}>{WORK_STATUS_LABELS[s]}</option>
        ))}
      </select>
      <input aria-label="Son tarih" type="date" className={small} defaultValue={row.dueDate?.slice(0, 10) ?? ""} onChange={(e) => run(() => updateDeliverable(row.id, { dueDate: e.target.value }))} />
      <select aria-label="Sorumlu" className={small} value={row.ownerId ?? ""} onChange={(e) => run(() => updateDeliverable(row.id, { ownerId: e.target.value === "" ? null : Number(e.target.value) }))}>
        <option value="">Atanmamış</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>{m.name}</option>
        ))}
      </select>
      <button
        type="button"
        className="rounded-md px-2 py-1 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300"
        onClick={() => confirm(`"${row.title}" silinsin mi?`) && run(() => deleteDeliverable(row.id))}
      >
        Sil
      </button>
    </li>
  );
}
