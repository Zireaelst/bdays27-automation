"use server";
import { requireAuth } from "@/lib/auth/require";
import { z } from "zod";
import { leads } from "@/lib/db/schema";
import { CURRENCIES, SETTING_KEYS as K } from "@/lib/domain/constants";
import {
  getSetting,
  logActivity,
  refreshLeadDerived,
  setSetting,
} from "@/lib/services/core";
import { InputError, mutate } from "@/components/ops/mutation";

const numeric = z
  .string()
  .trim()
  .min(1)
  .transform(Number)
  .pipe(z.number().nonnegative());
const count = numeric.pipe(z.number().int());
const schema = z.object({
  [K.baseCurrency]: z.enum(CURRENCIES),
  [K.sponsorBudgetTarget]: numeric,
  [K.fxRates]: z.string(),
  [K.defaultFollowUpDays]: count.pipe(z.number().positive().max(3650)),
  [K.sponsorTarget]: count,
  [K.speakerTarget]: count,
  [K.eventDate]: z.iso.date("Geçerli bir etkinlik tarihi girin."),
});
export async function saveSettings(form: FormData) {
  await requireAuth();
  return mutate(form, schema, "/settings", async (values, tx) => {
    let source: unknown;
    try {
      source = JSON.parse(values.fx_rates);
    } catch {
      throw new InputError("Döviz kurları geçerli bir JSON nesnesi olmalıdır.");
    }
    const rates = z
      .partialRecord(z.enum(CURRENCIES), z.number().positive())
      .safeParse(source);
    if (!rates.success) {
      throw new InputError(
        "Kurları desteklenen para birimleri ve pozitif sayılarla girin.",
      );
    }
    if (
      rates.data[values.base_currency] !== undefined &&
      rates.data[values.base_currency] !== 1
    )
      throw new InputError("Baz para biriminin kuru 1 olmalıdır.");
    values.fx_rates = JSON.stringify({
      ...rates.data,
      [values.base_currency]: 1,
    });
    const changed: [string, string | number][] = [];
    for (const entry of Object.entries(values))
      if ((await getSetting(entry[0], tx)) !== String(entry[1]))
        changed.push(entry);
    for (const [key, value] of changed)
      await setSetting(key, String(value), tx);
    if (changed.some(([key]) => key === K.defaultFollowUpDays)) {
      for (const lead of await tx.select({ id: leads.id }).from(leads))
        await refreshLeadDerived(lead.id, tx);
    }
    if (changed.length)
      await logActivity(
        {
          entityType: "settings",
          action: "updated",
          details: { keys: changed.map(([key]) => key) },
        },
        tx,
      );
  });
}
