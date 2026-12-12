"use client";
import { useState } from "react";
import { saveLogistics } from "@/app/logistics/actions";
import { Field, Area, Select } from "@/components/leads/fields";
import { Button } from "@/components/ui/primitives";
import { COVERAGE_LABELS, CURRENCIES } from "@/lib/domain/constants";
import type { SpeakerLogistics } from "@/lib/db/schema";
import { inputTime } from "./schedule";

export function LogisticsForm({
  leadId,
  row: r,
}: {
  leadId: number;
  row?: SpeakerLogistics;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy(true);
        try {
          setMessage(
            (await saveLogistics(form)) ?? "Lojistik bilgileri kaydedildi.",
          );
        } catch {
          setMessage("Kaydedilemedi. Tekrar deneyin.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input type="hidden" name="leadId" value={leadId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="city" label="Çıkış şehri" defaultValue={r?.city ?? ""} />
        <Select
          name="travelCoveredBy"
          label="Yol masrafını karşılayan"
          options={COVERAGE_LABELS}
          defaultValue={r?.travelCoveredBy ?? "tbd"}
        />
        <Field
          name="arrivalAt"
          type="datetime-local"
          label="Varış (İstanbul saati)"
          defaultValue={inputTime(r?.arrivalAt)}
        />
        <Field
          name="arrivalInfo"
          label="Varış sefer bilgisi"
          defaultValue={r?.arrivalInfo ?? ""}
        />
        <Field
          name="departureAt"
          type="datetime-local"
          label="Dönüş (İstanbul saati)"
          defaultValue={inputTime(r?.departureAt)}
        />
        <Field
          name="departureInfo"
          label="Dönüş sefer bilgisi"
          defaultValue={r?.departureInfo ?? ""}
        />
        <Field name="hotel" label="Otel" defaultValue={r?.hotel ?? ""} />
        <Select
          name="hotelCoveredBy"
          label="Oteli karşılayan"
          options={COVERAGE_LABELS}
          defaultValue={r?.hotelCoveredBy ?? "tbd"}
        />
        <Field
          name="checkIn"
          type="date"
          label="Otele giriş"
          defaultValue={r?.checkIn ?? ""}
        />
        <Field
          name="checkOut"
          type="date"
          label="Otelden çıkış"
          defaultValue={r?.checkOut ?? ""}
        />
        <Field
          name="honorariumAmount"
          type="number"
          step="any"
          min={0}
          label="Konuşmacı ücreti"
          defaultValue={r?.honorariumAmount ?? ""}
        />
        <Select
          name="honorariumCurrency"
          label="Para birimi"
          empty="Seçin"
          options={Object.fromEntries(CURRENCIES.map((c) => [c, c]))}
          defaultValue={r?.honorariumCurrency ?? ""}
        />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label>
          <input
            type="checkbox"
            name="needsVisa"
            defaultChecked={r?.needsVisa}
          />{" "}
          Vize gerekiyor
        </label>
        <label>
          <input
            type="checkbox"
            name="needsAirportPickup"
            defaultChecked={r?.needsAirportPickup}
          />{" "}
          Havalimanı transferi gerekiyor
        </label>
      </div>
      <Field
        name="dietary"
        label="Beslenme tercihleri"
        defaultValue={r?.dietary ?? ""}
      />
      <Area
        name="notes"
        label="Lojistik notları"
        defaultValue={r?.notes ?? ""}
      />
      <Button disabled={busy}>
        {busy ? "Kaydediliyor…" : "Lojistiği kaydet"}
      </Button>
      <p aria-live="polite" className="text-sm">
        {message}
      </p>
    </form>
  );
}
