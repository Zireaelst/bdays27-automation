"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { NAV } from "./nav";

export function Sidebar() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  const groups = [...new Set(NAV.map((n) => n.group))];
  return (
    <aside className="w-60 shrink-0 border-r border-black/10 dark:border-white/10 p-4 hidden md:block">
      <div className="mb-6 px-2">
        <div className="text-sm font-semibold">Blockchain Days 2027</div>
        <div className="text-xs opacity-60">Outreach paneli</div>
      </div>
      <nav className="space-y-4">
        {groups.map((g) => (
          <div key={g}>
            <div className="px-2 mb-1 text-[11px] uppercase tracking-wide opacity-50">{g}</div>
            {NAV.filter((n) => n.group === g).map((n) => {
              const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`block rounded-md px-2 py-1.5 text-sm ${active ? "bg-black/5 dark:bg-white/10 font-medium" : "opacity-80 hover:bg-black/5 dark:hover:bg-white/5"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="mt-6 border-t border-black/10 dark:border-white/10 pt-3">
        <LogoutButton className="w-full justify-start" />
      </div>
    </aside>
  );
}
