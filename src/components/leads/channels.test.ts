import { expect, it } from "vitest";
import type { Contact } from "@/lib/db/schema";
import { contactLinks } from "./channels";
it("normalizes channel handles and rejects foreign profile URLs", () => {
  expect(
    contactLinks({
      whatsapp: "+90 555",
      telegram: "@ekip",
      linkedin: "https://example.com/a",
      x: "https://twitter.com/bdays",
    } as Contact),
  ).toEqual([
    ["whatsapp", "https://wa.me/90555"],
    ["telegram", "https://t.me/ekip"],
    ["x", "https://twitter.com/bdays"],
  ]);
});
