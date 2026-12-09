"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { moveCard } from "@/app/pipeline/[kind]/actions";
import type { LeadKind, Stage } from "@/lib/domain/constants";

type Column = {
  stage: Stage;
  header: ReactNode;
  cards: { id: number; body: ReactNode }[];
};
export function DragBoard({
  kind,
  columns,
}: {
  kind: LeadKind;
  columns: Column[];
}) {
  const [over, setOver] = useState(""),
    [error, setError] = useState("");
  const draggedId = useRef<number | null>(null);
  const [pending, start] = useTransition();
  function drop(stage: Stage) {
    const id = draggedId.current;
    setOver("");
    draggedId.current = null;
    if (
      id === null ||
      pending ||
      columns.find((c) => c.stage === stage)?.cards.some((c) => c.id === id)
    )
      return;
    setError("");
    start(async () => {
      try {
        await moveCard(id, kind, stage);
      } catch {
        setError("Aşama güncellenemedi. Sayfayı yenileyip tekrar deneyin.");
      }
    });
  }
  return (
    <>
      {error && (
        <p role="alert" className="mb-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <div aria-busy={pending} className="flex gap-3 overflow-x-auto pb-4">
        {columns.map((col) => (
          <section
            key={col.stage}
            onDragOver={(e) => {
              if (draggedId.current !== null) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setOver(col.stage);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(col.stage);
            }}
            className={
              "min-h-64 w-60 shrink-0 rounded-xl border p-3 " +
              (over === col.stage
                ? "border-blue-500 bg-blue-500/10"
                : "border-current/10 bg-current/[.025]")
            }
          >
            {col.header}
            <div className="mt-3 space-y-2">
              {col.cards.map((c) => (
                <article
                  key={c.id}
                  draggable={!pending}
                  onDragStart={(e) => {
                    draggedId.current = c.id;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(c.id));
                  }}
                  onDragEnd={() => {
                    draggedId.current = null;
                    setOver("");
                  }}
                  className="cursor-grab space-y-2 rounded-lg border border-current/10 bg-background p-3 shadow-sm active:cursor-grabbing"
                >
                  {c.body}
                </article>
              ))}
              {!col.cards.length && (
                <div className="rounded-md border border-dashed border-current/15 p-3 text-center text-xs opacity-60">
                  Kayıt yok
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
