"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { NAV } from "./nav";
import { CommandPalette } from "./command-palette";
import { Modal } from "./modal";
import { SyncStatus, type SyncInfo } from "@/components/sheets/sync-status";
import "./shell.css";

type Counts = { followUps: number; overdueTasks: number };
const groups = [...new Set(NAV.map((n) => n.group))];

function Navigation({ pathname, counts, close }: { pathname: string; counts: Counts; close?: () => void }) {
  return (
    <>
      <nav aria-label="Ana gezinme" className="space-y-4">
        {groups.map((group) => (
          <section key={group}>
            <h2 className="mb-1 px-2 text-[11px] uppercase tracking-wide opacity-60">{group}</h2>
            {NAV.filter((n) => n.group === group).map((n) => {
              const active = pathname === n.href || (n.href !== "/" && n.href !== "/pipeline" && pathname.startsWith(n.href + "/"));
              const badge =
                n.href === "/tasks"
                  ? counts.overdueTasks
                  : ["/today", "/followups"].includes(n.href)
                    ? counts.followUps
                    : null;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={close}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between rounded-md px-2 py-1.5 text-sm ${active ? "bg-black/5 dark:bg-white/10 font-medium" : "hover:bg-black/5 dark:hover:bg-white/5"}`}
                >
                  {n.label}
                  {badge !== null && (
                    <span
                      className="rounded-full bg-black/5 px-2 text-xs tabular-nums dark:bg-white/10"
                      aria-label={badge + (n.href === "/tasks" ? " geciken görev" : " geciken takip")}
                    >
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </section>
        ))}
      </nav>
      <div className="mt-6 border-t border-black/10 pt-3 dark:border-white/10">
        <LogoutButton className="w-full justify-start" />
      </div>
    </>
  );
}
function Brand() {
  return (
    <div>
      <div className="text-sm font-semibold">Blockchain Days 2027</div>
      <div className="text-xs opacity-60">Outreach paneli</div>
    </div>
  );
}
function Shell({ pathname, counts, sync }: { pathname: string; counts: Counts; sync: SyncInfo | null }) {
  const [overlay, setOverlay] = useState<"drawer" | "search" | null>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOverlay((view) => (view === "search" ? null : "search"));
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const resize = () => {
      if (desktop.matches) setOverlay((view) => (view === "drawer" ? null : view));
    };
    desktop.addEventListener("change", resize);
    return () => desktop.removeEventListener("change", resize);
  }, []);
  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-black/10 p-4 dark:border-white/10 md:block">
        <div className="mb-5 px-2">
          <Brand />
        </div>
        <button
          onClick={() => setOverlay("search")}
          aria-haspopup="dialog"
          className="mb-4 flex w-full items-center justify-between rounded-md border border-black/15 px-2 py-2 text-sm dark:border-white/20"
        >
          Ara <kbd className="text-xs opacity-60">⌘ / Ctrl K</kbd>
        </button>
        {sync && (
          <div className="mb-4">
            <SyncStatus info={sync} />
          </div>
        )}
        <Navigation pathname={pathname} counts={counts} />
      </aside>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-black/10 bg-background px-4 py-2 dark:border-white/10 md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <button
            className="rounded-md px-3 py-2 text-sm"
            aria-haspopup="dialog"
            onClick={() => setOverlay("search")}
          >
            Ara
          </button>
          <button
            className="rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/20"
            onClick={() => setOverlay("drawer")}
            aria-expanded={overlay === "drawer"}
            aria-haspopup="dialog"
          >
            Menü
          </button>
        </div>
      </header>
      {overlay === "search" && <CommandPalette close={() => setOverlay(null)} />}
      {overlay === "drawer" && (
        <Modal
          title="Menü"
          onClose={() => setOverlay(null)}
          className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-72 max-w-[90vw] overflow-y-auto p-4 motion-safe:animate-[drawer-in_160ms_ease-out]"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <Brand />
            <button className="p-2 text-sm" onClick={() => setOverlay(null)}>
              Kapat
            </button>
          </div>
          {sync && (
            <div className="mb-4">
              <SyncStatus info={{ ...sync, stale: false }} />
            </div>
          )}
          <Navigation pathname={pathname} counts={counts} close={() => setOverlay(null)} />
        </Modal>
      )}
    </>
  );
}
export function Sidebar({ counts, sync }: { counts: Counts; sync: SyncInfo | null }) {
  const pathname = usePathname();
  return pathname === "/login" ? null : <Shell key={pathname} pathname={pathname} counts={counts} sync={sync} />;
}
