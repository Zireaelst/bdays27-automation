import type { LeadRow } from "@/lib/queries/leads";
import { STAGE_LABELS, type Stage } from "@/lib/domain/constants";

export type Params = Record<string, string | string[] | undefined>;
export const param = (p: Params, k: string) =>
  typeof p[k] === "string" ? p[k] : "";
export const urgencyLabels = {
  overdue: "Gecikti",
  today: "Bugün",
  soon: "Yakında",
  later: "Daha sonra",
  none: "Planlanmadı",
};
export const sorts = {
  name: "Ad",
  stage: "Aşama",
  owner: "Sorumlu",
  lastContactAt: "Son temas",
  lastReplyAt: "Son dönüş",
  nextFollowUpAt: "Sonraki takip",
};

export function selectRows(rows: LeadRow[], p: Params) {
  const fold = (s: string) =>
    s
      .toLocaleLowerCase("tr")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("ı", "i");
  const needle = fold(param(p, "q").trim());
  const archive = param(p, "archived");
  const result = rows.filter(({ lead, people, urgency }) => {
    if (archive !== "all" && lead.archived !== (archive === "yes"))
      return false;
    if (p.owner && (lead.ownerId?.toString() ?? "none") !== p.owner)
      return false;
    if (
      (p.urgency && p.urgency !== urgency) ||
      (p.tag && !lead.tags.includes(param(p, "tag")))
    )
      return false;
    if (
      (["kind", "stage", "priority", "sponsorType"] as const).some(
        (k) => p[k] && lead[k] !== p[k],
      )
    )
      return false;
    return (
      !needle ||
      [
        lead.name,
        lead.company,
        ...people.flatMap((c) => [
          c.name,
          c.email,
          c.role,
          c.phone,
          c.whatsapp,
          c.telegram,
          c.linkedin,
          c.x,
        ]),
      ].some((s) => s && fold(s).includes(needle))
    );
  });
  const key = Object.hasOwn(sorts, param(p, "sort"))
    ? (param(p, "sort") as keyof typeof sorts)
    : "name";
  const value = (r: LeadRow) =>
    key === "owner"
      ? r.owner
      : key === "stage"
        ? STAGE_LABELS[r.lead.stage as Stage]
        : r.lead[key];
  return result.sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (!x || !y) return Number(!x) - Number(!y) || a.lead.id - b.lead.id;
    return (
      x.localeCompare(y, "tr") * (p.dir === "desc" ? -1 : 1) ||
      a.lead.id - b.lead.id
    );
  });
}
export function queryLink(
  path: string,
  p: Params,
  patch: Record<string, string>,
) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...patch }))
    if (typeof v === "string" && v) query.set(k, v);
  return path + "?" + query.toString();
}
