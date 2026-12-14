import Papa from "papaparse";

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

/** Parses comma, semicolon or tab separated text. The first non-empty line is the header. */
export function parseCsv(text: string): ParsedCsv {
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t", "|"],
  });
  const [head = [], ...body] = result.data;
  const headers = head.map((h, i) => h.trim() || `Sütun ${i + 1}`);
  return {
    headers,
    rows: body.map((r) =>
      headers.map((_, i) => unescapeFormula((r[i] ?? "").trim())),
    ),
  };
}

/** Undo the leading apostrophe our export adds to formula-like cells. */
function unescapeFormula(cell: string) {
  return /^'[=+\-@]/.test(cell) ? cell.slice(1) : cell;
}

type Cell = string | number | boolean | null | undefined;

/** Neutralise spreadsheet formulas, but leave phone numbers, @handles and negative numbers intact. */
function escapeFormula(value: Cell) {
  if (typeof value !== "string" || !/^[=+\-@\t\r\n]/.test(value)) return value;
  if (
    /^\+[\d\s().-]+$/.test(value) ||
    /^-\d+([.,]\d+)?$/.test(value) ||
    /^@[\w.]+$/.test(value)
  )
    return value;
  return `'${value}`;
}

/** CSV with a UTF-8 BOM so Excel reads Turkish characters correctly. */
export function toCsv(headers: string[], rows: Cell[][]) {
  return (
    "﻿" +
    Papa.unparse({
      fields: headers,
      data: rows.map((r) => r.map(escapeFormula)),
    })
  );
}
