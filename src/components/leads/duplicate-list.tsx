import Link from "next/link";
import type { Duplicate } from "./duplicates";

export function DuplicateList({ matches }: { matches: Duplicate[] }) {
  if (!matches.length)
    return <p className="text-sm opacity-65">Eşleşen kayıt bulunamadı.</p>;
  return (
    <ul className="divide-y divide-current/10">
      {matches.map((m) => (
        <li key={m.id} className="py-2 text-sm">
          <Link href={"/leads/" + m.id} className="font-medium underline">
            {m.name}
          </Link>
          {m.archived && " · Arşivde"}
          <span className="mt-0.5 block text-xs opacity-70">
            {m.reasons.join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
