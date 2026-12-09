import { describe, expect, it, vi } from "vitest";
import { getAuthConfig } from "../config";
import { isPublicRequest, safeNextPath } from "../paths";
import { constantTimeEqual, SESSION_TTL_SECONDS, signSession, verifySession } from "../session";

const NOW = Date.parse("2026-12-10T00:00:00Z");

describe("session tokens", () => {
  it("verifies a freshly signed token", async () => {
    expect(await verifySession(await signSession("s3cret", NOW), "s3cret", NOW)).toBe(true);
  });

  it("rejects another secret", async () => {
    expect(await verifySession(await signSession("s3cret", NOW), "other", NOW)).toBe(false);
  });

  it("expires after 30 days", async () => {
    const token = await signSession("s3cret", NOW);
    const ttl = SESSION_TTL_SECONDS * 1000;
    expect(SESSION_TTL_SECONDS).toBe(30 * 86400);
    expect(await verifySession(token, "s3cret", NOW + ttl - 1000)).toBe(true);
    expect(await verifySession(token, "s3cret", NOW + ttl + 1000)).toBe(false);
  });

  it("rejects a tampered expiry or signature", async () => {
    const [v, exp, sig] = (await signSession("s3cret", NOW)).split(".");
    expect(await verifySession(`${v}.${Number(exp) + 1}.${sig}`, "s3cret", NOW)).toBe(false);
    const flipped = (sig[0] === "A" ? "B" : "A") + sig.slice(1);
    expect(await verifySession(`${v}.${exp}.${flipped}`, "s3cret", NOW)).toBe(false);
  });

  it.each([undefined, null, "", "abc", "v1.123", "v1.123.", "v2.9999999999.x"])("rejects malformed token %j", async (t) => {
    expect(await verifySession(t, "s3cret", NOW)).toBe(false);
  });
});

describe("constantTimeEqual", () => {
  it("compares strings of any length", async () => {
    expect(await constantTimeEqual("şifre", "şifre")).toBe(true);
    expect(await constantTimeEqual("şifre", "şifre ")).toBe(false);
    expect(await constantTimeEqual("", "x")).toBe(false);
  });
});

describe("getAuthConfig", () => {
  it("is disabled without APP_PASSWORD and warns only once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(getAuthConfig({})).toBeNull();
    expect(getAuthConfig({})).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("changes the signing key when the password changes", () => {
    const a = getAuthConfig({ APP_PASSWORD: "a", SESSION_SECRET: "k" });
    const b = getAuthConfig({ APP_PASSWORD: "b", SESSION_SECRET: "k" });
    expect(a?.secret).not.toBe(b?.secret);
  });
});

describe("public paths", () => {
  it("opens only login, webhook and cron", () => {
    expect(isPublicRequest("/login", "GET")).toBe(true);
    expect(isPublicRequest("/login/submit", "POST")).toBe(true);
    expect(isPublicRequest("/api/telegram/webhook", "POST")).toBe(true);
    expect(isPublicRequest("/api/cron/digest", "GET")).toBe(true);
    for (const path of ["/", "/leads", "/import", "/api/export/leads", "/api/cron", "/api/telegram/webhook-x", "/loginx"]) {
      expect(isPublicRequest(path, "GET")).toBe(false);
    }
  });

  it("does not allow POST to the login page (Server Action entry point)", () => {
    expect(isPublicRequest("/login", "POST")).toBe(false);
  });

  it("rejects off-site redirect targets", () => {
    expect(safeNextPath("/leads/3?tab=a")).toBe("/leads/3?tab=a");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/login", undefined, ["/a"]]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});
