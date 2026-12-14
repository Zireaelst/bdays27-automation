import { z } from "zod";
import {
  SPONSOR_TYPES,
  STAGE_LABELS,
  type Stage,
} from "@/lib/domain/constants";

const stages = Object.keys(STAGE_LABELS) as [Stage, ...Stage[]];
const id = z.number().int().positive();
const tag = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((t) => !t.includes(","), "Etiket virgül içeremez.");
const ids = z
  .array(id)
  .min(1)
  .max(1000)
  .transform((list) => [...new Set(list)]);

export const bulkSchema = z.discriminatedUnion("action", [
  z.object({ ids, action: z.literal("owner"), ownerId: id.nullable() }),
  z.object({ ids, action: z.literal("stage"), stage: z.enum(stages) }),
  z.object({
    ids,
    action: z.literal("sponsorType"),
    sponsorType: z.enum(SPONSOR_TYPES).nullable(),
  }),
  z.object({ ids, action: z.literal("addTag"), tag }),
  z.object({ ids, action: z.literal("removeTag"), tag }),
  z.object({ ids, action: z.literal("archive"), archived: z.boolean() }),
]);
export type BulkInput = z.input<typeof bulkSchema>;

/** The kind every selected lead has, or null when empty or mixed. */
export function sharedKind<K extends string>(rows: { kind: K }[]): K | null {
  const first = rows[0]?.kind;
  return first && rows.every((r) => r.kind === first) ? first : null;
}

/** Selected ids restricted to what is on screen, so hidden rows are never changed. */
export const visibleSelection = (
  selected: ReadonlySet<number>,
  visible: number[],
) => visible.filter((i) => selected.has(i));

export function toggle(selected: ReadonlySet<number>, id: number) {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

export const addTag = (tags: string[], tag: string) =>
  tags.includes(tag) ? tags : [...tags, tag];
export const removeTag = (tags: string[], tag: string) =>
  tags.includes(tag) ? tags.filter((t) => t !== tag) : tags;

export function bulkMessage(updated: number, selected: number) {
  const same = selected - updated;
  return (
    updated +
    " kayıt güncellendi" +
    (same ? " (" + same + " kayıtta değişiklik gerekmedi)" : "")
  );
}
