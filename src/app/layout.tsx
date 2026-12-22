import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/shell/sidebar";
import { cookies } from "next/headers";
import { getAuthConfig } from "@/lib/auth/config";
import { verifySession, SESSION_COOKIE } from "@/lib/auth/session";
import { navCounts } from "@/lib/queries/ops";
import { syncInfo } from "@/lib/queries/sheets";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Every page reads live DB data: render at request time across the whole app.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "BDays27 Outreach",
  description: "Blockchain Days 2027 sponsor & speaker outreach dashboard",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const auth = getAuthConfig();
  const signedIn =
    !auth ||
    (await verifySession(
      (await cookies()).get(SESSION_COOKIE)?.value,
      auth.secret,
    ));
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col md:flex-row bg-background text-foreground">
        {signedIn && (
          <Sidebar counts={await navCounts()} sync={await syncInfo()} />
        )}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </body>
    </html>
  );
}
