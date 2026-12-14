import { Card, PageHeader } from "@/components/ui/primitives";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { LAST_MAPPING_KEY, readSavedImport } from "@/lib/import/saved";
import {
  EXPORT_ENTITIES,
  EXPORT_LABELS,
  recentImports,
} from "@/lib/queries/platform";
import { getSetting } from "@/lib/services/core";
import { ImportWizard } from "./import-wizard";

export default async function ImportPage() {
  const saved = readSavedImport(await getSetting(LAST_MAPPING_KEY, db));
  const history = await recentImports(db);

  return (
    <>
      <PageHeader
        title="Import / Export"
        subtitle="Google Sheet’ten CSV içe aktarın, verilerinizi CSV olarak indirin."
      />
      <div className="space-y-6">
        <section aria-labelledby="export-heading">
          <h2 id="export-heading" className="mb-2 text-sm font-semibold">
            Dışa aktar
          </h2>
          <div className="flex flex-wrap gap-2">
            {EXPORT_ENTITIES.map((entity) => (
              <a
                key={entity}
                href={`/api/export/${entity}`}
                download
                className="rounded-md border border-black/15 px-3 py-1.5 text-sm font-medium hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
              >
                ↓ {EXPORT_LABELS[entity]}
              </a>
            ))}
          </div>
        </section>

        <section aria-labelledby="import-heading">
          <h2 id="import-heading" className="mb-2 text-sm font-semibold">
            İçe aktar
          </h2>
          <ImportWizard saved={saved} />
        </section>

        {history.length > 0 && (
          <Card>
            <h2 className="mb-2 text-sm font-semibold">Son içe aktarmalar</h2>
            <ul className="space-y-1 text-sm">
              {history.map((h) => {
                const d = (h.details ?? {}) as {
                  fileName?: string | null;
                  create?: number;
                  update?: number;
                  skip?: number;
                  error?: number;
                };
                return (
                  <li
                    key={h.id}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <span>{d.fileName ?? "Yapıştırılan metin"}</span>
                    <span className="opacity-60">
                      {d.create ?? 0} yeni · {d.update ?? 0} güncellendi ·{" "}
                      {d.skip ?? 0} atlandı · {d.error ?? 0} hata ·{" "}
                      {fmtDateTime(h.createdAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
