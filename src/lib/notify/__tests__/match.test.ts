import { describe, expect, it } from "vitest";
import { findMatches, fold, matchScore } from "../match";

const leads = [
  { id: 1, names: ["Dr. Selin Aydın", "Fictional University"] },
  { id: 2, names: ["Nebula Chain Labs", "Elif K."] },
  { id: 3, names: ["Chain Gazette"] },
  { id: 4, names: ["Kite Wallet", "Sara M."] },
  { id: 5, names: ["İstanbul Web3 Community"] },
];
const ids = (q: string) => findMatches(q, leads).matches.map((m) => m.id);

describe("fold", () => {
  it("ignores case, Turkish letters and punctuation", () => {
    expect(fold("  Dr. Selin AYDIN ")).toBe("dr selin aydin");
    expect(fold("İstanbul Çığ")).toBe("istanbul cig");
  });
});

describe("findMatches", () => {
  it("is diacritics-insensitive", () => {
    expect(ids("aydin")).toEqual([1]);
    expect(ids("istanbul")).toEqual([5]);
  });
  it("matches prefixes, joined words and contact names", () => {
    expect(ids("neb")).toEqual([2]);
    expect(ids("kitewallet")).toEqual([4]);
    expect(ids("sara")).toEqual([4]);
  });
  it("reports every tie as ambiguous", () => {
    const r = findMatches("chain", leads);
    expect(r.matches.map((m) => m.id)).toEqual([2, 3]);
    expect(r.confident).toBe(false);
  });
  it("prefers a stronger match over a weaker one", () => {
    expect(findMatches("chain gazette", leads)).toMatchObject({ confident: true, score: 4 });
  });
  it("tolerates a typo but is never confident about it", () => {
    const r = findMatches("nebla", leads);
    expect(r.matches.map((m) => m.id)).toEqual([2]);
    expect(r.confident).toBe(false);
  });
  it("returns nothing for unrelated or very short typos", () => {
    expect(ids("zzzz")).toEqual([]);
    expect(ids("kot")).toEqual([]);
    expect(matchScore("", "Kite")).toBe(0);
  });
});
