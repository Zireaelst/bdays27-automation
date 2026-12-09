import { expect, it } from "vitest";
import { converted, dayKey, replyRate, weekStart, workload } from "./metrics";

it("uses base amounts directly and reports missing exchange rates", () => {
  expect(converted(40, "USD", "USD", {})).toBe(40);
  expect(converted(40, "EUR", "USD", { EUR: 1.25 })).toBe(50);
  expect(converted(40, "TRY", "USD", {})).toBeNull();
});
it("calculates replies among contacted leads, including an empty cohort", () => {
  expect(replyRate([]).percent).toBe(0);
  expect(
    replyRate([
      { lastContactAt: "a", lastReplyAt: "b" },
      { lastContactAt: "a", lastReplyAt: null },
      { lastContactAt: null, lastReplyAt: "b" },
    ]).percent,
  ).toBe(50);
});
it("counts open and overdue assignments separately at Istanbul midnight", () => {
  const today = dayKey("2027-01-03T21:00:00Z");
  expect(weekStart(today)).toBe("2027-01-04");
  const member = { id: 3, name: "Ada" };
  expect(
    workload(
      [member],
      [{ ownerId: 3, stage: "meeting", nextFollowUpAt: "2027-01-03" }],
      [
        { assigneeId: 3, status: "todo", dueDate: today },
        { assigneeId: 3, status: "done", dueDate: "2027-01-01" },
      ],
      today,
    ),
  ).toEqual([{ ...member, leads: 1, tasks: 1, overdueTasks: 0, followUps: 1 }]);
});
