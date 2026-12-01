import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { BottomNav } from "@/components/Shell";
import { EMPTY_CATALOG, loadCatalog } from "@/lib/catalog";
import { NowProvider, StoreProvider } from "@/lib/store";
import { serverSupabase } from "@/lib/supabase";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const dynamic = "force-dynamic";

const DESCRIPTION = "Fresh soups, rice and more, prepared daily and delivered across Lagos. Order by 8 PM for tomorrow.";

export const metadata: Metadata = {
  title: { default: "Downtown Cafeteria — Home-style Nigerian meals", template: "%s · Downtown Cafeteria" },
  description: DESCRIPTION,
  // Relative image URLs in metadata resolve against this (set NEXT_PUBLIC_SITE_URL to your domain).
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  openGraph: {
    type: "website",
    siteName: "Downtown Cafeteria",
    title: "Downtown Cafeteria — Home-style Nigerian meals",
    description: DESCRIPTION,
    images: [{ url: "/meals/hero-900.webp", width: 900, height: 600, alt: "Egusi soup from Downtown Cafeteria" }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const now = Date.now();
  // Menu is public: render it on the server so the first paint already has food on it.
  const catalog = await loadCatalog(serverSupabase(), now).catch(() => EMPTY_CATALOG);
  return (
    <html lang="en-NG" className={jakarta.variable}>
      <body>
        <NowProvider initialNow={now}>
          <StoreProvider initialCatalog={catalog}>
            {children}
            <BottomNav />
          </StoreProvider>
        </NowProvider>
      </body>
    </html>
  );
}
