"use client";
import { useState, useTransition } from "react";
import { applyPackageChecklist } from "@/app/deliverables/apply-actions";
import { Button } from "@/components/ui/primitives";

export function ApplyChecklistButton({ leadId, tierLabel, pending: missing }: { leadId: number; tierLabel: string | null; pending: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  return (
    <div className="mt-3 space-y-1.5 rounded-lg border border-black/10 p-3 text-sm dark:border-white/15">
      {!tierLabel ? (
        <p className="opacity-65">Paket seçilince paket checklist’i uygulanabilir.</p>
      ) : missing > 0 ? (
        <p>{tierLabel} paketinde henüz uygulanmamış <strong>{missing}</strong> kalem var.</p>
      ) : (
        <p className="opacity-65">{tierLabel} paketinin tüm kalemleri uygulanmış.</p>
      )}
      <Button
        type="button"
        variant="secondary"
        disabled={busy || !tierLabel || missing === 0}
        onClick={() =>
          start(async () => {
            const r = await applyPackageChecklist(leadId);
            setMsg(r.error ? { error: true, text: r.error } : { error: false, text: r.created ? `${r.created} kalem eklendi.` : "Eklenecek yeni kalem yok." });
          })
        }
      >
        Paket checklist&rsquo;ini uygula
      </Button>
      {msg && <p role={msg.error ? "alert" : "status"} className={msg.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}>{msg.text}</p>}
    </div>
  );
}
