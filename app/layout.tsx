import type { Metadata, Viewport } from "next";
import Native from "@/components/nawa/Native";
import Prefs from "@/components/nawa/Prefs";
import { BOOT } from "@/lib/nawa/boot";
import { APP_BOOT } from "@/lib/nawa/appboot";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import "@fontsource/tajawal/800.css";
import "@fontsource/tajawal/900.css";
import "@fontsource/lalezar/400.css";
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
        {APP_BOOT && <script dangerouslySetInnerHTML={{ __html: APP_BOOT }} />}
      </head>
      <body className="font-sans antialiased"><Native /><Prefs>{children}</Prefs></body>
    </html>
  );
}
