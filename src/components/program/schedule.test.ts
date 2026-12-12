import { expect, it } from "vitest";
import { conflicts, sessionDays, type AgendaSession } from "./schedule";

const speaker = { id: 5, name: "Deniz", role: "moderator", stage: "confirmed" };
const session: AgendaSession = {
  id: 1,
  title: "Panel",
  format: "panel",
  stage: "Ana",
  startsAt: "2027-05-15T20:50:00Z",
  durationMin: 30,
  status: "draft",
  sponsorLeadId: null,
  description: null,
  notes: null,
  createdAt: "",
  speakers: [speaker],
  sponsor: null,
};
it("detects both room and participant collisions across midnight, including moderators", () => {
  const warnings = conflicts([
    session,
    { ...session, id: 2, title: "Soru", startsAt: "2027-05-15T21:00:00Z" },
  ]);
  expect(warnings).toHaveLength(2);
  expect(warnings.join(" ")).toMatch(/Sahne çakışması/);
  expect(warnings.join(" ")).toMatch(/Deniz/);
  expect(sessionDays(session)).toEqual(["2027-05-15", "2027-05-16"]);
});
it("accepts adjacent sessions and ignores cancelled bookings", () => {
  expect(
    conflicts([
      session,
      { ...session, startsAt: "2027-05-15T21:20:00Z" },
      { ...session, status: "cancelled", speakers: [] },
    ]),
  ).toEqual([]);
});
it("checks speaker readiness even for unscheduled sessions", () => {
  expect(
    conflicts([
      { ...session, startsAt: null, speakers: [] },
      { ...session, speakers: [{ ...speaker, stage: "invited" }] },
    ]),
  ).toEqual([
    "Panel için konuşmacı atanmamış.",
    "Panel · Deniz henüz onaylanmadı.",
  ]);
});
