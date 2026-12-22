import { describe, expect, it } from "vitest";
import { contactValue, parseSource } from "../parse";

const head = ["Kurum", "Tür", "İletişim Kişisi", "Ünvan", "İletişim", "Yedek İletişim", "İletişime Geçen", "Durum", "Not", null, "Durum Renkleri"];

describe("parseSource", () => {
  it("reads every list tab and ignores the archive, empty rows and the legend", () => {
    const records = parseSource("sponsors", [
      {
        sheet: "Banka ve Ödeme",
        data: [
          head,
          ["Örnek Bank", "Banka", "Elif", "Müdür", "elif@bank.example", "https://linkedin.com/in/elif", null, "Yazıldı", "not", null, "lejant"],
          [null, null, null, null, null, null, null, "Yazılacak", null, null, "lejant 2"],
        ],
      },
      { sheet: "Yeni Sekme", data: [["Kurum", "Durum"], ["Acme", null]] },
      { sheet: "Arşiv", data: [["Kurum", "Neden Arşivde"], ["Eski", "kapandı"]] },
    ]);
    expect(records.map((r) => [r.tab, r.name, r.row, r.stage])).toEqual([
      ["Banka ve Ödeme", "Örnek Bank", 2, "awaiting_reply"],
      ["Yeni Sekme", "Acme", 2, "target"],
    ]);
    expect(records[0].fields.at(-1)).toEqual(["Not", "not"]);
    expect(records[0].category).toBe("Banka");
    expect(records[0].contacts).toEqual([
      { name: "Elif", role: "Müdür", email: "elif@bank.example", linkedin: "https://linkedin.com/in/elif", phone: null, telegram: null, x: null },
    ]);
  });
  it("gives two rows with the same name different keys", () => {
    const keys = parseSource("sponsors", [
      { sheet: "AI", data: [["Kurum", "Durum"], ["Acme"], ["ACME"]] },
    ]).map((r) => r.key);
    expect(new Set(keys).size).toBe(2);
  });
  it("puts a second e-mail on a second contact and a site on the record", () => {
    const [r] = parseSource("sponsors", [
      { sheet: "AI", data: [["Kurum", "İletişim", "Yedek İletişim", "Durum"], ["A", "a@x.co", "b@x.co", ""], ["B", "https://b.example", "", ""]] },
    ]);
    expect(r.contacts.map((c) => [c.name, c.email])).toEqual([
      ["Genel iletişim", "a@x.co"],
      ["Yedek iletişim", "b@x.co"],
    ]);
  });
});

it.each([
  ["info@a.co", "email"],
  ["https://www.linkedin.com/in/x", "linkedin"],
  ["https://x.com/abc", "x"],
  ["Telegram @abc", "telegram"],
  ["0532 488 33 87", "phone"],
  ["https://a.co/contact", "website"],
  ["bitlo.com", "website"],
])("classifies %s as %s", (value, slot) => {
  expect(contactValue(value)?.slot).toBe(slot);
});
it("does not guess on free text", () => {
  expect(contactValue("Kerim Emre – 0544 367 07 63")).toBeNull();
  expect(contactValue("Telegram @Mo rels")).toBeNull();
});
