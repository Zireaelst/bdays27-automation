/** Routes reachable without a session. Webhook and cron routes check their own secrets. */
export function isPublicRequest(pathname: string, method: string) {
  if (pathname === "/api/telegram/webhook" || pathname.startsWith("/api/cron/")) return true;
  // The login page is read-only for anonymous users: Server Actions are POSTs to page URLs,
  // so allowing POST here would let them be invoked without a session.
  if (pathname === "/login") return method === "GET" || method === "HEAD";
  return pathname === "/login/submit";
}

/** Only allow same-site relative paths as a post-login destination. */
export function safeNextPath(next: unknown) {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) return "/";
  if (/[\\\u0000-\u001f]/.test(next) || next.startsWith("/login")) return "/";
  return next;
}
