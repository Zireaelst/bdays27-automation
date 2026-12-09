import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison that fails closed when the expected secret is unset. */
export function secretMatches(received: string | null, expected: string | undefined): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
