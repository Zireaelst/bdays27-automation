import { Badge, Button, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ops/action-form";
import { Field, fields, inputClass, Panel } from "@/components/ops/forms";
import { CURRENCIES, SETTING_KEYS as K } from "@/lib/domain/constants";
import { allSettings } from "@/lib/queries/ops";
import { DangerZone } from "@/components/deliverables/danger-zone";
import { saveSettings } from "./actions";

export default async function SettingsPage() {
  const values = await allSettings();
  const integrations = [
    [
      "Telegram",
      Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
    ],
    [
      "E-posta özeti",
      Boolean(
        process.env.RESEND_API_KEY &&
        process.env.DIGEST_EMAIL_FROM &&
        process.env.DIGEST_EMAIL_TO,
      ),
    ],
    ["Panel şifresi", Boolean(process.env.APP_PASSWORD)],
  ] as const;
  return (
    <>
      <PageHeader title="Ayarlar" />
      <div className="space-y-4">
        <Panel title="Etkinlik ve hedefler">
          <ActionForm action={saveSettings}>
            <div className={fields}>
              <Field name="Etkinlik tarihi">
                <input
                  type="date"
                  required
                  className={inputClass}
                  name={K.eventDate}
                  defaultValue={values[K.eventDate]}
                />
              </Field>
              {(
                [
                  [K.sponsorTarget, "Sponsor hedefi"],
                  [K.speakerTarget, "Konuşmacı hedefi"],
                  [K.defaultFollowUpDays, "Varsayılan takip aralığı (gün)"],
                  [K.sponsorBudgetTarget, "Bütçe hedefi (baz para birimi)"],
                ] as const
              ).map(([key, label]) => (
                <Field name={label} key={key}>
                  <input
                    required
                    className={inputClass}
                    type="number"
                    min={key === K.defaultFollowUpDays ? 1 : 0}
                    step={key === K.sponsorBudgetTarget ? "any" : "1"}
                    name={key}
                    defaultValue={
                      values[key] ?? (key === K.defaultFollowUpDays ? 5 : 0)
                    }
                  />
                </Field>
              ))}
              <Field name="Baz para birimi">
                <select
                  className={inputClass}
                  name={K.baseCurrency}
                  defaultValue={values[K.baseCurrency] ?? "USD"}
                >
                  {CURRENCIES.map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field name="Döviz kurları (JSON)">
              <textarea
                required
                name={K.fxRates}
                className={inputClass + " font-mono"}
                rows={3}
                defaultValue={values[K.fxRates] ?? "{}"}
              />
            </Field>
            <p className="text-xs opacity-70">
              Her kur, ilgili para biriminin baz para birimindeki karşılığıdır.
              Baz para birimini değiştirirken hedefi ve kurları birlikte
              güncelleyin.
            </p>
            <Button>Ayarları kaydet</Button>
          </ActionForm>
        </Panel>
        <Panel title="Entegrasyonlar">
          <dl className="divide-y divide-black/10 dark:divide-white/10">
            {integrations.map(([label, on]) => (
              <div className="flex justify-between py-2" key={label}>
                <dt>{label}</dt>
                <dd>
                  <Badge tone={on ? "green" : "neutral"}>
                    {on ? "Yapılandırıldı" : "Yapılandırılmadı"}
                  </Badge>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
        <DangerZone hosted={!!process.env.VERCEL} />
      </div>
    </>
  );
}
