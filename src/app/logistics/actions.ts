"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { leads, speakerLogistics } from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/require";
import { logActivity } from "@/lib/services/core";
import {
  idSchema,
  localTime,
  optionalText,
} from "@/components/leads/mutations";
import { COVERAGE_PARTIES, CURRENCIES } from "@/lib/domain/constants";

const blank = z.literal("").transform(() => null);
const datetime = z.union([blank, localTime]);
const date = z.union([blank, z.iso.date()]);
const flag = z.enum(["on"]).optional().transform(Boolean);
const fields = z.object({
  leadId: idSchema,
  city: optionalText,
  arrivalAt: datetime,
  departureAt: datetime,
  arrivalInfo: optionalText,
  departureInfo: optionalText,
  hotel: optionalText,
  checkIn: date,
  checkOut: date,
  travelCoveredBy: z.enum(COVERAGE_PARTIES),
  hotelCoveredBy: z.enum(COVERAGE_PARTIES),
  honorariumAmount: z.union([blank, z.coerce.number().nonnegative()]),
  honorariumCurrency: z.union([blank, z.enum(CURRENCIES)]),
  needsVisa: flag,
  needsAirportPickup: flag,
  dietary: optionalText,
  notes: optionalText,
});

export async function saveLogistics(form: FormData) {
  await requireAuth();
  const result = fields.safeParse(Object.fromEntries(form));
  if (!result.success) return "Tarih, ücret ve seçim alanlarını kontrol edin.";
  const { leadId, ...values } = result.data;
  if (
    values.arrivalAt &&
    values.departureAt &&
    values.departureAt < values.arrivalAt
  )
    return "Dönüş varıştan önce olamaz.";
  if (values.checkIn && values.checkOut && values.checkOut <= values.checkIn)
    return "Çıkış tarihi girişten sonra olmalıdır.";
  if (values.honorariumAmount !== null && !values.honorariumCurrency)
    return "Konuşmacı ücreti için para birimi seçin.";
  const error = db.transaction(
    () => {
      if (
        db
          .select({ kind: leads.kind })
          .from(leads)
          .where(eq(leads.id, leadId))
          .get()?.kind !== "speaker"
      )
        return "Konuşmacı bulunamadı.";
      const exists = db
        .select({ id: speakerLogistics.id })
        .from(speakerLogistics)
        .where(eq(speakerLogistics.leadId, leadId))
        .get();
      const patch = { ...values, updatedAt: new Date().toISOString() };
      const row = db
        .insert(speakerLogistics)
        .values({ ...patch, leadId })
        .onConflictDoUpdate({ target: speakerLogistics.leadId, set: patch })
        .returning()
        .get();
      logActivity({
        entityType: "speaker_logistics",
        entityId: row.id,
        leadId,
        action: exists ? "updated" : "created",
      });
    },
    { behavior: "immediate" },
  );
  if (error) return error;
  revalidatePath("/leads/" + leadId);
  revalidatePath("/logistics");
  return null;
}
