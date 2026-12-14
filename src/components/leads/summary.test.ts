import { expect, it } from "vitest";
import { statusSummary } from "./summary";
const now = new Date("2026-12-10T21:05:00Z");
it("counts outbound per channel and open deliveries using Istanbul calendar dates", () => {
  expect(
    statusSummary(
      {
        lead: {
          lastReplyAt: "2026-12-06T10:00:00Z",
          nextFollowUpAt: "2026-12-11T21:00:00Z",
        },
        touches: [
          { channel: "email", direction: "outbound" },
          { channel: "email", direction: "inbound" },
          { channel: "whatsapp", direction: "outbound" },
          { channel: "email", direction: "outbound" },
        ],
        items: [{ status: "todo" }, { status: "blocked" }, { status: "done" }],
      },
      now,
    ),
  ).toBe(
    "3 kez ulaşıldı (2 E-posta, 1 WhatsApp) · son dönüş 5 gün önce · sıradaki takip yarın · bekleyen 2 teslimat",
  );
});
it("describes empty records without implying contact", () => {
  expect(
    statusSummary(
      {
        lead: { lastReplyAt: null, nextFollowUpAt: null },
        touches: [],
        items: [],
      },
      now,
    ),
  ).toBe(
    "Henüz ulaşılmadı · dönüş yok · takip planlanmadı · bekleyen teslimat yok",
  );
});
