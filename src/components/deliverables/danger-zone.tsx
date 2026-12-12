"use client";
import { useState, useTransition } from "react";
import { clearDemoData, type ResetResult } from "@/app/settings/reset/actions";
import { Button, Card, inputClass } from "@/components/ui/primitives";

const opts = [
  ["keepTemplates", "Mesaj şablonlarını koru", true],
  ["keepTierPresets", "Paket şablonlarını koru", true],
  ["keepSettings", "Ayarları koru (etkinlik tarihi, hedefler, kurlar)", true],
] as const;

export function DangerZone() {
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<ResetResult | null>(null);
  const ready = typed.trim().toLocaleUpperCase("tr") === "SİL";
  return (
    <Card className="border-red-500/40">
      <h2 className="font-semibold text-red-700 dark:text-red-300">Tehlikeli bölge · Demo veriyi temizle</h2>
      <p className="mt-1 text-sm opacity-75">
        Tüm kayıtlar, iletişim geçmişi, görevler, toplantılar, oturumlar, lojistik, teslimatlar, aktivite günlüğü, bildirimler ve ekip üyeleri silinir. Önce veritabanının yedeği alınır; yedek alınamazsa hiçbir şey silinmez.
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          setResult(null);
          start(async () => {
            const r = await clearDemoData(data);
            setResult(r);
            if (!r.error) {
              setTyped("");
              form.reset();
            }
          });
        }}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <div className="space-y-1.5">
            {opts.map(([name, label, on]) => (
              <label key={name} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name={name} defaultChecked={on} /> {label}
              </label>
            ))}
          </div>
          <label className="grid max-w-xs gap-1.5 text-sm">
            <span className="font-medium">Onay için <strong>SİL</strong> yazın</span>
            <input name="confirm" autoComplete="off" className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <Button variant="danger" disabled={!ready}>{pending ? "Temizleniyor…" : "Tüm veriyi sil"}</Button>
        </fieldset>
      </form>
      {result && (
        <p role={result.error ? "alert" : "status"} className={"mt-3 text-sm " + (result.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300")}>
          {result.error ?? <>Veri temizlendi. Yedek: <code className="break-all">{result.backup}</code></>}
        </p>
      )}
    </Card>
  );
}
