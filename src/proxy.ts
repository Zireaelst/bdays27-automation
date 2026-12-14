import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { isPublicRequest } from "@/lib/auth/paths";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

export async function proxy(request: NextRequest) {
  const config = getAuthConfig();
  if (!config) {
    // Fail closed on a public deployment: never serve the data without a password.
    if (process.env.VERCEL)
      return new NextResponse("APP_PASSWORD ayarlanmamış: panel kapalı.", {
        status: 503,
      });
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (isPublicRequest(pathname, request.method)) return NextResponse.next();
  if (
    await verifySession(
      request.cookies.get(SESSION_COOKIE)?.value,
      config.secret,
    )
  )
    return NextResponse.next();

  const url = new URL("/login", request.url);
  if (pathname !== "/" && pathname !== "/login")
    url.searchParams.set("next", pathname + search);
  // 303 so that a rejected POST is retried as a GET of the login page.
  return NextResponse.redirect(url, 303);
}

export const config = {
  // Skip Next's static output and the files in /public.
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico$|(?:file|globe|next|vercel|window)\\.svg$).*)",
  ],
};
