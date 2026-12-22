"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { syncNow } from "./actions";

export interface SyncInfo {
  at: string | null;
  stale: boolean;
  /** One line per sheet that could not be applied. */
  errors: { label: string; message: string; drop: boolean }[];
}

function ago(at: string, now: number) {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60_000));
  if (minutes < 1) return "az önce";
  if (minutes < 60) return minutes + " dk önce";
  const hours = Math.round(minutes / 60);
  return hours < 24 ? hours + " saat önce" : Math.round(hours / 24) + " gün önce";
}

export function SyncStatus({ info }: { info: SyncInfo }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const tried = useRef(false);
  const run = (options: { auto?: boolean; force?: boolean }) =>
    start(async () => {
      setFailed(false);
      try {
        await syncNow(options);
      } catch {
        setFailed(true);
      }
      setNow(Date.now());
    });
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!info.stale || tried.current) return;
    tried.current = true;
    run({ auto: true });
  }, [info.stale]);
  return (
    <div className="rounded-md border border-black/10 p-2 text-xs dark:border-white/10" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <span className="opacity-70">
          {pending
            ? "Drive okunuyor…"
            : info.at && now
              ? "Drive · " + ago(info.at, now)
              : "Drive"}
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={() => run({})}
          className="rounded px-1.5 py-0.5 font-medium underline-offset-2 hover:underline disabled:opacity-40"
        >
          Eşitle
        </button>
      </div>
      {failed && <p className="mt-1 text-red-600 dark:text-red-300">Eşitlenemedi. Tekrar deneyin.</p>}
      {!pending &&
        info.errors.map((e) => (
          <div key={e.label} className="mt-1 text-amber-700 dark:text-amber-300">
            {e.label}: {e.message}
            {e.drop && (
              <button type="button" className="ml-1 underline" onClick={() => run({ force: true })}>
                Yine de uygula
              </button>
            )}
          </div>
        ))}
    </div>
  );
}
