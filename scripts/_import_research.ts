// One-off: map the ChatGPT sponsor research CSV onto the importer (same code path as the UI).
import fs from "node:fs";
import Papa from "papaparse";
import { createDb } from "../src/lib/db";
import type { ImportField } from "../src/lib/import/fields";
import { runImport } from "../src/lib/import/run";

const file = process.argv[2];
const commit = process.argv.includes("--commit");
const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
const rows = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data;

const COUNTRY: Record<string, string> = { US: "United States", USA: "United States", UK: "United Kingdom" };
const kindOf = (r: Record<string, string>) =>
  r["Category"] === "Media" ? "media" : r["Category"] === "Community" || r["Proposed support"] === "Academic and community partner" ? "partner" : "sponsor";
const priorityOf = (p: number) => (p >= 80 ? "high" : p >= 50 ? "medium" : "low");
const line = (label: string, value?: string) => (value?.trim() ? `${label}: ${value.trim()}` : "");

const mapping: ImportField[] = ["kind", "name", "priority", "website", "country", "source", "tags", "notes", "contactName", "contactRole", "email", "linkedin"];
const out = rows.map((r) => {
  const score = Number(r["Priority"]) || 0;
  const bdays = /blockchain days|bdays/i.test(r["Event history"] + r["Türkiye signal"]);
  const tags = [r["Category"], r["Proposed support"], bdays ? "BDays geçmişi" : "", r["Türkiye signal"] && r["Türkiye signal"] !== "Unconfirmed" ? "Türkiye bağlantısı" : "", "Araştırma"]
    .filter(Boolean)
    .map((t) => t.replace(/[,;]/g, " "))
    .join(",");
  const notes = [
    line("Araştırma skoru", String(score)),
    line("Önerilen destek", r["Proposed support"]),
    line("Pitch", r["Suggested pitch"]),
    line("Sonraki adım", r["Next action"]),
    line("Neden uygun", r["Fit hypothesis"]),
    line("Hedef ekip", r["Target team"]),
    line("Sektör", r["Sector"]),
    line("Ulaşma yolu", r["Route status"]),
    line("İletişim sayfası", r["Contact page"]),
    line("Türkiye sinyali", r["Türkiye signal"]),
    line("Şehir", r["City lead"]),
    line("Örnek etkinlik", [r["Example event"], r["Documented role"]].filter(Boolean).join(" — ")),
    line("Etkinlik geçmişi", r["Event history"]),
    line("Kanıt", r["Evidence URL"]),
    line("Kişi kaynağı", r["Role source"]),
    line("E-posta kaynağı", r["Email source"]),
    "⚠ ChatGPT araştırması: bilgiler doğrulanmadı.",
  ]
    .filter(Boolean)
    .join("\n");
  const country = r["Country lead"]?.trim();
  const email = (r["Public inbox"] ?? "").split(/[\s,;]+/).find((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) ?? "";
  return [
    kindOf(r),
    r["Organization"].trim(),
    priorityOf(score),
    r["Website lead"],
    COUNTRY[country] ?? country,
    "ChatGPT sponsor araştırması (Aralık 2026)",
    tags,
    notes,
    r["Professional lead"] || (email ? "Genel iletişim" : ""),
    r["Role at source"],
    email,
    r["LinkedIn lead"],
  ].map((c) => (c ?? "").trim());
});

const db = createDb();
runImport({ rows: out, mapping, defaultKind: "sponsor", mode: "fill", fileName: "MASTER_SPONSOR_LIST.csv" }, db, { dryRun: !commit })
  .then((report) => {
    console.log(commit ? "COMMITTED" : "DRY RUN", report.counts);
    const kinds: Record<string, number> = {};
    for (const r of report.rows) kinds[r.kind ?? "?"] = (kinds[r.kind ?? "?"] ?? 0) + 1;
    console.log("kinds", kinds);
    const msgs: Record<string, number> = {};
    for (const r of report.rows) for (const m of r.messages) msgs[m.replace(/"[^"]*"/, '"…"')] = (msgs[m.replace(/"[^"]*"/, '"…"')] ?? 0) + 1;
    console.log("messages", msgs);
    for (const r of report.rows.filter((x) => x.action === "error").slice(0, 10)) console.log("ERR", r.line, r.name, r.messages);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
