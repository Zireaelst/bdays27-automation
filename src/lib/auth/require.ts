import { cookies } from "next/headers";
import { getAuthConfig } from "./config";
import { SESSION_COOKIE, verifySession } from "./session";

/** Call at the top of Server Actions: the proxy alone is not a sufficient guard for them. */
export async function requireAuth() {
  const config = getAuthConfig();
  if (!config) return;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySession(token, config.secret))) throw new Error("Oturum bulunamadı, tekrar giriş yapın.");
}
