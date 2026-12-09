import { expect, it } from "vitest";
import { proposalTotal } from "./pipeline";
import { fmtMoney } from "@/lib/format";
import type { LeadRow } from "@/lib/queries/leads";
it("converts proposals to the base currency and preserves unpriced currencies", () => {
  const rows = ["EUR", "USD", "TRY"].map((currency) => ({
    sponsorship: { currency, proposedAmount: 10 },
  })) as LeadRow[];
  expect(proposalTotal(rows, "USD", { EUR: 1.2 })).toBe(
    fmtMoney(22, "USD") + " + " + fmtMoney(10, "TRY"),
  );
});
