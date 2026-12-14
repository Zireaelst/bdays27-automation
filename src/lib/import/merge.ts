import type { DedupeMode } from "./fields";

const isEmpty = (v: unknown) =>
  v === null ||
  v === undefined ||
  v === "" ||
  (Array.isArray(v) && v.length === 0);

/**
 * Which incoming values should be written onto an existing row?
 * Blank incoming cells never erase data. "fill" only writes into empty fields.
 */
export function mergePatch<T extends object>(
  existing: object,
  incoming: T,
  mode: Exclude<DedupeMode, "skip">,
): Partial<T> {
  const current = existing as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(incoming).filter(([key, value]) => {
      if (isEmpty(value)) return false;
      if (mode === "fill") return isEmpty(current[key]);
      return JSON.stringify(current[key]) !== JSON.stringify(value);
    }),
  ) as Partial<T>;
}
