import type { Contact } from "@/lib/db/schema";
export const channelMarks = {
  email: "✉",
  whatsapp: "WA",
  telegram: "TG",
  linkedin: "in",
  x: "𝕏",
  phone: "☎",
  in_person: "◎",
  other: "•",
};
export function contactLinks(c?: Contact) {
  if (!c) return [];
  const social = (
    raw: string | null,
    domain: string,
    path = "",
    alternatives: string[] = [],
  ) => {
    if (!raw?.trim()) return null;
    const s = raw.trim();
    if (/^(https?:\/\/|www\.)/i.test(s) || s.startsWith(domain + "/")) {
      try {
        const url = new URL(s.startsWith("http") ? s : "https://" + s);
        return [domain, ...alternatives].includes(
          url.hostname.replace(/^www\./, ""),
        )
          ? url.href
          : null;
      } catch {
        return null;
      }
    }
    return /^[\w.@-]+$/.test(s)
      ? "https://" +
          domain +
          "/" +
          path +
          encodeURIComponent(s.replace(/^@/, ""))
      : null;
  };
  const digits = c.whatsapp?.replace(/\D/g, "");
  return (
    [
      ["email", c.email && "mailto:" + c.email],
      ["whatsapp", digits && "https://wa.me/" + digits],
      ["telegram", social(c.telegram, "t.me")],
      ["linkedin", social(c.linkedin, "linkedin.com", "in/")],
      ["x", social(c.x, "x.com", "", ["twitter.com"])],
      ["phone", c.phone && "tel:" + c.phone],
    ] as const
  ).filter((v): v is [(typeof v)[0], string] => Boolean(v[1]));
}
