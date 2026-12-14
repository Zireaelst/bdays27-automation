import { describe, expect, it } from "vitest";
import {
  addTag,
  bulkMessage,
  bulkSchema,
  removeTag,
  sharedKind,
  toggle,
  visibleSelection,
} from "./bulk";

describe("bulk helpers", () => {
  it("finds a shared kind only when every row matches", () => {
    expect(sharedKind([{ kind: "sponsor" }, { kind: "sponsor" }])).toBe(
      "sponsor",
    );
    expect(sharedKind([{ kind: "sponsor" }, { kind: "speaker" }])).toBeNull();
    expect(sharedKind([])).toBeNull();
  });
  it("toggles without mutating and drops hidden rows", () => {
    const start = new Set([1, 2]);
    expect([...toggle(start, 2)]).toEqual([1]);
    expect([...toggle(start, 3)]).toEqual([1, 2, 3]);
    expect([...start]).toEqual([1, 2]);
    expect(visibleSelection(start, [2, 3])).toEqual([2]);
  });
  it("returns the same array when a tag change is a no-op", () => {
    const tags = ["a"];
    expect(addTag(tags, "a")).toBe(tags);
    expect(removeTag(tags, "b")).toBe(tags);
    expect(addTag(tags, "b")).toEqual(["a", "b"]);
    expect(removeTag(tags, "a")).toEqual([]);
  });
  it("summarizes updated and unchanged records", () => {
    expect(bulkMessage(12, 12)).toBe("12 kayıt güncellendi");
    expect(bulkMessage(1, 3)).toBe(
      "1 kayıt güncellendi (2 kayıtta değişiklik gerekmedi)",
    );
  });
  it("validates input", () => {
    expect(
      bulkSchema.parse({ ids: [1, 1], action: "owner", ownerId: null }).ids,
    ).toEqual([1]);
    expect(
      bulkSchema.safeParse({ ids: [], action: "archive", archived: true })
        .success,
    ).toBe(false);
    expect(
      bulkSchema.safeParse({ ids: [1], action: "addTag", tag: "a,b" }).success,
    ).toBe(false);
    expect(
      bulkSchema.safeParse({ ids: [1], action: "stage", stage: "nope" })
        .success,
    ).toBe(false);
  });
});
