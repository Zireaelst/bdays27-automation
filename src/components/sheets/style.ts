import { statusPhase } from "@/lib/sync/parse";
import { fold } from "@/lib/import/normalize";

/** Tab colours, close to the ones used in Drive. Unknown (new) tabs get one from the rest. */
const TAB_COLORS: Record<string, string> = {
  "tr borsalari": "#3b6fd4",
  "banka ve odeme": "#1f9d92",
  "2026 sponsorlari": "#d9940a",
  "global projeler": "#8b5cf6",
  trade: "#d6457a",
  ai: "#1a9fd0",
  medya: "#ea6a2c",
  urun: "#93a53a",
  "turkiye sirketleri": "#4f6ef7",
  "girisim ve fonlar": "#2fa35c",
  "global sirketler": "#7c8aa0",
};
const SPARE = ["#c2410c", "#0e7490", "#a21caf", "#4d7c0f", "#b45309"];
export function tabColor(tab: string) {
  const key = fold(tab);
  return (
    TAB_COLORS[key] ??
    SPARE[[...key].reduce((n, c) => n + c.charCodeAt(0), 0) % SPARE.length]
  );
}

/** Same meaning as the colour legend in Drive: yellow = in progress, red = no, green = yes. */
export function statusStyle(status: string) {
  if (fold(status) === "yazilmayacak")
    return { row: "opacity-55", pill: "bg-zinc-400 text-black" };
  return {
    todo: { row: "", pill: "bg-black/5 dark:bg-white/10" },
    sent: { row: "bg-yellow-400/15", pill: "bg-yellow-300 text-black" },
    talking: { row: "bg-yellow-400/15", pill: "bg-yellow-300 text-black" },
    yes: { row: "bg-green-500/15", pill: "bg-green-400 text-black" },
    no: { row: "bg-red-500/15", pill: "bg-red-400 text-black" },
  }[statusPhase(status)];
}
