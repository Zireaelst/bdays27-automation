import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import { ActionForm } from "@/components/ops/action-form";
import {
  Disclosure,
  Field,
  fields,
  inputClass,
  Options,
  param,
  type Params,
} from "@/components/ops/forms";
import { dayKey, isOverdue } from "@/components/ops/metrics";
import { allMembers, allTasks, leadChoices } from "@/lib/queries/ops";
import {
  PRIORITY_LABELS,
  WORK_STATUS_LABELS,
  type Priority,
  type WorkStatus,
} from "@/lib/domain/constants";
import type { Task } from "@/lib/db/schema";
import { saveTask, setTaskStatus } from "./actions";

type Choices = {
  members: Awaited<ReturnType<typeof allMembers>>;
  leads: Awaited<ReturnType<typeof leadChoices>>;
};
function TaskForm({
  task,
  members,
  leads,
  newLead,
}: Choices & { task?: Task; newLead?: string }) {
  return (
    <ActionForm action={saveTask} resetOnSave={!task}>
      {task && <input type="hidden" name="id" value={task.id} />}
      <div className={fields}>
        <Field name="Başlık">
          <input
            className={inputClass}
            required
            maxLength={300}
            name="title"
            defaultValue={task?.title}
          />
        </Field>
        <Field name="Sorumlu">
          <select
            className={inputClass}
            name="assigneeId"
            defaultValue={task?.assigneeId ?? ""}
          >
            <option value="">Atanmamış</option>
            {members
              .filter((m) => m.active || m.id === task?.assigneeId)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </Field>
        <Field name="Son tarih">
          <input
            className={inputClass}
            type="date"
            name="dueDate"
            defaultValue={task?.dueDate ? dayKey(task.dueDate) : ""}
          />
        </Field>
        <Field name="Öncelik">
          <select
            className={inputClass}
            name="priority"
            defaultValue={task?.priority ?? "medium"}
          >
            <Options labels={PRIORITY_LABELS} />
          </select>
        </Field>
        <Field name="İlgili aday">
          <select
            className={inputClass}
            name="leadId"
            defaultValue={task?.leadId ?? newLead ?? ""}
          >
            <option value="">Bağımsız görev</option>
            {leads
              .filter((l) => !l.archived || l.id === task?.leadId)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
      <Field name="Açıklama">
        <textarea
          className={inputClass}
          name="description"
          defaultValue={task?.description ?? ""}
        />
      </Field>
      <Button>Görevi kaydet</Button>
    </ActionForm>
  );
}
export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams;
  const members = await allMembers(),
    leads = await leadChoices(),
    today = dayKey(new Date());
  const names = (rows: { id: number; name: string }[]) =>
    Object.fromEntries(rows.map((r) => [r.id, r.name]));
  const memberNames = names(members),
    leadNames = names(leads);
  const filters = [
    ["assignee", "Sorumlu", { unassigned: "Atanmamış", ...memberNames }],
    ["status", "Durum", WORK_STATUS_LABELS],
    ["priority", "Öncelik", PRIORITY_LABELS],
    ["lead", "Aday", leadNames],
  ] as const;
  const byStatus = param(p, "group") === "status";
  const rows = (await allTasks()).filter(
    (t) =>
      (!param(p, "assignee") ||
        param(p, "assignee") === String(t.assigneeId ?? "unassigned")) &&
      (!param(p, "status") || p.status === t.status) &&
      (!param(p, "priority") || p.priority === t.priority) &&
      (!param(p, "lead") || p.lead === String(t.leadId)),
  );
  const groups = new Map<string, Task[]>();
  for (const t of rows) {
    const key = byStatus ? t.status : String(t.assigneeId ?? "unassigned");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  return (
    <>
      <PageHeader title="Görevler" subtitle={rows.length + " görev"} />
      <div className="space-y-4">
        <Disclosure
          title="Görev ekle"
          open={Boolean(param(p, "newLead")) || param(p, "new") === "1"}
        >
          <TaskForm
            members={members}
            leads={leads}
            newLead={param(p, "newLead")}
          />
        </Disclosure>
        <Card>
          <form className="flex flex-wrap items-end gap-3">
            {filters.map(([key, label, labels]) => (
              <Field key={key} name={label}>
                <select
                  className={inputClass}
                  name={key}
                  defaultValue={param(p, key)}
                >
                  <option value="">Tümü</option>
                  <Options labels={labels} />
                </select>
              </Field>
            ))}
            <Field name="Gruplama">
              <select
                className={inputClass}
                name="group"
                defaultValue={byStatus ? "status" : "assignee"}
              >
                <option value="assignee">Sorumluya göre</option>
                <option value="status">Duruma göre</option>
              </select>
            </Field>
            <Button variant="secondary">Uygula</Button>
            <Link className="text-sm underline" href="/tasks">
              Sıfırla
            </Link>
          </form>
        </Card>
        {[...groups].map(([key, group]) => (
          <section key={key}>
            <h2 className="mb-2 font-semibold">
              {byStatus
                ? WORK_STATUS_LABELS[key as WorkStatus]
                : (memberNames[key] ?? "Atanmamış")}{" "}
              <span className="text-sm opacity-60">({group.length})</span>
            </h2>
            <div className="space-y-2">
              {group.map((t) => (
                <Card
                  key={t.id}
                  id={`task-${t.id}`}
                  className="scroll-mt-20 space-y-3 target:ring-2 target:ring-teal-600"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{t.title}</h3>
                    <div className="flex gap-2">
                      <Badge>{PRIORITY_LABELS[t.priority as Priority]}</Badge>
                      {t.status !== "done" && isOverdue(t.dueDate, today) && (
                        <Badge tone="red">Gecikti</Badge>
                      )}
                    </div>
                  </div>
                  <p className="text-sm opacity-75">
                    {memberNames[t.assigneeId ?? 0] ?? "Atanmamış"} ·{" "}
                    {t.dueDate ? dayKey(t.dueDate) : "Tarih yok"}
                    {t.leadId && (
                      <>
                        {" "}
                        ·{" "}
                        <Link className="underline" href={"/leads/" + t.leadId}>
                          {leadNames[t.leadId]}
                        </Link>
                      </>
                    )}
                  </p>
                  {t.description && (
                    <p className="whitespace-pre-wrap text-sm">
                      {t.description}
                    </p>
                  )}
                  <ActionForm action={setTaskStatus}>
                    <input type="hidden" name="id" value={t.id} />
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={t.title + " durumu"}
                        name="status"
                        className={inputClass + " max-w-48"}
                        defaultValue={t.status}
                      >
                        <Options labels={WORK_STATUS_LABELS} />
                      </select>
                      <Button variant="secondary">Durumu güncelle</Button>
                    </div>
                  </ActionForm>
                  <Disclosure title="Düzenle">
                    <TaskForm task={t} members={members} leads={leads} />
                  </Disclosure>
                </Card>
              ))}
            </div>
          </section>
        ))}
        {!rows.length && <EmptyState>Bu seçimde görev yok.</EmptyState>}
      </div>
    </>
  );
}
