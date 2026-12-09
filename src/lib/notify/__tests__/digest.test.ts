import { describe, expect, it } from "vitest";
import { buildDailyDigest, type DigestData } from "../digest";

const data: DigestData = {
  now: new Date("2027-01-20T08:30:00"),
  appUrl: "https://app.example/",
  overdueFollowUps: [{ leadId: 7, name: "A <b>& Co</b>", daysLate: 3, channel: "E-posta", ownerName: "Ayşe", theyReplied: false }],
  followUpsDueToday: 2,
  meetingsToday: [{ leadId: 8, leadName: "Mosaic", title: "Tanışma", time: "14:00", link: "javascript:alert(1)" }],
  overdueTasks: [["Mert", [{ title: "Bio iste", leadName: "Selin", daysLate: 2 }]]],
  dueDeliverables: [{ leadId: 9, leadName: "Orbit", title: "Logo", fromThem: true, daysLate: 0 }],
  kpi: { sponsorsReached: 7, sponsorTarget: 20, speakersConfirmed: 2, speakerTarget: 40, agreedBudget: 70000, budgetTarget: 250000, currency: "USD" },
};

describe("buildDailyDigest", () => {
  const d = buildDailyDigest(data);

  it("includes every section and the KPI line in Turkish", () => {
    for (const part of ["Geciken follow-up'lar (1)", "Bugün vadesi gelen: 2", "14:00 Tanışma", "Mert:", "Bio iste", "Onlardan: Logo", "Sponsor teması 7/20", "70.000/250.000 USD"]) {
      expect(d.text).toContain(part);
    }
    expect(d.emailSubject).toBe("BDays27: 1 geciken follow-up, 1 meet");
  });

  it("escapes user content in both HTML outputs", () => {
    for (const html of [d.telegramHtml, d.emailHtml]) {
      expect(html).toContain("A &lt;b&gt;&amp; Co&lt;/b&gt;");
      expect(html).not.toContain("<b>& Co");
      expect(html).not.toContain("javascript:");
    }
  });

  it("links through APP_URL without a double slash", () => {
    expect(d.telegramHtml).toContain('<a href="https://app.example/leads/7">');
    expect(d.text).toContain("https://app.example/today");
  });

  it("omits links without APP_URL", () => {
    expect(buildDailyDigest({ ...data, appUrl: undefined }).telegramHtml).not.toContain("<a ");
  });

  it("handles a quiet day and truncates long lists", () => {
    const quiet = buildDailyDigest({ ...data, overdueFollowUps: [], followUpsDueToday: 0, meetingsToday: [], overdueTasks: [], dueDeliverables: [] });
    expect(quiet.text).toContain("Geciken yok");
    expect(quiet.text).not.toContain("Geciken görevler");
    const many = buildDailyDigest({ ...data, overdueFollowUps: Array.from({ length: 25 }, () => data.overdueFollowUps[0]) });
    expect(many.text).toContain("… ve 15 tane daha");
  });
});
