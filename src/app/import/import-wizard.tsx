"use client";
import { useState, useTransition } from "react";
import { Badge, Button, Card, inputClass, type Tone } from "@/components/ui/primitives";
import { LEAD_KINDS, LEAD_KIND_LABELS, type LeadKind } from "@/lib/domain/constants";
import { parseCsv, type ParsedCsv } from "@/lib/import/csv";
import { DEDUPE_MODES, DEDUPE_MODE_LABELS, FIELD_GROUPS, FIELD_LABELS, type DedupeMode, type ImportField } from "@/lib/import/fields";
import { applySavedMapping } from "@/lib/import/guess";
import type { ImportReport, RowAction } from "@/lib/import/run";
import { MAX_CSV_BYTES, type SavedImport } from "@/lib/import/saved";
import { commitImport, previewImport, type ImportRequest } from "./actions";

const ACTIONS: Record<RowAction, { label: string; tone: Tone }> = {
  create: { label: "Yeni", tone: "green" },
  update: { label: "Güncelle", tone: "blue" },
  skip: { label: "Atla", tone: "neutral" },
  error: { label: "Hata", tone: "red" },
};
const PREVIEW_ROWS = 20;
const REPORT_ROWS = 200;
const selectClass = `${inputClass} bg-background`;
const cellClass = "border-b border-black/5 dark:border-white/5 px-2 py-1.5 text-left align-top";

interface Source {
  text: string;
  fileName?: string;
  csv: ParsedCsv;
}

export function ImportWizard({ saved }: { saved: SavedImport | null }) {
  const [source, setSource] = useState<Source | null>(null);
  const [pasted, setPasted] = useState("");
  const [mapping, setMapping] = useState<ImportField[]>([]);
  const [defaultKind, setDefaultKind] = useState<LeadKind>(saved?.defaultKind ?? "sponsor");
  const [mode, setMode] = useState<DedupeMode>(saved?.mode ?? "skip");
  const [edited, setEdited] = useState(false);
  const [result, setResult] = useState<{ report: ImportReport; committed: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function load(text: string, fileName?: string) {
    setResult(null);
    setError(null);
    if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) return setError("Dosya çok büyük (en fazla 800 KB). Parçalara bölün.");
    const csv = parseCsv(text);
    if (!csv.rows.length) return setError("Başlık satırı ve en az bir veri satırı gerekli.");
    setSource({ text, fileName, csv });
    setMapping(applySavedMapping(csv.headers, defaultKind, saved?.columns ?? {}));
    setEdited(false);
  }

  function changeKind(kind: LeadKind) {
    setDefaultKind(kind);
    setResult(null);
    // The name/company guess depends on the kind; don't clobber manual choices.
    if (source && !edited) setMapping(applySavedMapping(source.csv.headers, kind, saved?.columns ?? {}));
  }

  function submit(commit: boolean) {
    if (!source) return;
    const request: ImportRequest = { csvText: source.text, fileName: source.fileName, mapping, defaultKind, mode };
    setError(null);
    startTransition(async () => {
      try {
        const response = await (commit ? commitImport : previewImport)(request);
        if (response.ok) setResult({ report: response.report, committed: commit });
        else setError(response.error);
      } catch {
        setError("Sunucuya ulaşılamadı veya oturum sona erdi. Sayfayı yenileyin.");
      }
    });
  }

  function reset() {
    setSource(null);
    setPasted("");
    setResult(null);
    setError(null);
  }

  const alert = error && (
    <p role="alert" className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
      {error}
    </p>
  );

  if (!source) {
    return (
      <Card className="space-y-3">
        <p className="text-sm opacity-70">Google Sheets’te Dosya → İndir → CSV deyip dosyayı yükleyin ya da hücreleri kopyalayıp aşağıya yapıştırın.</p>
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          aria-label="CSV dosyası"
          className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-black/15 file:bg-transparent file:px-3 file:py-1.5 file:text-inherit dark:file:border-white/15"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) load(await file.text(), file.name);
          }}
        />
        <textarea className={`${inputClass} h-32 font-mono text-xs`} placeholder={"Firma,E-posta,Durum\nAcme,info@acme.example,Hedef"} aria-label="CSV metni" value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <Button variant="secondary" disabled={!pasted.trim()} onClick={() => load(pasted)}>
          Yapıştırılan metni kullan
        </Button>
        {alert}
      </Card>
    );
  }

  const { headers, rows } = source.csv;
  const hasName = mapping.includes("name");

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm">
            <span className="font-medium">{source.fileName ?? "Yapıştırılan metin"}</span>
            <span className="opacity-60">
              {" "}
              · {rows.length} satır, {headers.length} kolon
            </span>
          </div>
          <Button variant="ghost" onClick={reset} disabled={pending}>
            Başka dosya
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Varsayılan tür
            <select className={`${selectClass} mt-1`} value={defaultKind} disabled={pending} onChange={(e) => changeKind(e.target.value as LeadKind)}>
              {LEAD_KINDS.map((k) => (
                <option key={k} value={k}>
                  {LEAD_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Kayıt zaten varsa (aynı tür ve ad)
            <select
              className={`${selectClass} mt-1`}
              value={mode}
              disabled={pending}
              onChange={(e) => {
                setMode(e.target.value as DedupeMode);
                setResult(null);
              }}
            >
              {DEDUPE_MODES.map((m) => (
                <option key={m} value={m}>
                  {DEDUPE_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold">Kolon eşleme</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {headers.map((header, i) => (
              <label key={i} className={`block rounded-md border border-black/10 p-2 dark:border-white/10 ${mapping[i] === "ignore" ? "opacity-60" : ""}`}>
                <span className="block truncate text-sm font-medium">{header}</span>
                <span className="mb-1 block truncate text-xs opacity-60">{rows.find((r) => r[i])?.[i] ?? "(boş)"}</span>
                <select
                  className={selectClass}
                  value={mapping[i]}
                  disabled={pending}
                  onChange={(e) => {
                    setMapping(mapping.map((f, j) => (j === i ? (e.target.value as ImportField) : f)));
                    setEdited(true);
                    setResult(null);
                  }}
                >
                  <option value="ignore">{FIELD_LABELS.ignore}</option>
                  {FIELD_GROUPS.map((g) => (
                    <optgroup key={g.label} label={g.label}>
                      {g.fields.map((f) => (
                        <option key={f} value={f}>
                          {FIELD_LABELS[f]}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>

        <details open>
          <summary className="cursor-pointer text-sm font-semibold">Önizleme (ilk {Math.min(PREVIEW_ROWS, rows.length)} satır)</summary>
          <div className="mt-2 max-h-80 overflow-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  {headers.map((h, i) => (
                    <th key={i} className={`${cellClass} whitespace-nowrap`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, PREVIEW_ROWS).map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className={`${cellClass} max-w-56 truncate`} title={c}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => submit(false)} disabled={pending || !hasName || result?.committed}>
            {pending ? "Çalışıyor…" : "Kontrol et (deneme)"}
          </Button>
          <Button onClick={() => submit(true)} disabled={pending || !result || result.committed || result.report.counts.create + result.report.counts.update === 0}>
            İçe aktar
          </Button>
          {!hasName && <span className="text-sm text-amber-700 dark:text-amber-300">Bir kolonu “Kayıt adı” olarak eşleyin.</span>}
        </div>
        {alert}
      </Card>

      {result && <Report {...result} />}
    </div>
  );
}

function Report({ report, committed }: { report: ImportReport; committed: boolean }) {
  // Problems first, so they are visible without scrolling.
  const weight = (r: ImportReport["rows"][number]) => (r.action === "error" ? 0 : r.messages.length ? 1 : 2);
  const sorted = [...report.rows].sort((a, b) => weight(a) - weight(b) || a.line - b.line);

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="status">
        <h2 className="mr-2 text-sm font-semibold">{committed ? "İçe aktarma tamamlandı" : "Deneme sonucu (henüz kaydedilmedi)"}</h2>
        {(Object.keys(ACTIONS) as RowAction[]).map((a) => (
          <Badge key={a} tone={ACTIONS[a].tone}>
            {ACTIONS[a].label}: {report.counts[a]}
          </Badge>
        ))}
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={cellClass}>Satır</th>
              <th className={cellClass}>Kayıt</th>
              <th className={cellClass}>Tür</th>
              <th className={cellClass}>İşlem</th>
              <th className={cellClass}>Notlar</th>
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, REPORT_ROWS).map((r) => (
              <tr key={r.line}>
                <td className={`${cellClass} tabular-nums opacity-60`}>{r.line}</td>
                <td className={cellClass}>{r.name || "—"}</td>
                <td className={cellClass}>{r.kind ? LEAD_KIND_LABELS[r.kind] : "—"}</td>
                <td className={cellClass}>
                  <Badge tone={ACTIONS[r.action].tone}>{ACTIONS[r.action].label}</Badge>
                </td>
                <td className={`${cellClass} text-xs opacity-70`}>{r.messages.join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > REPORT_ROWS && <p className="text-xs opacity-60">İlk {REPORT_ROWS} satır gösteriliyor (toplam {sorted.length}).</p>}
    </Card>
  );
}
