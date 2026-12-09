import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/shell/sidebar";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Every page reads live DB data: render at request time across the whole app.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "BDays27 Outreach",
  description: "Blockchain Days 2027 sponsor & speaker outreach dashboard",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex bg-background text-foreground">
        <Sidebar />
        <main className="flex-1 min-w-0 p-6 lg:p-8">{children}</main>
      </body>
    </html>
  );
}
