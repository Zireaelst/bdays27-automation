export interface AuthConfig {
  password: string;
  /** HMAC key for session cookies. Includes the password, so changing it logs everyone out. */
  secret: string;
}

let warnedOpen = false;
let warnedSecret = false;

/** null → auth disabled (APP_PASSWORD unset, local development). */
export function getAuthConfig(env: Record<string, string | undefined> = process.env): AuthConfig | null {
  const password = env.APP_PASSWORD;
  if (!password) {
    if (!warnedOpen) {
      warnedOpen = true;
      console.warn("[auth] APP_PASSWORD is not set: the dashboard is open to anyone who can reach it.");
    }
    return null;
  }
  if (!env.SESSION_SECRET && !warnedSecret) {
    warnedSecret = true;
    console.warn("[auth] SESSION_SECRET is not set: signing sessions with a key derived from APP_PASSWORD only.");
  }
  return { password, secret: `${env.SESSION_SECRET ?? "bdays27"}:${password}` };
}
