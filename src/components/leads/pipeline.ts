import type { LeadRow } from "@/lib/queries/leads";
import { fmtMoney } from "@/lib/format";
export function proposalTotal(
  rows: LeadRow[],
  base: string,
  rates: Record<string, number>,
) {
  const totals = new Map<string, number>([[base, 0]]);
  for (const { sponsorship: s } of rows) {
    if (s?.proposedAmount == null) continue;
    const rate = s.currency === base ? 1 : rates[s.currency];
    const convertible = Number.isFinite(rate) && rate > 0;
    const currency = convertible ? base : s.currency;
    totals.set(
      currency,
      (totals.get(currency) ?? 0) + s.proposedAmount * (convertible ? rate : 1),
    );
  }
  return [...totals].map(([c, a]) => fmtMoney(a, c)).join(" + ");
}
