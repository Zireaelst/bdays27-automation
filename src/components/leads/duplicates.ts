import { fold } from "@/lib/import/normalize";

type IdentityContact = {
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  telegram?: string | null;
};
export type Identity = {
  id?: number;
  name: string;
  contacts: IdentityContact[];
};
export type Candidate = Identity & { id: number; archived: boolean };
export type Duplicate = {
  id: number;
  name: string;
  archived: boolean;
  reasons: string[];
};

function nameKey(name: string) {
  const folded = fold(name);
  return folded
    .replace(
      /(?:^|\s)(?:(?:labs?|incorporated|inc|limited|ltd|llc|corp|corporation|gmbh|a s|sti)(?:\s|$))+$/u,
      "",
    )
    .replaceAll(" ", "");
}

// One insertion, deletion, substitution or adjacent transposition in a longer name.
function similar(a: string, b: string) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1)
    return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

function identityKeys(input: Identity) {
  const email = new Set<string>(),
    phone = new Set<string>(),
    telegram = new Set<string>();
  for (const c of input.contacts) {
    if (c.email?.trim()) email.add(c.email.trim().toLowerCase());
    for (const raw of [c.phone, c.whatsapp]) {
      const digits = raw?.replace(/\D/g, "").replace(/^00/, "");
      if (digits && digits.length >= 7)
        phone.add(/^05\d{9}$/.test(digits) ? "90" + digits.slice(1) : digits);
    }
    const handle = c.telegram
      ?.trim()
      .match(
        /^(?:(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/|@)?([a-z0-9_]+)\/?$/i,
      )?.[1];
    if (handle) telegram.add(handle.toLowerCase());
  }
  return { name: nameKey(input.name), email, phone, telegram };
}

export function findDuplicates(
  subject: Identity,
  candidates: Candidate[],
): Duplicate[] {
  const mine = identityKeys(subject);
  const result: Duplicate[] = [];
  for (const c of candidates) {
    if (subject.id === c.id) continue;
    const other = identityKeys(c);
    const reasons: string[] = [];
    if (similar(mine.name, other.name)) reasons.push("Benzer ad");
    for (const [k, label] of [
      ["email", "Aynı e-posta"],
      ["phone", "Aynı telefon"],
      ["telegram", "Aynı Telegram"],
    ] as const) {
      if ([...other[k]].some((v) => mine[k].has(v))) reasons.push(label);
    }
    if (reasons.length)
      result.push({ id: c.id, name: c.name, archived: c.archived, reasons });
  }
  return result.sort(
    (a, b) =>
      b.reasons.length - a.reasons.length ||
      a.name.localeCompare(b.name, "tr") ||
      a.id - b.id,
  );
}
