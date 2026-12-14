"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import type { searchWorkspace } from "@/lib/queries/ops";

type Result = Awaited<ReturnType<typeof searchWorkspace>>[number];
const shortcuts = [
  {
    id: 1,
    kind: "İşlem",
    title: "Yeni kayıt",
    detail: null,
    href: "/leads/new",
  },
  {
    id: 2,
    kind: "İşlem",
    title: "Yeni görev",
    detail: null,
    href: "/tasks?new=1",
  },
  { id: 3, kind: "İşlem", title: "Bugün", detail: null, href: "/today" },
];

export function CommandPalette({ close }: { close: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<{
    query: string;
    results: Result[];
    error?: boolean;
  }>();
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          "/api/search?" + new URLSearchParams({ q: term }),
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (!res.ok) throw new Error();
        const results: Result[] = await res.json();
        if (!controller.signal.aborted) setResponse({ query: term, results });
      } catch {
        if (!controller.signal.aborted)
          setResponse({ query: term, results: [], error: true });
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);
  const current = term && response?.query === term ? response : null;
  const actions = shortcuts.filter((item) =>
    item.title.toLocaleLowerCase("tr").includes(term.toLocaleLowerCase("tr")),
  );
  const options = [...(current?.results ?? []), ...actions];
  const selected = Math.max(0, Math.min(index, options.length - 1));
  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  function choose(href: string) {
    close();
    router.push(href);
  }
  return (
    <Modal
      title="Genel arama"
      onClose={close}
      className="fixed inset-x-0 top-[8dvh] mx-auto w-[min(38rem,94vw)] max-w-none rounded-xl border border-black/15 p-0 dark:border-white/20"
    >
      <div className="flex items-center gap-2 border-b border-black/10 p-3 dark:border-white/10">
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label="Kayıt, kişi veya görev ara"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={
            options.length ? "command-result-" + selected : undefined
          }
          placeholder="Kayıt, kişi veya görev ara…"
          maxLength={160}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-2 text-base outline-offset-2"
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !options.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setIndex(
                (selected + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
                  options.length,
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(options[selected].href);
            }
          }}
        />
        <button onClick={close} className="rounded-md px-2 py-2 text-sm">
          Kapat
        </button>
      </div>
      <p role="status" className="px-4 pt-3 text-xs opacity-70">
        {!term
          ? "Hızlı işlemler"
          : !current
            ? "Aranıyor…"
            : current.error
              ? "Arama tamamlanamadı."
              : options.length
                ? options.length + " sonuç"
                : "Sonuç bulunamadı."}
      </p>
      <ul
        role="listbox"
        id="command-results"
        aria-label="Arama sonuçları"
        ref={list}
        className="max-h-[58dvh] overflow-y-auto p-2"
      >
        {options.map((option, i) => (
          <li
            id={"command-result-" + i}
            key={option.kind + option.id}
            role="option"
            aria-selected={i === selected}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(option.href)}
            className={
              "flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10 " +
              (i === selected ? "bg-black/5 dark:bg-white/10" : "")
            }
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{option.title}</div>
              {option.detail && (
                <div className="truncate text-xs opacity-65">
                  {option.detail}
                </div>
              )}
            </div>
            <span className="shrink-0 text-xs opacity-65">{option.kind}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
