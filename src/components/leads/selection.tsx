"use client";
import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { bulkUpdate } from "@/app/leads/actions";
import { Button } from "@/components/ui/primitives";
import {
  SPONSOR_TYPE_LABELS,
  STAGE_LABELS,
  stagesFor,
  type LeadKind,
  type SponsorType,
  type Stage,
} from "@/lib/domain/constants";
import type { TeamMember } from "@/lib/db/schema";
import { sharedKind, toggle, visibleSelection, type BulkInput } from "./bulk";
import { Field, Select } from "./fields";

type Row = { id: number; kind: LeadKind };
const Selection = createContext<{
  ids: number[];
  total: number;
  pending: boolean;
  toggleOne: (id: number) => void;
  toggleAll: () => void;
} | null>(null);

function useSelection() {
  const value = useContext(Selection);
  if (!value) throw new Error("BulkSelection is missing");
  return value;
}

export function SelectAll() {
  const { ids, total, pending, toggleAll } = useSelection();
  return (
    <input
      type="checkbox"
      aria-label="Sayfadaki tüm kayıtları seç"
      checked={total > 0 && ids.length === total}
      ref={(el) => {
        if (el) el.indeterminate = ids.length > 0 && ids.length < total;
      }}
      disabled={pending}
      onChange={toggleAll}
    />
  );
}

export function SelectRow({ id, name }: { id: number; name: string }) {
  const { ids, pending, toggleOne } = useSelection();
  return (
    <input
      type="checkbox"
      aria-label={name + " kaydını seç"}
      checked={ids.includes(id)}
      disabled={pending}
      onChange={() => toggleOne(id)}
    />
  );
}

export function BulkSelection({
  rows,
  members,
  tags,
  children,
}: {
  rows: Row[];
  members: TeamMember[];
  tags: string[];
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [owner, setOwner] = useState("");
  const [sponsorType, setSponsorType] = useState("");
  const [stage, setStage] = useState("");
  const [tag, setTag] = useState("");
  const [result, setResult] = useState<{
    text: string;
    failed?: boolean;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const visible = rows.map((r) => r.id);
  const ids = visibleSelection(selected, visible);
  const kind = sharedKind(rows.filter((r) => ids.includes(r.id)));
  const stages: readonly Stage[] = kind ? stagesFor(kind) : [];
  // A stage picked for one kind must not be sent for another.
  const chosenStage = stages.find((s) => s === stage);

  function run(input: BulkInput) {
    setResult(null);
    startTransition(async () => {
      try {
        const text = await bulkUpdate(input);
        setResult({ text });
        setSelected(new Set());
      } catch {
        setResult({
          text: "Güncelleme yapılamadı. Sayfayı yenileyip tekrar deneyin.",
          failed: true,
        });
      }
    });
  }

  return (
    <Selection.Provider
      value={{
        ids,
        total: visible.length,
        pending,
        toggleOne: (id) => {
          setResult(null);
          setSelected(toggle(new Set(ids), id));
        },
        toggleAll: () => {
          setResult(null);
          setSelected(new Set(ids.length === visible.length ? [] : visible));
        },
      }}
    >
      {result && (
        <p
          role={result.failed ? "alert" : "status"}
          className={
            "mb-3 text-sm font-medium " +
            (result.failed
              ? "text-red-600"
              : "text-green-700 dark:text-green-400")
          }
        >
          {result.text}
        </p>
      )}
      {ids.length > 0 && (
        <fieldset
          disabled={pending}
          className="mb-3 space-y-3 rounded-xl border border-current/20 p-3"
        >
          <legend className="px-1 text-sm font-semibold">
            {ids.length} kayıt seçildi
          </legend>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Yeni sorumlu"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              empty="Seçin"
              options={{
                none: "Atanmamış",
                ...Object.fromEntries(
                  members.filter((m) => m.active).map((m) => [m.id, m.name]),
                ),
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!owner}
              onClick={() =>
                run({
                  ids,
                  action: "owner",
                  ownerId: owner === "none" ? null : Number(owner),
                })
              }
            >
              Sorumluyu değiştir
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Sponsor türü"
              value={sponsorType}
              onChange={(e) => setSponsorType(e.target.value)}
              empty="Seçin"
              options={{ none: "— (boş)", ...SPONSOR_TYPE_LABELS }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!sponsorType}
              onClick={() =>
                run({
                  ids,
                  action: "sponsorType",
                  sponsorType:
                    sponsorType === "none"
                      ? null
                      : (sponsorType as SponsorType),
                })
              }
            >
              Türü değiştir
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Yeni aşama"
              value={chosenStage ?? ""}
              onChange={(e) => setStage(e.target.value)}
              disabled={!kind}
              empty="Seçin"
              options={Object.fromEntries(
                stages.map((s) => [s, STAGE_LABELS[s]]),
              )}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!chosenStage}
              onClick={() =>
                chosenStage && run({ ids, action: "stage", stage: chosenStage })
              }
            >
              Aşamayı değiştir
            </Button>
            {!kind && (
              <span className="text-xs opacity-65">
                Aşama için aynı türden kayıtlar seçin.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field
              label="Etiket"
              list="bulk-tags"
              maxLength={100}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />
            <datalist id="bulk-tags">
              {tags.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            {(["addTag", "removeTag"] as const).map((action) => (
              <Button
                key={action}
                type="button"
                variant="secondary"
                disabled={!tag.trim() || tag.includes(",")}
                onClick={() => run({ ids, action, tag })}
              >
                {action === "addTag" ? "Etiket ekle" : "Etiketi kaldır"}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => run({ ids, action: "archive", archived: true })}
            >
              Arşivle
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => run({ ids, action: "archive", archived: false })}
            >
              Arşivden çıkar
            </Button>
          </div>
        </fieldset>
      )}
      {children}
    </Selection.Provider>
  );
}
