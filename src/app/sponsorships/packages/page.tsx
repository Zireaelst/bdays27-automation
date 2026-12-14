import Link from "next/link";
import {
  AddTemplateForm,
  EditTemplateForm,
} from "@/components/deliverables/package-forms";
import { Badge, Button, Card, PageHeader } from "@/components/ui/primitives";
import {
  SETTING_KEYS,
  SPONSOR_TIERS,
  SPONSOR_TIER_LABELS,
} from "@/lib/domain/constants";
import { allSettings } from "@/lib/queries/ops";
import { tierPresets } from "@/lib/queries/deliverables";
import { deleteTemplate, moveTemplate } from "./actions";

export default async function PackagesPage() {
  const presets = await tierPresets();
  const event = (await allSettings())[SETTING_KEYS.eventDate];
  return (
    <>
      <Link
        className="mb-3 inline-block text-sm opacity-70 hover:underline"
        href="/sponsorships"
      >
        ← Sponsorluklar
      </Link>
      <PageHeader
        title="Paket şablonları"
        subtitle={
          <>
            Sponsor “Kazanıldı” olunca paketine göre teslimat listesi oluşur.
            Son tarih = etkinlik tarihi ({event ?? "ayarlanmadı"}) − gün sayısı.
          </>
        }
      />
      {!event && (
        <p className="mb-4 text-sm text-amber-700 dark:text-amber-300">
          Etkinlik tarihi{" "}
          <Link className="underline" href="/settings">
            Ayarlar
          </Link>
          ’da girilmeden son tarihler boş kalır.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {SPONSOR_TIERS.map((tier) => {
          const items = presets.get(tier) ?? [];
          return (
            <Card key={tier}>
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                {SPONSOR_TIER_LABELS[tier]} <Badge>{items.length} kalem</Badge>
              </h2>
              {items.length === 0 && (
                <p className="mb-2 text-sm opacity-60">
                  Bu pakette henüz kalem yok.
                </p>
              )}
              <ul className="space-y-2">
                {items.map((it, i) => (
                  <li
                    key={it.id}
                    className="flex flex-wrap items-start gap-2 border-t border-black/10 pt-2 dark:border-white/10"
                  >
                    <EditTemplateForm item={it} />
                    <div className="flex gap-1 pt-1">
                      <form action={moveTemplate.bind(null, it.id, "up")}>
                        <Button
                          variant="ghost"
                          aria-label="Yukarı taşı"
                          disabled={i === 0}
                        >
                          ↑
                        </Button>
                      </form>
                      <form action={moveTemplate.bind(null, it.id, "down")}>
                        <Button
                          variant="ghost"
                          aria-label="Aşağı taşı"
                          disabled={i === items.length - 1}
                        >
                          ↓
                        </Button>
                      </form>
                      <form action={deleteTemplate.bind(null, it.id)}>
                        <Button
                          variant="ghost"
                          className="text-red-700 dark:text-red-300"
                          aria-label="Sil"
                        >
                          Sil
                        </Button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              <AddTemplateForm tier={tier} />
            </Card>
          );
        })}
      </div>
    </>
  );
}
