// Turns a Telegram message into a typed command. Pure: no DB access.
import type { Channel } from "@/lib/domain/constants";
import { fold } from "./match";

/** Keys are folded, so "E-posta" arrives as "e posta". */
const CHANNEL_ALIASES: Record<string, Channel> = {
  mail: "email",
  email: "email",
  "e mail": "email",
  eposta: "email",
  "e posta": "email",
  wa: "whatsapp",
  whatsapp: "whatsapp",
  tg: "telegram",
  telegram: "telegram",
  li: "linkedin",
  linkedin: "linkedin",
  x: "x",
  tel: "phone",
  telefon: "phone",
};

export const parseChannel = (word: string): Channel | null => CHANNEL_ALIASES[fold(word)] ?? null;

export type Command =
  | { type: "help" }
  | { type: "today" }
  | { type: "overdue" }
  | { type: "tasks" }
  | { type: "search"; query: string }
  | { type: "sent"; name: string; channel: Channel }
  | { type: "reply"; name: string; channel: Channel | null }
  | { type: "snooze"; name: string; days: number }
  /** `words` still holds both the member name and the task text: splitting needs the member list. */
  | { type: "task"; words: string[]; dueDate: string | null }
  | { type: "done"; taskId: number }
  | { type: "choose"; n: number }
  | { type: "invalid"; usage: string };

export const USAGE = {
  sent: "/yazdim <isim> <kanal>",
  reply: "/donus <isim> [kanal]",
  snooze: "/ertele <isim> <gün: 1-90>",
  task: "/gorev <üye> <metin> [YYYY-MM-DD]",
  done: "/tamam <görev no>",
  choose: "/sec <numara>",
  search: "/ara <isim>",
} as const;

const invalid = (usage: string): Command => ({ type: "invalid", usage });

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

const positiveInt = (s: string) => (/^#?\d{1,9}$/.test(s) ? Number(s.replace("#", "")) || null : null);

export function parseCommand(message: string): Command {
  const [head = "", ...words] = message.trim().split(/\s+/);
  if (!head.startsWith("/")) return { type: "help" };
  // Accept "/görev" as well as "/gorev", and the "@BotName" suffix.
  const command = fold(head.slice(1).split("@")[0]);
  const last = words.at(-1) ?? "";
  const rest = words.slice(0, -1).join(" ");

  switch (command) {
    case "bugun":
      return { type: "today" };
    case "gecikenler":
      return { type: "overdue" };
    case "gorevler":
      return { type: "tasks" };
    case "ara":
      return words.length ? { type: "search", query: words.join(" ") } : invalid(USAGE.search);
    case "yazdim": {
      const channel = parseChannel(last);
      return channel && rest ? { type: "sent", name: rest, channel } : invalid(USAGE.sent);
    }
    case "donus": {
      if (!words.length) return invalid(USAGE.reply);
      const channel = words.length > 1 ? parseChannel(last) : null;
      return { type: "reply", name: channel ? rest : words.join(" "), channel };
    }
    case "ertele": {
      const days = positiveInt(last);
      return days && days <= 90 && rest ? { type: "snooze", name: rest, days } : invalid(USAGE.snooze);
    }
    case "gorev": {
      const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(last);
      if (hasDate && !isRealDate(last)) return invalid(USAGE.task);
      const text = hasDate ? words.slice(0, -1) : words;
      return text.length >= 2 ? { type: "task", words: text, dueDate: hasDate ? last : null } : invalid(USAGE.task);
    }
    case "tamam": {
      const taskId = words.length === 1 ? positiveInt(last) : null;
      return taskId ? { type: "done", taskId } : invalid(USAGE.done);
    }
    case "sec": {
      const n = words.length === 1 ? positiveInt(last) : null;
      return n ? { type: "choose", n } : invalid(USAGE.choose);
    }
    default:
      return { type: "help" };
  }
}
