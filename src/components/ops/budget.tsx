import { fmtMoney } from "@/lib/format";

export function Budget({ approved, target, base }: { approved: number; target: number; base: string }) {
  const percent = target > 0 ? Math.round((100 * approved) / target) : null;
  return (
    <div>
      <p className="text-sm font-medium">Onaylı bütçe vs hedef</p>
      <p className="my-2">
        <strong className="text-2xl tracking-tight">{fmtMoney(approved, base)}</strong>{" "}
        <span className="text-sm opacity-70">/ {fmtMoney(target, base)}</span>
      </p>
      <div className="flex items-center gap-3">
        <progress
          className="h-2 w-full accent-emerald-600"
          value={Math.min(100, percent ?? 0)}
          max={100}
          aria-label="Bütçe hedefi ilerlemesi"
        />
        <span className="whitespace-nowrap text-xs tabular-nums">
          {percent === null ? "Hedef yok" : "%" + percent}
        </span>
      </div>
    </div>
  );
}
