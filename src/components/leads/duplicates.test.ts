import { expect, it } from "vitest";
import { findDuplicates, type Candidate } from "./duplicates";
const company = (name: string, id = 1): Candidate => ({
  id,
  name,
  contacts: [],
  archived: false,
});
it("folds case, Turkish diacritics and repeated trailing corporate suffixes", () => {
  expect(
    findDuplicates(company("IŞIK Labs, Inc.", 3), [company("İşık Ltd.")])[0]
      ?.reasons,
  ).toEqual(["Benzer ad"]);
});
it("recognizes a typo in a longer name but keeps short names and interior suffixes distinct", () => {
  expect(
    findDuplicates(company("Nebulia", 3), [company("Nebula")]),
  ).toHaveLength(1);
  expect(findDuplicates(company("Marco", 3), [company("Marta")])).toEqual([]);
  expect(findDuplicates(company("Labs Alpha", 3), [company("Alpha")])).toEqual(
    [],
  );
});
it("checks every contact, matches cross-field phones and explains each reason once", () => {
  const a = {
    ...company("Alpha", 3),
    contacts: [
      {
        email: " Hi@Co.io ",
        phone: "0532 123 4567",
        telegram: "https://t.me/team_X/",
      },
    ],
  };
  const b = {
    ...company("Other"),
    archived: true,
    contacts: [
      {},
      { email: "hi@co.io", whatsapp: "0090 532 1234567", telegram: "@TEAM_x" },
    ],
  };
  expect(findDuplicates(a, [a, b])).toEqual([
    {
      id: 1,
      name: "Other",
      archived: true,
      reasons: ["Aynı e-posta", "Aynı telefon", "Aynı Telegram"],
    },
  ]);
});
it("ignores blank values, suffix-only names and unrelated short phone fragments", () => {
  const a = {
    ...company("Labs", 2),
    contacts: [{ email: " ", phone: "-123", telegram: "@" }],
  };
  expect(findDuplicates(a, [{ ...a, id: 4, name: "Ltd" }])).toEqual([]);
});
