// Email via the Resend HTTP API. Disabled (never throws) when not configured.
import type { SendResult } from "./telegram";

export async function sendEmail(message: { subject: string; html: string; text: string }): Promise<SendResult> {
  const { RESEND_API_KEY: key, DIGEST_EMAIL_TO: to, DIGEST_EMAIL_FROM: from } = process.env;
  if (!key || !to || !from) return { ok: false, skipped: true, reason: "RESEND_API_KEY / DIGEST_EMAIL_TO / DIGEST_EMAIL_FROM tanımlı değil" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: to.split(",").map((s) => s.trim()).filter(Boolean), ...message }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, skipped: false, error: `Resend ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, skipped: false, error: String(e) };
  }
}
