import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { BottomNav } from "@/components/Shell";
import { NowProvider, StoreProvider } from "@/lib/store";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Downtown Kitchen — Home-style Nigerian meals", template: "%s · Downtown Kitchen" },
  description: "Fresh soups, rice and more, prepared daily and delivered across Lagos. Order by 8 PM for tomorrow.",
};

export const viewport: Viewport = {
  themeColor: "#fff7ed",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={jakarta.variable}>
      <body>
        <NowProvider initialNow={Date.now()}>
          <StoreProvider>
            {children}
            <BottomNav />
          </StoreProvider>
        </NowProvider>
      </body>
    </html>
  );
}
