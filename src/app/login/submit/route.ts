import { cookies } from "next/headers";
import { getAuthConfig } from "@/lib/auth/config";
import { safeNextPath } from "@/lib/auth/paths";
import { constantTimeEqual, SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/auth/session";

// Relative Location keeps redirects correct behind a reverse proxy.
const redirectTo = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

export async function POST(request: Request) {
  const form = await request.formData();
  const next = safeNextPath(form.get("next"));
  const config = getAuthConfig();
  if (!config) return redirectTo(next);

  const password = form.get("password");
  if (typeof password !== "string" || !(await constantTimeEqual(password, config.password))) {
    await new Promise((resolve) => setTimeout(resolve, 600)); // slow down guessing
    return redirectTo(`/login?error=1&next=${encodeURIComponent(next)}`);
  }

  const https = (request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol).startsWith("https");
  (await cookies()).set(SESSION_COOKIE, await signSession(config.secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: https,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return redirectTo(next);
}
