import type { Metadata, Viewport } from "next";
import Native from "@/components/nawa/Native";
import Prefs from "@/components/nawa/Prefs";
import { BOOT } from "@/lib/nawa/boot";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ألعاب نوى | Nawa Games", template: "%s | ألعاب نوى" },
  description: "ألعاب جماعية بالعربي من المتصفح مباشرة: برق الحروف، إكس أو، أربعة في صف، ورق الألوان، جاكارو، رومي، ولوودو. مع أصحابك أو مع مجهولين أو ضد الكمبيوتر.",
};

export const viewport: Viewport = { themeColor: "#08302e", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Lalezar&family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="font-sans antialiased"><Native /><Prefs>{children}</Prefs></body>
    </html>
  );
}
