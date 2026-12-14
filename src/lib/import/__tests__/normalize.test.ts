import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "../csv";
import { applySavedMapping, guessMapping, toSavedMapping } from "../guess";
import { mergePatch } from "../merge";
import {
  fold,
  nameKey,
  parseAmount,
  parseChannel,
  parseDate,
  parseKind,
  parsePriority,
  parseSponsorType,
  parseStage,
  parseTags,
} from "../normalize";
import { findMember, parseRow } from "../row";

describe("fold / nameKey", () => {
  it("handles Turkish casing and accents", () => {
    expect(fold("İlk Temas")).toBe(fold("ilk temas"));
    expect(fold("ŞİRKET")).toBe("sirket");
    expect(nameKey("  KAPI   Labs ")).toBe(nameKey("Kapı Labs"));
  });
});

describe("value parsers", () => {
  it("accepts stage keys and Turkish labels, per kind", () => {
    expect(parseStage("proposal_sent", "sponsor")).toBe("proposal_sent");
    expect(parseStage("Teklif gönderildi", "sponsor")).toBe("proposal_sent");
    expect(parseStage("DÖNÜŞ BEKLENİYOR", "speaker")).toBe("awaiting_reply");
    expect(parseStage("Teklif gönderildi", "speaker")).toBeNull();
    expect(parseStage("???", "sponsor")).toBeNull();
  });

  it("reads kind, priority and channel in TR and EN", () => {
    expect(parseKind("Konuşmacı")).toBe("speaker");
    expect(parseKind("MEDYA")).toBe("media");
    expect(parsePriority("Yüksek")).toBe("high");
    expect(parseChannel("Mail")).toBe("email");
    expect(parseChannel("Yüz yüze")).toBe("in_person");
    expect(parseChannel("güvercin")).toBeNull();
  });

  it.each([
    ["40000", 40000],
    ["40.000", 40000],
    ["40,000", 40000],
    ["1.234,56", 1234.56],
    ["$1,234.56", 1234.56],
    ["1.000.000 TL", 1000000],
    ["12,5", 12.5],
    ["10k", 10000],
    ["€ 7500", 7500],
  ])("parses amount %s", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(["", "abc", "1.00.00", "-5", "10-20"])(
    "rejects amount %j",
    (input) => {
      expect(parseAmount(input)).toBeNull();
    },
  );

  it.each([
    ["2026-03-05", "2026-03-05T12:00:00.000Z"],
    ["05.03.2026", "2026-03-05T12:00:00.000Z"],
    ["5/3/2026", "2026-03-05T12:00:00.000Z"],
    ["3/25/2026", "2026-03-25T12:00:00.000Z"],
    ["2026-03-05 14:30", "2026-03-05T14:30:00.000Z"],
    ["2026-03-05T14:30:00+03:00", "2026-03-05T11:30:00.000Z"],
  ])("parses date %s", (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it.each(["31.02.2026", "yesterday", "2026-13-01", "5/3"])(
    "rejects date %s",
    (input) => {
      expect(parseDate(input)).toBeNull();
    },
  );

  it("splits and dedupes tags", () => {
    expect(parseTags("defi, L2 ; defi,,")).toEqual(["defi", "L2"]);
  });
});

describe("guessMapping", () => {
  it("recognises Turkish headers", () => {
    expect(
      guessMapping(
        [
          "Kayıt adı",
          "Şirket",
          "Mail",
          "Durum",
          "Sorumlu",
          "Telefon",
          "Bilinmeyen",
        ],
        "sponsor",
      ),
    ).toEqual([
      "name",
      "company",
      "email",
      "stage",
      "owner",
      "phone",
      "ignore",
    ]);
  });

  it("treats a lone company column as the lead name", () => {
    expect(guessMapping(["Firma", "E-posta"], "sponsor")).toEqual([
      "name",
      "email",
    ]);
  });

  it("splits company and person according to kind", () => {
    expect(guessMapping(["Firma", "İsim"], "sponsor")).toEqual([
      "name",
      "contactName",
    ]);
    expect(guessMapping(["Company", "Name"], "speaker")).toEqual([
      "company",
      "name",
    ]);
  });

  it("never assigns a field twice", () => {
    expect(guessMapping(["Email", "Mail"], "sponsor")).toEqual([
      "email",
      "ignore",
    ]);
  });

  it("prefers a saved mapping and guesses new columns", () => {
    const saved = toSavedMapping(["Firma", "Sütun A"], ["name", "notes"]);
    expect(
      applySavedMapping(["Sütun A", "Firma", "Mail"], "sponsor", saved),
    ).toEqual(["notes", "name", "email"]);
  });
});

describe("csv", () => {
  it("handles BOM, semicolons, quotes, short rows and blank lines", () => {
    expect(parseCsv('﻿Firma;Not;Mail\n"Acme; Inc";"a\nb"\n\n;;\n')).toEqual({
      headers: ["Firma", "Not", "Mail"],
      rows: [["Acme; Inc", "a\nb", ""]],
    });
  });

  it("names empty headers", () => {
    expect(parseCsv("a,\n1,2").headers).toEqual(["a", "Sütun 2"]);
  });

  it("neutralises formulas but round-trips phones and handles", () => {
    const values = [
      "=1+1",
      "+90 555 000 00 01",
      "@handle",
      "-cmd|x",
      "Şükrü, A.",
    ];
    const csv = toCsv(["a", "b", "c", "d", "e"], [values]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain(",+90 555 000 00 01,@handle,'-cmd|x,");
    expect(parseCsv(csv).rows[0]).toEqual(values);
  });
});

describe("mergePatch", () => {
  const existing = { title: "CTO", country: null, tags: [] as string[] };
  const incoming = {
    title: "CEO",
    country: "TR",
    tags: ["a"],
    notes: undefined,
  };

  it("fill writes only into empty fields", () => {
    expect(mergePatch(existing, incoming, "fill")).toEqual({
      country: "TR",
      tags: ["a"],
    });
  });

  it("overwrite replaces differing values but never with blanks", () => {
    expect(mergePatch(existing, incoming, "overwrite")).toEqual({
      title: "CEO",
      country: "TR",
      tags: ["a"],
    });
    expect(mergePatch(existing, { title: "" }, "overwrite")).toEqual({});
  });
});

describe("parseRow", () => {
  const members = [
    { id: 1, name: "Ayşe Yılmaz" },
    { id: 2, name: "Mert" },
  ];
  const now = new Date("2026-12-10T00:00:00Z");

  it("builds a full record", () => {
    const result = parseRow(
      [
        "Acme",
        "Müzakere",
        "ayse",
        "a@x.example",
        "Gold",
        "40.000",
        "eur",
        "05.03.2026",
        "TG",
      ],
      {
        mapping: [
          "name",
          "stage",
          "owner",
          "email",
          "tier",
          "proposedAmount",
          "currency",
          "lastContactedAt",
          "lastContactChannel",
        ],
        defaultKind: "sponsor",
        members,
        now,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      warnings: [],
      record: {
        kind: "sponsor",
        name: "Acme",
        stage: "negotiation",
        lead: { ownerId: 1 },
        contact: { email: "a@x.example" },
        sponsorship: { tier: "gold", proposedAmount: 40000, currency: "EUR" },
        lastContact: {
          occurredAt: "2026-03-05T12:00:00.000Z",
          channel: "telegram",
        },
      },
    });
  });

  it("errors on a missing name", () => {
    expect(
      parseRow(["", "x"], {
        mapping: ["name", "notes"],
        defaultKind: "sponsor",
        members,
      }),
    ).toMatchObject({ ok: false });
  });

  it("reports unknown stage, owner, amount and a future date without failing the row", () => {
    const result = parseRow(["Acme", "belki", "Kimse", "çok", "2030-01-01"], {
      mapping: ["name", "stage", "owner", "proposedAmount", "lastContactedAt"],
      defaultKind: "sponsor",
      members,
      now,
    });
    expect(result.ok && result.warnings).toHaveLength(4);
    expect(result.ok && result.record).toMatchObject({
      stage: undefined,
      sponsorship: undefined,
      lastContact: undefined,
    });
  });

  it("drops sponsorship data for non-sponsors", () => {
    const result = parseRow(["Ada", "Konuşmacı", "500"], {
      mapping: ["name", "kind", "proposedAmount"],
      defaultKind: "sponsor",
      members,
    });
    expect(result.ok && result.record.sponsorship).toBeUndefined();
    expect(result.ok && result.warnings).toHaveLength(1);
  });

  it("combines repeated notes columns", () => {
    const result = parseRow(["Acme", "bir", "iki"], {
      mapping: ["name", "notes", "notes"],
      defaultKind: "media",
      members,
    });
    expect(result.ok && result.record.lead.notes).toBe("bir\niki");
  });

  it("only matches an unambiguous first name", () => {
    expect(findMember("MERT", members)?.id).toBe(2);
    expect(
      findMember("Ali", [
        { id: 1, name: "Ali A" },
        { id: 2, name: "Ali B" },
      ]),
    ).toBeUndefined();
  });
});

describe("csv formula escaping", () => {
  it.each(["=1+1", "\t=1+1", "\r=1+1", "\n=1+1", "+1+1", "-2-3", "@SUM(A1)"])(
    "escapes %j",
    (value) => {
      expect(toCsv(["a"], [[value]])).toContain(`'${value}`);
    },
  );
});

describe("parseSponsorType", () => {
  it("accepts keys, Turkish labels and short words", () => {
    expect(parseSponsorType("media")).toBe("media");
    expect(parseSponsorType("Nakdi sponsor")).toBe("cash");
    expect(parseSponsorType("Medya")).toBe("media");
    expect(parseSponsorType("ayni")).toBe("in_kind");
    expect(parseSponsorType("Ürün / teknoloji")).toBe("product");
    expect(parseSponsorType("bilinmeyen")).toBeNull();
  });
});
