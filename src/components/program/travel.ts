import type { SpeakerLogistics } from "@/lib/db/schema";

export function nights(row: SpeakerLogistics | null) {
  if (!row?.checkIn || !row.checkOut) return null;
  const count = (Date.parse(row.checkOut) - Date.parse(row.checkIn)) / 86400000;
  return count > 0 ? count : null;
}

export function missingInfo(row: SpeakerLogistics | null) {
  if (!row) return ["Lojistik kaydı"];
  const missing: string[] = [];
  const city = row.city
    ?.trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const travelling = city && city !== "istanbul";
  if (!city) missing.push("Çıkış şehri");
  if ((travelling || row.needsAirportPickup) && !row.arrivalAt)
    missing.push("Varış");
  if (travelling && !row.departureAt) missing.push("Dönüş");
  if (row.travelCoveredBy === "tbd") missing.push("Yol masrafını karşılayan");
  if (row.hotelCoveredBy === "tbd") missing.push("Oteli karşılayan");
  const hotelNeeded = ["us", "shared"].includes(row.hotelCoveredBy);
  if (hotelNeeded && !row.hotel) missing.push("Otel");
  if (row.hotel || hotelNeeded) {
    if (!row.checkIn) missing.push("Otele giriş");
    if (!row.checkOut) missing.push("Otelden çıkış");
  }
  if (row.honorariumAmount != null && !row.honorariumCurrency)
    missing.push("Ücret para birimi");
  return missing;
}
