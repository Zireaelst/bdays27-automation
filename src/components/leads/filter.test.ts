import { expect, it } from "vitest";
import type { LeadRow } from "@/lib/queries/leads";
import { selectRows, queryLink } from "./filter";
function row(id: number, archived = false) {
  return {
    lead: {
      id,
      name: "Kayıt " + id,
      archived,
      ownerId: id,
      tags: ["web3"],
      lastReplyAt: id === 1 ? null : "2026-01-02",
    },
    people: [{ name: "Işıl" }],
    urgency: "today",
  } as LeadRow;
}
it("combines Turkish contact search, archive, owner, tag and urgency", () => {
  expect(
    selectRows([row(1), row(2, true)], {
      q: "ISIL",
      owner: "2",
      archived: "yes",
      tag: "web3",
      urgency: "today",
    }),
  ).toEqual([row(2, true)]);
});
it("keeps undated rows last in either direction", () => {
  for (const dir of ["asc", "desc"])
    expect(
      selectRows([row(1), row(2)], { sort: "lastReplyAt", dir })[0].lead.id,
    ).toBe(2);
});
it("retains filters in sort links", () =>
  expect(queryLink("/leads", { q: "A & B", dir: "asc" }, { dir: "desc" })).toBe(
    "/leads?q=A+%26+B&dir=desc",
  ));
